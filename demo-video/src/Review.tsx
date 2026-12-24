import { AbsoluteFill, Sequence } from 'remotion';
import { Phone } from './Phone';
import { type DemoProps, FPS, sceneFrames } from './scenes';
import { color, sans } from './theme';

export const TITLE_SECONDS = 4;

// 심사관이 한국어를 읽지 못할 수 있어 영어를 함께 적는다
export const REVIEW_SCENES: { no: number; ko: string; en: string }[] = [
  { no: 1, ko: '체험 계정으로 로그인', en: 'Sign in with a demo account and browse books' },
  { no: 2, ko: '교환 요청', en: 'Request a book from a neighbor' },
  { no: 3, ko: '요청 수락', en: 'The owner accepts and picks a book in return' },
  { no: 4, ko: '약속문 동의', en: 'Both users agree to the lending promise' },
  { no: 5, ko: '1:1 채팅', en: 'Arrange the meeting in real-time chat' },
  { no: 8, ko: '사용자 신고', en: 'Report a user from the chat menu' },
  { no: 9, ko: '메시지 신고', en: 'Long-press a message to report it' },
  { no: 10, ko: '차단과 차단 해제', en: 'Block a user, then manage blocked users in Settings' },
  { no: 6, ko: '반납 확인', en: 'Both users confirm the return' },
  { no: 7, ko: '후기 작성', en: 'Leave a review to complete the exchange' },
  { no: 11, ko: '회원 탈퇴', en: 'Delete the account in the app, with two confirmations' },
];

const Title: React.FC = () => (
  <AbsoluteFill style={{ backgroundColor: color.ink, color: color.white, fontFamily: sans, justifyContent: 'center', padding: '0 160px' }}>
    <div style={{ fontWeight: 700, fontSize: 96, letterSpacing: '-0.03em' }}>PageMate 기능 시연</div>
    <div style={{ marginTop: 20, fontWeight: 500, fontSize: 46, color: color.sky }}>Feature walkthrough</div>
    <div style={{ marginTop: 56, fontWeight: 500, fontSize: 34, lineHeight: 1.6 }}>
      웹 버전을 로컬 서버에서 실행해 녹화한 화면입니다.<br />Recorded from the web version, not on an iOS device.
    </div>
  </AbsoluteFill>
);

export const Review: React.FC<DemoProps> = ({ manifest }) => {
  let from = TITLE_SECONDS * FPS;
  return (
    <AbsoluteFill style={{ backgroundColor: color.paper }}>
      <Sequence durationInFrames={from}><Title /></Sequence>
      {REVIEW_SCENES.map(({ no, ko, en }) => {
        const start = from;
        from += sceneFrames(manifest, no);
        return (
          <Sequence key={no} from={start} durationInFrames={from - start}>
            <AbsoluteFill style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: '0 130px', fontFamily: sans }}>
              <div style={{ width: 660, color: color.text }}>
                <div style={{ fontWeight: 700, fontSize: 66, lineHeight: 1.35, letterSpacing: '-0.03em' }}>{ko}</div>
                <div style={{ marginTop: 20, fontWeight: 500, fontSize: 38, lineHeight: 1.45, color: color.sub }}>{en}</div>
              </div>
              <div style={{ display: 'flex', gap: 64, paddingRight: manifest[no].length === 1 ? 180 : 0 }}>
                {manifest[no].map((r) => <Phone key={r.file} recording={r} />)}
              </div>
              <div style={{ position: 'absolute', left: 130, bottom: 60, fontWeight: 500, fontSize: 24, color: color.sub }}>웹 버전 녹화 · Web version</div>
            </AbsoluteFill>
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};
