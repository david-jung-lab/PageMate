// legal/*.json 으로 공개 웹 페이지(deploy/site)를 만든다. 약관을 고치면 다시 실행한다.
// 이름과 이메일은 저장소에 남기지 않고 Caddy 가 .env.deploy 값으로 채운다.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const escape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const fill = (s) => escape(s)
  .replaceAll('{{name}}', '{{env "OPERATOR_NAME"}}')
  .replaceAll('{{email}}', '<a href="mailto:{{env "OPERATOR_EMAIL"}}">{{env "OPERATOR_EMAIL"}}</a>');

const page = ({ title, intro, updated, sections }) => `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)} | PageMate</title>
<style>
body { max-width: 680px; margin: 0 auto; padding: 40px 20px 80px; font: 16px/1.75 -apple-system, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif; color: #222; word-break: keep-all; }
nav a { margin-right: 16px; } a { color: #2f5fa8; }
h1 { font-size: 26px; margin: 28px 0 8px; } h2 { font-size: 17px; margin: 32px 0 6px; }
p { margin: 0; white-space: pre-line; overflow-wrap: anywhere; } .meta { color: #666; font-size: 14px; margin-bottom: 20px; }
</style>
</head>
<body>
<nav><a href="/support">고객지원</a><a href="/privacy">개인정보처리방침</a><a href="/terms">이용약관</a></nav>
<h1>${escape(title)}</h1>
${updated ? `<p class="meta">${escape(updated)}</p>` : ''}
${intro ? `<p>${fill(intro)}</p>` : ''}
${sections.map((s) => `<h2>${escape(s.title)}</h2>\n<p>${fill(s.body)}</p>`).join('\n')}
</body>
</html>
`;

mkdirSync(new URL('deploy/site/', root), { recursive: true });
for (const name of ['privacy', 'terms', 'support']) {
  const doc = JSON.parse(readFileSync(new URL(`legal/${name}.json`, root), 'utf8'));
  writeFileSync(new URL(`deploy/site/${name}.html`, root), page(doc));
}
