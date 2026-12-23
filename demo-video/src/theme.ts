import { continueRender, delayRender } from 'remotion';
import medium from 'pretendard/dist/web/static/woff2/Pretendard-Medium.woff2';
import bold from 'pretendard/dist/web/static/woff2/Pretendard-Bold.woff2';
import serif from '@expo-google-fonts/noto-serif-kr/700Bold/NotoSerifKR_700Bold.ttf';

// 앱의 로그인·홈 화면 색을 그대로 쓴다
export const color = {
  ink: '#13162A',
  paper: '#F2F4F8',
  text: '#1A1D24',
  sub: '#5C6270',
  blue: '#4A6CF7',
  sky: '#8FB6E0',
  orange: '#F4A261',
  white: '#FFFFFF',
};
export const sans = 'Pretendard';
export const serifFont = 'Noto Serif KR Local';

const handle = delayRender('글꼴 불러오기');
Promise.all(
  [
    new FontFace(sans, `url(${medium})`, { weight: '500' }),
    new FontFace(sans, `url(${bold})`, { weight: '700' }),
    new FontFace(serifFont, `url(${serif})`, { weight: '700' }),
  ].map(async (face) => document.fonts.add(await face.load())),
).then(() => continueRender(handle));
