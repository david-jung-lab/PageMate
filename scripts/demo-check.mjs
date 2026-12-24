// 데모 서버에 실제 요청을 보내 거래 한 바퀴와 실시간 채팅을 확인한다.
// 실행: node scripts/demo-check.mjs   (데이터가 바뀌므로 끝나면 scripts/demo-reset)
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { Client } = require('@stomp/stompjs');
const WebSocket = require('ws');

const BASE = 'http://localhost:8080';
const KEY = readFileSync(new URL('../.env.demo', import.meta.url), 'utf8').match(/^DEMO_LOGIN_KEY=(.*)$/m)[1];

let passed = 0;
const failures = [];
function check(name, ok, detail = '') {
  if (ok) passed += 1; else failures.push(name);
  console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ` — ${detail}` : ''}`);
}

async function call(token, method, path, body, headers = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
      ...headers,
    },
    body: body && JSON.stringify(body),
  });
  const json = await res.json().catch(() => null);
  return { status: res.status, data: json?.data, error: json?.error };
}

async function login(account) {
  const r = await call(null, 'POST', `/v1/auth/demo?account=${account}`, undefined, { 'X-Demo-Key': KEY });
  check(`${account} 로그인`, r.status === 200 && !!r.data?.accessToken, r.data?.user?.nickname ?? `HTTP ${r.status}`);
  if (!r.data) process.exit(1);
  return { token: r.data.accessToken, id: r.data.user.id };
}

const denied = await call(null, 'POST', '/v1/auth/demo?account=BORROWER', undefined, { 'X-Demo-Key': 'wrong' });
check('틀린 데모 키는 거부', denied.status === 403, `HTTP ${denied.status}`);

const minjun = await login('BORROWER');
const seoyeon = await login('LENDER');

const mine = await call(minjun.token, 'GET', '/exchanges?page=0&size=50');
const statuses = mine.data.content.map((e) => e.status).sort();
check('시드에 거래 단계 7개', new Set(statuses).size === 7, statuses.join(', '));

const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const lent = mine.data.content.find((e) => e.status === 'FIRST_EXCHANGED');
const daysLeft = (Date.parse(lent.dueDate) - Date.parse(today)) / 86400e3;
check('시드 반납 기한이 오늘(KST)부터 3일 뒤', daysLeft === 3, `${lent.dueDate}, D-${daysLeft}`);

// ── 거래 한 바퀴 ────────────────────────────────────────────────
const books = await call(minjun.token, 'GET', '/books?page=0&size=50');
const target = books.data.content.find((b) => b.owner?.id === seoyeon.id || b.ownerNickname === '서연');
let r = await call(minjun.token, 'POST', '/exchanges', { targetBookId: target.id });
check('민준: 교환 요청', r.data?.status === 'PENDING', target.title);
const id = r.data.id;

r = await call(seoyeon.token, 'GET', `/exchanges/${id}/requester-books`);
check('서연: 민준의 책 목록 조회', r.data?.length > 0, r.data?.map((b) => b.title).join(', '));
r = await call(seoyeon.token, 'PATCH', `/exchanges/${id}/respond`, { action: 'ACCEPT', selectedBookId: r.data[0].id });
check('서연: 수락 + 책 선택', r.data?.status === 'ACCEPTED' && !!r.data.chatRoomId);
const roomId = r.data.chatRoomId;

r = await call(minjun.token, 'PATCH', `/exchanges/${id}/cancel`);
check('수락 뒤에는 취소 불가', r.status >= 400, `HTTP ${r.status} ${r.error?.code}`);

async function bothSteps(label, method, path, body, before, after) {
  let step = await call(minjun.token, method, path, body);
  check(`${label}: 한 명만 → ${before} 유지`, step.data?.status === before, step.data?.status);
  step = await call(seoyeon.token, method, path, body);
  check(`${label}: 둘 다 → ${after}`, step.data?.status === after, step.data?.status);
}

await bothSteps('약속', 'POST', `/exchanges/${id}/pledge`, undefined, 'ACCEPTED', 'PLEDGED');
r = await call(seoyeon.token, 'PATCH', `/exchanges/${id}/schedule`, { exchangeDate: today, place: '역삼역 3번 출구' });
check('일정 확정', r.data?.status === 'SCHEDULED', r.data?.status);
await bothSteps('1차 확인', 'PATCH', `/exchanges/${id}/complete`, { durationDays: 7 }, 'SCHEDULED', 'FIRST_EXCHANGED');
await bothSteps('2차 확인', 'PATCH', `/exchanges/${id}/complete-second`, undefined, 'FIRST_EXCHANGED', 'SECOND_EXCHANGED');

const reviewPath = `/exchanges/${id}/reviews`;
r = await call(minjun.token, 'POST', reviewPath, { rating: 5, comment: '좋은 책 고마워요' });
check('민준: 후기', r.status === 200, `HTTP ${r.status}`);
r = await call(seoyeon.token, 'POST', reviewPath, { rating: 5, comment: '메모 잘 읽었어요' });
check('서연: 후기', r.status === 200, `HTTP ${r.status}`);
r = await call(minjun.token, 'GET', `/exchanges/${id}`);
check('양측 후기 후 COMPLETED', r.data?.status === 'COMPLETED', r.data?.status);

// ── 두 사람 동시 접속 채팅 ──────────────────────────────────────
function connect(token) {
  const received = [];
  return new Promise((resolve, reject) => {
    const client = new Client({
      webSocketFactory: () => new WebSocket(BASE.replace('http', 'ws') + '/ws-native'),
      connectHeaders: { Authorization: `Bearer ${token}` },
      reconnectDelay: 0,
      onConnect: () => {
        client.subscribe(`/topic/chat/${roomId}`, (f) => received.push({ at: Date.now(), ...JSON.parse(f.body) }));
        setTimeout(() => resolve({ client, received }), 300);
      },
      onStompError: (f) => reject(new Error(f.headers.message)),
      onWebSocketError: () => reject(new Error('WebSocket 연결 실패')),
    });
    client.activate();
  });
}

const a = await connect(minjun.token);
const b = await connect(seoyeon.token);
async function chat(from, to, name, content) {
  const sent = Date.now();
  from.client.publish({ destination: `/app/chat/${roomId}/send`, body: JSON.stringify({ content }) });
  while (Date.now() - sent < 5000 && !to.received.some((m) => m.content === content)) {
    await new Promise((done) => setTimeout(done, 5));
  }
  const got = to.received.find((m) => m.content === content);
  check(name, !!got, got ? `${got.at - sent}ms` : '5초 안에 도착하지 않음');
}
await chat(a, b, '채팅: 민준 → 서연 실시간 수신', '안녕하세요!');
await chat(b, a, '채팅: 서연 → 민준 실시간 수신', '네, 반가워요!');
await a.client.deactivate();
await b.client.deactivate();

console.log(`\n${passed}개 통과, ${failures.length}개 실패`);
process.exit(failures.length ? 1 : 0);
