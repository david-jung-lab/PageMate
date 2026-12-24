import { AbsoluteFill, interpolate, OffthreadVideo, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { color, sans } from './theme';

export type Recording = {
  file: string;
  seconds: number;
  taps: { at: number; x: number; y: number }[];
};

const NAMES: Record<string, string> = { borrower: '민준', lender: '서연' };
const HEIGHT = 912;
const widthOf = (height: number) => Math.round((height * 390) / 844);

/** 녹화에 남긴 실제 터치 위치에 손가락 표시를 겹친다. */
const Tap: React.FC<{ x: number; y: number; at: number; height: number }> = ({ x, y, at, height }) => {
  const t = useCurrentFrame() / useVideoConfig().fps - at;
  if (t < -0.12 || t > 0.6) return null;
  const opacity = interpolate(t, [-0.12, 0, 0.25, 0.6], [0, 0.42, 0.3, 0]);
  const scale = interpolate(t, [-0.12, 0.05, 0.6], [1.25, 0.85, 1.5]);
  return (
    <div
      style={{
        position: 'absolute', left: x * widthOf(height) - 32, top: y * height - 32, width: 64, height: 64,
        borderRadius: 32, backgroundColor: color.orange, border: `3px solid ${color.white}`,
        boxShadow: '0 2px 10px rgba(19,22,42,0.35)', opacity, transform: `scale(${scale})`,
      }}
    />
  );
};

export const Phone: React.FC<{ recording: Recording; scale?: number }> = ({ recording, scale = 1 }) => {
  const height = HEIGHT * scale;
  const width = widthOf(height);
  const account = recording.file.replace(/^.*-|\.mp4$/g, '');
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
      <div style={{ fontFamily: sans, fontWeight: 700, fontSize: 30, color: color.text }}>{NAMES[account]}</div>
      <div style={{ padding: 9, borderRadius: 50, backgroundColor: color.ink, boxShadow: '0 24px 60px rgba(19,22,42,0.22)' }}>
        <div style={{ position: 'relative', width, height, borderRadius: 41, overflow: 'hidden' }}>
          <AbsoluteFill>
            <OffthreadVideo src={staticFile(recording.file)} style={{ width, height }} muted />
          </AbsoluteFill>
          {recording.taps.map((tap) => <Tap key={tap.at} {...tap} height={height} />)}
        </div>
      </div>
    </div>
  );
};
