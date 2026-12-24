import { Composition, staticFile } from 'remotion';
import { Demo } from './Demo';
import { Review, REVIEW_SCENES, TITLE_SECONDS } from './Review';
import { type DemoProps, FPS, INTRO_SECONDS, type Manifest, OUTRO_SECONDS, sceneFrames, SCENES } from './scenes';

const size = { width: 1920, height: 1080, fps: FPS, durationInFrames: 1, defaultProps: { manifest: {} } as DemoProps };

// 녹화 길이가 바뀌면 영상 길이도 따라가도록 녹화 목록에서 계산한다
const metadata = (scenes: { no: number }[], extraSeconds: number) => async () => {
  const manifest: Manifest = await (await fetch(staticFile('recordings/manifest.json'))).json();
  const recorded = scenes.reduce((sum, { no }) => sum + sceneFrames(manifest, no), 0);
  return { durationInFrames: extraSeconds * FPS + recorded, props: { manifest } };
};

export const Root: React.FC = () => (
  <>
    <Composition id="PageMateDemo" component={Demo} {...size} calculateMetadata={metadata(SCENES, INTRO_SECONDS + OUTRO_SECONDS)} />
    <Composition id="PageMateReview" component={Review} {...size} calculateMetadata={metadata(REVIEW_SCENES, TITLE_SECONDS)} />
  </>
);
