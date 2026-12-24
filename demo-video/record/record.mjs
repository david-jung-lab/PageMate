// 실제 앱(웹)을 장면별로 조작하며 녹화한다. 매 장면을 scripts/demo-reset 으로 시작한다.
// 준비: scripts/demo-up, 다른 터미널에서 scripts/demo-app web
// 실행: npm run record            전체
//       npm run record -- 6       6번 장면만
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const OUT = resolve(HERE, '../public/recordings');
const APP = 'http://localhost:8082';
const API = 'http://localhost:8080';
const DEMO_KEY = readFileSync(join(ROOT, '.env.demo'), 'utf8').match(/^DEMO_LOGIN_KEY=(.*)$/m)[1];
const VIEW = { width: 390, height: 844 };
const FPS = 30;

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

// ── 장면 이전 단계는 API 로 준비한다 (화면에 나오지 않는 부분) ───────
async function call(token, method, path, body) {
  const res = await fetch(API + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : { 'X-Demo-Key': DEMO_KEY }),
    },
    body: body && JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status}`);
  return (await res.json()).data;
}

const STEPS = ['REQUESTED', 'ACCEPTED', 'PLEDGED', 'SCHEDULED', 'LENT', 'RETURNED'];

/** 민준이 서연의 책을 요청한 거래를 원하는 단계까지 진행해 둔다. */
async function prepareExchange(until) {
  const at = STEPS.indexOf(until);
  const minjun = (await call(null, 'POST', '/v1/auth/demo?account=BORROWER')).accessToken;
  const seoyeon = (await call(null, 'POST', '/v1/auth/demo?account=LENDER')).accessToken;
  const both = async (fn) => { await fn(minjun); await fn(seoyeon); };

  const { content } = await call(minjun, 'GET', '/books?page=0&size=50');
  const book = content.find((b) => b.title === '달러구트 꿈 백화점' && b.owner.nickname === '서연');
  const { id } = await call(minjun, 'POST', '/exchanges', { targetBookId: book.id });
  const [offered] = await call(seoyeon, 'GET', `/exchanges/${id}/requester-books`);
  let roomId = null;
  if (at >= 1) {
    roomId = (await call(seoyeon, 'PATCH', `/exchanges/${id}/respond`, { action: 'ACCEPT', selectedBookId: offered.id })).chatRoomId;
  }
  if (at >= 2) await both((t) => call(t, 'POST', `/exchanges/${id}/pledge`));
  if (at >= 3) {
    const date = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
    await call(seoyeon, 'PATCH', `/exchanges/${id}/schedule`, { exchangeDate: date, place: '역삼역 3번 출구' });
  }
  if (at >= 4) await both((t) => call(t, 'PATCH', `/exchanges/${id}/complete`, { durationDays: 7 }));
  if (at >= 5) await both((t) => call(t, 'PATCH', `/exchanges/${id}/complete-second`));
  return { id, roomId, offeredId: offered.id, bookId: book.id, minjun, seoyeon };
}

// ── 화면 한 대 ──────────────────────────────────────────────────
class Phone {
  static async open(browser, account) {
    const context = await browser.newContext({
      viewport: VIEW, deviceScaleFactor: 2, locale: 'ko-KR', timezoneId: 'Asia/Seoul',
    });
    const page = await context.newPage();
    // 웹에서는 확인창이 브라우저 기본 창이라 녹화에 담기지 않는다. 사용자처럼 "확인"을 누른다.
    page.on('dialog', async (d) => { await sleep(350); await d.accept(); });
    const phone = new Phone(page, account);
    await page.goto(APP, { timeout: 120_000 });
    await page.getByTestId(`demo-login-${account}`).waitFor({ timeout: 60_000 });
    await page.evaluate(() => document.fonts.ready);
    return phone;
  }

  constructor(page, account) {
    this.page = page;
    this.account = account;
    this.frames = [];
    this.taps = [];
  }

  async login() {
    await this.page.getByTestId(`demo-login-${this.account}`).click();
    await this.page.getByText('내 주변 교환 가능한 책').waitFor();
    await sleep(1200);
  }

  async tab(id) {
    await this.page.getByTestId(`tab-${id}`).last().click();
    await sleep(900);
  }

  async startRecording() {
    this.cdp = await this.page.context().newCDPSession(this.page);
    this.cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
      this.frames.push({ at: metadata.timestamp * 1000, data });
      this.cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
    });
    await this.cdp.send('Page.startScreencast', { format: 'jpeg', quality: 95, maxWidth: VIEW.width * 2, maxHeight: VIEW.height * 2 });
  }

  /** 실제로 누르고, 편집에서 손가락 표시를 그릴 수 있게 위치와 시각을 남긴다. */
  async tap(target, { hold = 0 } = {}) {
    const locator = typeof target === 'string' ? this.page.getByTestId(target).last() : target;
    await locator.scrollIntoViewIfNeeded();
    const box = await locator.boundingBox();
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    this.taps.push({ at: Date.now(), x: x / VIEW.width, y: y / VIEW.height });
    await sleep(180);
    await this.page.mouse.click(x, y);
    await sleep(hold);
  }

  /** 길게 누르기 */
  async press(locator) {
    const box = await locator.boundingBox();
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    this.taps.push({ at: Date.now(), x: x / VIEW.width, y: y / VIEW.height });
    await this.page.mouse.move(x, y);
    await this.page.mouse.down();
    await sleep(700);
    await this.page.mouse.up();
  }

  async type(testId, text) {
    await this.tap(testId);
    await this.page.keyboard.type(text, { delay: 55 });
  }

  /** 손으로 넘기듯 부드럽게 스크롤 */
  async scroll(x, y, dx, dy, ms) {
    await this.page.mouse.move(x, y);
    const n = Math.round(ms / 16);
    let done = 0;
    for (let i = 1; i <= n; i += 1) {
      const eased = (1 - Math.cos((Math.PI * i) / n)) / 2;
      await this.page.mouse.wheel(dx * (eased - done), dy * (eased - done));
      done = eased;
      await sleep(16);
    }
  }

  async save(name, from, to) {
    await this.cdp.send('Page.stopScreencast');
    const dir = join(OUT, `.${name}`);
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    // 화면이 바뀔 때만 프레임이 오므로 시작 직전의 마지막 프레임부터 쓴다
    const first = Math.max(0, this.frames.findLastIndex((f) => f.at <= from));
    const used = this.frames.slice(first).filter((f) => f.at < to);
    const list = [];
    used.forEach((frame, i) => {
      writeFileSync(join(dir, `${i}.jpg`), Buffer.from(frame.data, 'base64'));
      const start = Math.max(frame.at, from);
      const end = used[i + 1]?.at ?? to;
      list.push(`file '${i}.jpg'`, `duration ${((end - start) / 1000).toFixed(4)}`);
    });
    list.push(`file '${used.length - 1}.jpg'`);
    writeFileSync(join(dir, 'list.txt'), list.join('\n'));
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-i', join(dir, 'list.txt'),
      '-vf', `fps=${FPS},scale=${VIEW.width * 2}:${VIEW.height * 2}`, '-t', ((to - from) / 1000).toFixed(3),
      '-c:v', 'libx264', '-crf', '14', '-preset', 'fast', '-pix_fmt', 'yuv420p', join(OUT, `${name}.mp4`)]);
    rmSync(dir, { recursive: true, force: true });
    return {
      file: `recordings/${name}.mp4`,
      seconds: Number(((to - from) / 1000).toFixed(3)),
      taps: this.taps.filter((t) => t.at >= from).map((t) => ({ at: Number(((t.at - from) / 1000).toFixed(3)), x: t.x, y: t.y })),
    };
  }
}

// ── 장면 ────────────────────────────────────────────────────────
// 각 장면은 녹화 전 준비(prepare)와 녹화할 조작(act)으로 나뉜다.
const SCENES = {
  1: {
    accounts: ['BORROWER'],
    async act(m) {
      await sleep(1300);
      await m.tap('demo-login-BORROWER');
      await m.page.getByText('내 주변 교환 가능한 책').waitFor();
      await sleep(1500);
      await m.scroll(195, 300, 0, 330, 900);
      await sleep(400);
      await m.scroll(195, 420, 330, 0, 1100);
      await sleep(300);
      await m.scroll(195, 420, -330, 0, 900);
      await sleep(700);
    },
  },
  2: {
    accounts: ['BORROWER'],
    async prepare(m) { await m.login(); },
    async act(m) {
      await sleep(700);
      await m.tap('near-book-6');
      await m.page.getByTestId('exchange-request').waitFor();
      await sleep(1900);
      await m.tap('exchange-request');
      await m.page.getByText('요청 취소').first().waitFor();
      await sleep(2200);
    },
  },
  3: {
    accounts: ['LENDER'],
    setup: () => prepareExchange('REQUESTED'),
    async prepare(s, _, ex) { await s.login(); await s.tab('swap'); await s.page.getByTestId(`exchange-${ex.id}-respond`).waitFor(); },
    async act(s, _, ex) {
      await sleep(1100);
      await s.tap(`exchange-${ex.id}-respond`);
      await s.page.getByTestId(`requester-book-${ex.offeredId}`).waitFor();
      await sleep(1500);
      await s.tap(`requester-book-${ex.offeredId}`);
      await sleep(1000);
      await s.tap('respond-accept');
      await s.page.getByText('교환이 수락되었어요', { exact: false }).last().waitFor();
      await sleep(2300);
    },
  },
  4: {
    accounts: ['BORROWER', 'LENDER'],
    setup: () => prepareExchange('ACCEPTED'),
    async prepare(m, s, ex) {
      for (const p of [m, s]) {
        await p.login(); await p.tab('swap');
        await p.page.getByTestId(`exchange-${ex.id}-agreement`).click();
        await p.page.getByTestId('pledge-agree').waitFor();
      }
      await sleep(800);
    },
    async act(m, s) {
      await sleep(1500);
      await m.tap('pledge-agree');
      await m.page.getByText('동의를 기다리는 중', { exact: false }).waitFor();
      await sleep(1700);
      await s.tap('pledge-agree');
      await s.page.getByText('두 분 모두 약속문에 동의했어요', { exact: false }).last().waitFor();
      await sleep(2200);
    },
  },
  5: {
    accounts: ['BORROWER', 'LENDER'],
    setup: () => prepareExchange('SCHEDULED'),
    async prepare(m, s, ex) {
      for (const p of [m, s]) {
        await p.login(); await p.tab('chat');
        await p.page.getByTestId(`chat-room-${ex.roomId}`).click();
        await p.page.getByPlaceholder('메시지를 입력하세요').waitFor();
      }
      await sleep(800);
    },
    async act(m, s) {
      const say = async (from, to, text) => {
        await from.type('chat-input', text);
        await from.tap('chat-send');
        await to.page.getByText(text).last().waitFor();
      };
      await sleep(700);
      await say(m, s, '3번 출구 앞에 도착했어요!');
      await sleep(900);
      await say(s, m, '저도 거의 다 왔어요. 책 챙겼어요 :)');
      await sleep(900);
      await say(m, s, '메모 남기면서 읽을게요');
      await sleep(1600);
    },
  },
  6: {
    accounts: ['BORROWER', 'LENDER'],
    setup: () => prepareExchange('LENT'),
    async prepare(m, s, ex) {
      for (const p of [m, s]) {
        await p.login(); await p.tab('swap');
        await p.page.getByTestId(`exchange-${ex.id}-second-confirm`).waitFor();
      }
      await sleep(800);
    },
    async act(m, s, ex) {
      const card = m.page.getByTestId(`exchange-${ex.id}`);
      await sleep(2000);
      await m.tap(`exchange-${ex.id}-second-confirm`);
      await card.getByText('상대방 확인 대기 중').waitFor();
      await sleep(3300);
      await s.tap(`exchange-${ex.id}-second-confirm`);
      await s.page.getByText('교환독서가', { exact: false }).last().waitFor();
      await sleep(1300);
      // 민준의 목록은 누르지 않아도 갱신된다
      await m.page.getByTestId(`exchange-${ex.id}-review`).waitFor();
      await sleep(3500);
    },
  },
  7: {
    accounts: ['BORROWER'],
    async setup() {
      const ex = await prepareExchange('RETURNED');
      await call(ex.seoyeon, 'POST', `/exchanges/${ex.id}/reviews`, { rating: 5, comment: '여백에 남겨주신 메모가 좋았어요' });
      return ex;
    },
    async prepare(m, _, ex) {
      await m.login(); await m.tab('swap');
      await m.page.getByTestId(`exchange-${ex.id}-review`).click();
      await m.page.getByTestId('review-submit').waitFor();
      await sleep(800);
    },
    async act(m) {
      await sleep(900);
      await m.tap('review-star-5');
      await sleep(500);
      await m.type('review-comment', '다음에 또 바꿔 읽어요');
      await sleep(500);
      await m.tap('review-submit');
      await m.page.getByText('완료·거절').last().waitFor();
      await sleep(900);
      await m.tap(m.page.getByText('완료·거절').last());
      await sleep(2000);
    },
  },
};

// ── 심사 항목(신고·차단·탈퇴) 장면. 영상 PageMateReview 에 쓴다 ──────
const openRoom = async (m) => {
  await m.login(); await m.tab('chat');
  await m.page.getByTestId('chat-room-3').click();
  await m.page.getByPlaceholder('메시지를 입력하세요').waitFor();
  await sleep(800);
};
const report = async (m, reason) => {
  await m.page.getByText('신고 접수', { exact: true }).waitFor();
  await sleep(900);
  await m.tap(m.page.getByText(reason, { exact: true }).last());
  await sleep(700);
  await m.tap(m.page.getByText('신고 접수', { exact: true }).last());
  await m.page.getByText('신고가 접수되었습니다').waitFor();
  await sleep(1500);
  await m.tap('alert-button-0');
  await sleep(900);
};
Object.assign(SCENES, {
  8: {
    accounts: ['BORROWER'],
    prepare: openRoom,
    async act(m) {
      await sleep(1000);
      await m.tap('safety-menu');
      await sleep(1100);
      await m.tap('alert-button-0');
      await report(m, '사기·거래 불이행');
    },
  },
  9: {
    accounts: ['BORROWER'],
    prepare: openRoom,
    async act(m) {
      await sleep(900);
      await m.press(m.page.getByText('여행의 이유 아직 빌릴 수 있을까요?').last());
      await report(m, '욕설·괴롭힘');
    },
  },
  10: {
    accounts: ['BORROWER'],
    prepare: openRoom,
    async act(m) {
      await sleep(800);
      await m.tap('safety-menu');
      await sleep(900);
      await m.tap('alert-button-1');
      await m.page.getByText('차단할까요?', { exact: false }).waitFor();
      await sleep(1700);
      await m.tap('alert-button-1');
      await m.page.getByText('차단했습니다').waitFor();
      await sleep(1300);
      await m.tap('alert-button-0');
      await sleep(1800);
      await m.tap(m.page.getByTestId('tab-me').last());
      const row = m.page.getByText('차단한 사용자').last();
      await row.waitFor();
      await sleep(500);
      await m.scroll(195, 500, 0, 700, 900);
      await sleep(400);
      await m.tap(row);
      const unblock = m.page.getByText('차단 해제', { exact: true }).last();
      await unblock.waitFor();
      await sleep(1100);
      await m.tap(unblock);
      await sleep(1300);
      await m.tap('alert-button-1');
      await m.page.getByText('차단한 사용자가 없습니다').waitFor();
      await sleep(1500);
    },
  },
  11: {
    accounts: ['BORROWER'],
    async prepare(m) { await m.login(); await m.tab('me'); await m.page.getByText('회원 탈퇴').last().waitFor(); await sleep(500); },
    async act(m) {
      await sleep(700);
      await m.scroll(195, 500, 0, 900, 1000);
      await sleep(600);
      await m.tap(m.page.getByText('회원 탈퇴').last());
      await sleep(2200);
      await m.tap('alert-button-1');
      await sleep(1500);
      await m.tap('alert-button-1');
      await m.page.getByTestId('demo-login-BORROWER').waitFor();
      await sleep(1800);
    },
  },
});

const only = process.argv.slice(2);
mkdirSync(OUT, { recursive: true });
const manifestPath = join(OUT, 'manifest.json');
let manifest = {};
try { manifest = JSON.parse(readFileSync(manifestPath, 'utf8')); } catch { /* 첫 녹화 */ }

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
for (const [no, scene] of Object.entries(SCENES)) {
  if (only.length && !only.includes(no)) continue;
  execFileSync(join(ROOT, 'scripts/demo-reset'), { stdio: 'ignore' });
  const ex = await scene.setup?.();
  const phones = await Promise.all(scene.accounts.map((a) => Phone.open(browser, a)));
  const [a, b] = phones;
  await scene.prepare?.(a, b, ex);
  await Promise.all(phones.map((p) => p.startRecording()));
  await sleep(400);
  const from = Date.now();
  await scene.act(a, b, ex);
  const to = Date.now();
  manifest[no] = await Promise.all(phones.map((p, i) => p.save(`scene-${no}-${scene.accounts[i].toLowerCase()}`, from, to)));
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  await Promise.all(phones.map((p) => p.page.context().close()));
  console.log(`장면 ${no}: ${manifest[no][0].seconds}초`);
}
await browser.close();
