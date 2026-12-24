import { AbsoluteFill, Easing, interpolate, Sequence, useCurrentFrame, useVideoConfig } from 'remotion';
import { Phone, type Recording } from './Phone';
import { type DemoProps, FPS, INTRO_SECONDS, OUTRO_SECONDS, sceneFrames, SCENES } from './scenes';
import { color, sans, serifFont } from './theme';

const ease = { easing: Easing.out(Easing.cubic), extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

const Rise: React.FC<{ delay?: number; children: React.ReactNode; style?: React.CSSProperties }> = ({ delay = 0, children, style }) => {
  const t = interpolate(useCurrentFrame(), [delay, delay + 16], [0, 1], ease);
  return <div style={{ opacity: t, transform: `translateY(${(1 - t) * 24}px)`, ...style }}>{children}</div>;
};

const Wordmark: React.FC<{ size: number }> = ({ size }) => (
  <div style={{ fontFamily: serifFont, fontWeight: 700, fontSize: size, letterSpacing: '-0.03em', lineHeight: 1.1 }}>
    <span style={{ color: color.white }}>Page</span>
    <span style={{ color: color.sky }}>Mate</span>
    <span style={{ color: color.orange }}>.</span>
  </div>
);

const Intro: React.FC = () => {
  const { durationInFrames } = useVideoConfig();
  const out = interpolate(useCurrentFrame(), [durationInFrames - 10, durationInFrames - 1], [1, 0], ease);
  return (
    <AbsoluteFill style={{ backgroundColor: color.ink }}>
      <AbsoluteFill style={{ justifyContent: 'center', padding: '0 160px', gap: 44, opacity: out }}>
        <Rise><Wordmark size={176} /></Rise>
        <Rise delay={22}>
          <div style={{ fontFamily: serifFont, fontWeight: 700, fontSize: 68, lineHeight: 1.45, color: color.white, letterSpacing: '-0.02em' }}>
            책이 돌아올 때,<br />더 많은 것이 담겨있다
          </div>
        </Rise>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

const Scene: React.FC<{ caption: string; recordings: Recording[]; focus?: boolean }> = ({ caption, recordings, focus }) => {
  const enter = interpolate(useCurrentFrame(), [0, 14], [0, 1], ease);
  return (
    <AbsoluteFill style={{ backgroundColor: color.paper, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: focus ? '0 90px' : '0 130px' }}>
      <Rise delay={3} style={{ width: focus ? 480 : 640 }}>
        <div style={{ fontFamily: sans, fontWeight: 700, fontSize: focus ? 60 : 66, lineHeight: 1.38, letterSpacing: '-0.03em', color: color.text, whiteSpace: 'pre-line' }}>
          {caption}
        </div>
      </Rise>
      <div
        style={{
          display: 'flex', gap: focus ? 44 : 64, ...(focus && { alignSelf: 'flex-start', marginTop: 44 }), paddingRight: recordings.length === 1 ? 180 : 0,
          opacity: enter, transform: `translateX(${(1 - enter) * 40}px)`,
        }}
      >
        {recordings.map((r) => <Phone key={r.file} recording={r} scale={focus ? 1.32 : 1} />)}
      </div>
    </AbsoluteFill>
  );
};

const STACK = [
  ['서버', 'Java 21 · Spring Boot 3.4 · Spring Security · JPA · QueryDSL'],
  ['데이터', 'MySQL 8 · Flyway'],
  ['실시간', 'WebSocket · STOMP'],
  ['앱', 'React Native 0.76 · Expo 52 · TypeScript'],
];

const Outro: React.FC = () => (
  <AbsoluteFill style={{ backgroundColor: color.ink, justifyContent: 'center', padding: '0 160px', fontFamily: sans }}>
    <Rise><Wordmark size={64} /></Rise>
    <Rise delay={6} style={{ marginTop: 36, fontWeight: 700, fontSize: 84, color: color.white, letterSpacing: '-0.03em' }}>
      백엔드 개발자 손재이
    </Rise>
    <Rise delay={14} style={{ marginTop: 52, display: 'grid', gridTemplateColumns: '130px 1fr', rowGap: 18, fontSize: 36, fontWeight: 500 }}>
      {STACK.map(([label, value]) => (
        <div key={label} style={{ display: 'contents' }}>
          <div style={{ color: color.sky }}>{label}</div>
          <div style={{ color: color.white }}>{value}</div>
        </div>
      ))}
    </Rise>
    <Rise delay={22} style={{ marginTop: 56, fontSize: 38, fontWeight: 700, color: color.orange }}>
      github.com/wo2ek8 · github.com/david-jung-lab/PageMate
    </Rise>
  </AbsoluteFill>
);

export const Demo: React.FC<DemoProps> = ({ manifest }) => {
  let from = INTRO_SECONDS * FPS;
  const scenes = SCENES.map(({ no, caption, focus }) => {
    const frames = sceneFrames(manifest, no);
    const element = (
      <Sequence key={no} name={`장면 ${no}`} from={from} durationInFrames={frames}>
        <Scene caption={caption} recordings={manifest[no]} focus={focus} />
      </Sequence>
    );
    from += frames;
    return element;
  });
  return (
    <AbsoluteFill>
      <Sequence name="여는 화면" durationInFrames={INTRO_SECONDS * FPS}><Intro /></Sequence>
      {scenes}
      <Sequence name="닫는 화면" from={from} durationInFrames={OUTRO_SECONDS * FPS}><Outro /></Sequence>
    </AbsoluteFill>
  );
};
