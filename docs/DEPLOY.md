# 무료 서버에 배포하기

서버 한 대에서 MySQL, 백엔드, HTTPS를 함께 돌린다. Oracle Cloud의 무료 ARM 서버를 기준으로 썼지만 Docker가 되는 리눅스 서버면 같다.

**확인한 범위.** 클라우드 리눅스 컨테이너(x86)에서 DB·서버·HTTPS 기동, 거래 한 바퀴와 실시간 채팅, 재시작 뒤 데이터 유지, 백업과 복원을 확인했다. 실제 Oracle 서버, 실제 도메인의 인증서 발급, ARM에서의 빌드는 확인하지 못했다.

## 1. 서버 만들기

1. Oracle Cloud에 가입하고 Ubuntu 서버를 만든다. 종류는 `VM.Standard.A1.Flex`, 크기는 **CPU 1개, 메모리 4GB**를 권한다. 전체는 메모리를 1GB쯤 쓰는데, 메모리 사용률이 낮은 무료 서버는 쉬는 서버로 보고 회수될 수 있어 크게 잡을수록 불리하다.
2. 서버의 네트워크 보안 목록에서 TCP 80과 443을 연다. DB 포트(3306)는 열지 않는다.
3. Oracle의 Ubuntu는 서버 안의 방화벽도 막혀 있는 경우가 많다. 접속해서 아래를 실행한다.

```bash
sudo iptables -I INPUT -p tcp -m multiport --dports 80,443 -j ACCEPT && sudo netfilter-persistent save
```

4. [Docker 공식 안내](https://docs.docker.com/engine/install/ubuntu/)대로 Docker를 설치한다.

## 2. 도메인 연결

iPhone 앱은 HTTPS 주소가 필요하다. 가진 도메인이 없으면 DuckDNS 같은 무료 도메인을 만들고 서버의 공인 IP를 가리키게 한다. 인증서는 서버가 자동으로 받는다.

## 3. 실행

저장소를 받은 폴더에서 실행한다. 처음에는 비밀번호가 채워진 `.env.deploy`가 만들어지고 끝난다.

```bash
deploy/up
```

`.env.deploy`에서 `DOMAIN`, 방침 페이지에 공개할 `OPERATOR_NAME`·`OPERATOR_EMAIL`, 소셜 로그인 값을 채우고 한 번 더 실행하면 빌드하고 띄운다. 코드를 새로 받은 뒤에도 같은 명령을 쓴다.

카카오와 구글 콘솔에 등록한 리디렉션 주소도 새 도메인으로 바꿔야 한다. 앱은 두 곳 모두 서버 주소를 쓴다: `https://<도메인>/v1/auth/oauth/kakao/callback`, `https://<도메인>/v1/auth/oauth/google/callback`

앱도 새 주소로 **다시 빌드**해야 한다. 빌드와 등록은 [APP_STORE.md](APP_STORE.md)를 따른다.

## 4. App Store 심사 기간

`.env.deploy`에서 `DEMO_LOGIN_ENABLED=true`로 바꾸고 `deploy/up`을 실행한다. `DEMO_LOGIN_KEY`는 앱 빌드의 `EXPO_PUBLIC_DEMO_LOGIN_KEY`와 같아야 한다. 심사가 끝나면 다시 `false`로 바꾼다.

## 5. 백업

```bash
deploy/backup
```

`backups/`에 저장되고 최근 14개만 남는다. 같은 서버 안에만 있으므로 가끔 내 컴퓨터로 복사한다. 아래는 매일 새벽 4시에 백업하는 `crontab -e` 예시다.

```
0 4 * * * /home/ubuntu/PageMate/deploy/backup
```

복원은 파일 이름을 바꿔 실행한다. **지금 DB 내용을 덮어쓴다.**

```bash
gunzip -c backups/<파일>.sql.gz | docker compose --env-file .env.deploy -f deploy/compose.yml exec -T mysql sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot pagemate'
```

## 6. 문제가 생기면

```bash
docker compose --env-file .env.deploy -f deploy/compose.yml logs --tail 100 server
```

`.env.deploy`의 DB 비밀번호는 DB를 처음 만들 때만 적용된다. 나중에 파일만 바꾸면 서버가 DB에 접속하지 못한다.
