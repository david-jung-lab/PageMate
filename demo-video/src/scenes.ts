import type { Recording } from './Phone';

export const FPS = 30;
export const INTRO_SECONDS = 5;
export const OUTRO_SECONDS = 6;

// focus: 카드의 버튼과 상태가 읽히도록 휴대폰 윗부분을 확대해 보여준다
export const SCENES: { no: number; caption: string; focus?: boolean }[] = [
  { no: 1, caption: '로그인하면\n우리 동네 이웃의\n책장이 열립니다.' },
  { no: 2, caption: '읽고 싶은 책을 찾으면\n교환을 요청합니다.' },
  { no: 3, caption: '서연은 요청을 수락하며\n민준의 책 한 권을\n고릅니다.' },
  { no: 4, caption: '빌려주기 전,\n두 사람이 같은\n약속문에 동의합니다.' },
  { no: 5, caption: '만날 약속은\n실시간 채팅으로\n맞춥니다.' },
  { no: 6, caption: '한 명만 확인하면\n기다리고,\n둘 다 확인해야\n끝납니다.', focus: true },
  { no: 7, caption: '책을 돌려받은 뒤\n서로에게\n후기를 남깁니다.' },
];

export type Manifest = Record<string, Recording[]>;
export type DemoProps = { manifest: Manifest };

export const sceneFrames = (manifest: Manifest, no: number) =>
  Math.floor(Math.min(...manifest[no].map((r) => r.seconds)) * FPS);
