// App Store Connect 에 올릴 등록 정보. scripts/release-ios metadata 가 사용한다.
// 개인 연락처와 도메인은 .env.release 에서 읽는다.
const { readFileSync, readdirSync } = require('node:fs');
const { join } = require('node:path');

const env = process.env;
const site = `https://${env.DOMAIN}`;
const NONE = 'NONE';

module.exports = {
  configVersion: 0,
  apple: {
    version: require('./app.json').expo.version,
    copyright: `2026 ${env.OPERATOR_NAME}`,
    categories: ['BOOKS', 'SOCIAL_NETWORKING'],
    info: {
      ko: {
        title: env.APP_STORE_NAME || 'PageMate',
        subtitle: '이웃과 책을 빌려주고 돌려받는 앱',
        promoText: '책장에 잠든 책을 이웃과 나눠 읽어 보세요. 요청부터 약속, 반납, 후기까지 한곳에서 이어집니다.',
        description: readFileSync(join(__dirname, 'store/description.ko.txt'), 'utf8').trim(),
        keywords: ['책대여', '도서대여', '책빌리기', '동네책', '독서', '교환독서', '이웃', '책장', '독서기록', '독서모임', '도서공유'],
        supportUrl: `${site}/support`,
        privacyPolicyUrl: `${site}/privacy`,
        screenshots: {
          APP_IPHONE_67: readdirSync(join(__dirname, 'store/screenshots'))
            .filter((f) => f.endsWith('.png')).sort().map((f) => `./store/screenshots/${f}`),
        },
      },
    },
    advisory: {
      alcoholTobaccoOrDrugUseOrReferences: NONE,
      contests: NONE,
      gamblingSimulated: NONE,
      gunsOrOtherWeapons: NONE,
      horrorOrFearThemes: NONE,
      matureOrSuggestiveThemes: NONE,
      medicalOrTreatmentInformation: NONE,
      profanityOrCrudeHumor: NONE,
      sexualContentGraphicAndNudity: NONE,
      sexualContentOrNudity: NONE,
      violenceCartoonOrFantasy: NONE,
      violenceRealistic: NONE,
      violenceRealisticProlongedGraphicOrSadistic: NONE,
      gambling: false,
      lootBox: false,
      unrestrictedWebAccess: false,
      advertising: false,
      ageAssurance: false,
      healthOrWellnessTopics: false,
      parentalControls: false,
      messagingAndChat: true,
      userGeneratedContent: true,
      kidsAgeBand: null,
      ageRatingOverride: NONE,
      koreaAgeRatingOverride: NONE,
    },
    release: { automaticRelease: false },
    review: {
      firstName: env.REVIEW_FIRST_NAME,
      lastName: env.REVIEW_LAST_NAME,
      email: env.OPERATOR_EMAIL,
      phone: env.REVIEW_PHONE,
      demoRequired: false,
      notes: readFileSync(join(__dirname, 'store/review-notes.txt'), 'utf8')
        .replace('{{devices}}', env.TESTED_DEVICES || '').trim(),
    },
  },
};
