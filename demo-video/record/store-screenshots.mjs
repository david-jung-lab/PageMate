// App Store 6.9인치 스크린샷(1320×2868)을 실제 앱(웹) 화면으로 만든다. 데모 계정의 시드 데이터만 나온다.
// 준비: scripts/demo-reset, 다른 터미널에서 scripts/demo-app web
// 실행: node record/store-screenshots.mjs   → store/screenshots/*.png
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const OUT = resolve(dirname(fileURLToPath(import.meta.url)), '../../store/screenshots');
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 402, height: 842 }, deviceScaleFactor: 3, locale: 'ko-KR', timezoneId: 'Asia/Seoul',
});
const page = await context.newPage();
const canvas = await browser.newPage({ viewport: { width: 440, height: 956 }, deviceScaleFactor: 3 });
const id = (testId) => page.getByTestId(testId).last();
const tab = async (name) => { await id(`tab-${name}`).click(); await page.waitForTimeout(900); };

async function shot(file, caption) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(1500);
  const image = (await page.screenshot()).toString('base64');
  await canvas.setContent(`<body style="margin:0;height:956px;overflow:hidden;background:#13162A;
      font-family:'Noto Sans CJK KR',sans-serif;text-align:center">
    <h1 style="margin:0;padding:50px 20px 0;height:112px;box-sizing:content-box;color:#fff;font-size:33px;line-height:1.36;
      font-weight:700;letter-spacing:-.8px;white-space:pre-line">${caption}</h1>
    <img src="data:image/png;base64,${image}" style="width:380px;display:block;margin:0 auto;border-radius:28px 28px 0 0">
  </body>`);
  await canvas.waitForTimeout(300);
  // Apple 은 투명도(알파)가 있는 이미지를 받지 않는다. Chromium 캡처는 배경이 불투명하면 RGB 로 저장된다.
  await canvas.screenshot({ path: resolve(OUT, file) });
  console.log(file);
}

await page.goto('http://localhost:8082', { timeout: 120_000 });
await id('demo-login-BORROWER').click({ timeout: 90_000 });
await page.getByText('내 주변 교환 가능한 책').waitFor();
await shot('1-home.png', '이웃의 책장에서\n다음 책을 찾아요');

await id('near-book-6').click();
await id('exchange-request').waitFor();
await shot('2-book.png', '읽고 싶은 책에\n바로 교환 요청');
await id('back').click();

await tab('swap');
await shot('3-exchange.png', '약속부터 반납까지\n단계별로 한눈에');

await tab('chat');
await id('chat-room-3').click();
await page.getByPlaceholder('메시지를 입력하세요').waitFor();
await shot('4-chat.png', '시간과 장소는\n채팅으로 편하게');
await id('back').click();

await tab('me');
await shot('5-profile.png', '내 책장과 후기를\n한곳에서');
await browser.close();
