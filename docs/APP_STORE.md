# App Store 제출

`scripts/release-ios`가 빌드 업로드와 등록 정보 입력까지 하고, **심사 제출 버튼은 App Store Connect에서 직접 누른다.**

**확인한 범위.** 등록 정보는 EAS CLI의 스키마로 검증했고, 서버 쪽 Apple 로그인은 가짜 Apple 키로 만든 토큰과 테스트로 확인했다. 실제 Apple 계정 로그인, iOS 빌드, App Store Connect 업로드는 아직 해 보지 못했다.

## 준비된 것

| 항목 | 위치 |
|---|---|
| 앱 이름·설명·키워드·카테고리·연령 질문 | `store.config.js`, `store/description.ko.txt` |
| 스크린샷 5장 (6.9인치, 1320×2868) | `store/screenshots/` |
| 심사 메모 (영문) | `store/review-notes.txt` |
| 개인정보처리방침·약관·고객지원 페이지 | 서버의 `/privacy`, `/terms`, `/support` (원문 `legal/*.json`) |

스크린샷은 웹으로 실행한 같은 앱의 화면이라 iPhone과 글꼴이 조금 다르다.

## 1. 서버

[DEPLOY.md](DEPLOY.md)대로 띄우고 `.env.deploy`의 `DEMO_LOGIN_ENABLED=true`로 둔다. 체험 데이터의 날짜는 DB를 처음 만든 날이 기준이라 **제출 직전에 만드는 편이 좋다.**

## 2. 콘솔 설정

- **Google Cloud**: 웹 클라이언트의 승인된 리디렉션 URI에 `https://<도메인>/v1/auth/oauth/google/callback`
- **Kakao Developers**: Redirect URI에 `https://<도메인>/v1/auth/oauth/kakao/callback`
- **Apple Developer**
  - Identifiers > `app.pagemate` > Sign in with Apple을 켜고, 서버 알림 주소에 `https://<도메인>/v1/auth/oauth/apple/notifications`
  - Keys에서 Sign in with Apple 키를 만들어 팀 ID, 키 ID, `.p8` 내용을 서버의 `.env.deploy`에 넣고 `deploy/up`을 다시 실행

## 3. 빌드와 등록 정보

Node가 있는 컴퓨터면 된다. Mac이 아니어도 된다. 처음에는 Expo와 Apple 로그인을 묻는다.

```bash
scripts/release-ios check
```

`.env.release`가 만들어지면 채우고 다시 실행한다. 모두 ✓이면 빌드한다.

```bash
scripts/release-ios build
```

App Store Connect에서 빌드 처리가 끝나면 등록 정보를 올린다. 기존에 입력해 둔 내용은 덮어쓴다.

```bash
scripts/release-ios metadata
```

## 4. App Store Connect에서 직접 할 것

- **앱이 수집하는 개인정보** (자동 입력이 안 된다). 추적은 모두 "아니요", 목적은 모두 "앱 기능", 모두 사용자와 연결됨

| 종류 | 이유 |
|---|---|
| 이름, 이메일 주소 | 소셜 로그인 |
| 사용자 ID | 계정 식별 |
| 기기 ID | 푸시 토큰 |
| 사진 또는 비디오 | 채팅 사진 |
| 이메일 또는 문자 메시지 | 앱 안의 채팅 |
| 대략적인 위치 | 동네 이름 |
| 기타 사용자 콘텐츠 | 책 소개, 후기, 자기소개 |

- **iPhone 화면 녹화**를 App Review 정보의 첨부 파일로 올린다. 이전 리젝(2.1)에서 요구한 항목이다.
- 버전에 방금 올린 빌드를 고르고 **심사에 제출**

### 녹화 순서 (한 번에, 3분 안팎)

1. 앱 아이콘을 눌러 실행 → "민준으로 시작"
2. 홈에서 책 상세 → 교환 요청하기
3. 메시지 → 대화방에서 메시지 전송 → 상대 말풍선을 길게 눌러 신고
4. ··· > 차단하기 → 마이 > 차단한 사용자에서 해제
5. 마이 > 프로필 편집 > 현재 위치 (권한 창이 보이게)
6. 로그아웃 → "서연으로 시작" → 교환에서 받은 요청 수락
7. 로그아웃 → Apple로 로그인하는 모습
8. 마이 > 회원 탈퇴 → 두 번 확인 → 로그인 화면

체험 계정을 탈퇴해도 다시 누르면 새로 만들어진다.

## 5. 통과한 뒤

서버의 `DEMO_LOGIN_ENABLED=false`로 바꾸고 `deploy/up`을 실행한다. 앱의 체험 버튼이 사라진다.

신고는 약속한 대로 24시간 안에 확인한다. 아직 관리자 화면이 없어 서버에서 조회한다.

```bash
deploy/reports
```
