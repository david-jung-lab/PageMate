# demo-* 스크립트 공용 함수. 직접 실행하지 않는다. (macOS 기본 bash 3.2 호환)

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="$ROOT/.env.demo"
RUN_DIR="$ROOT/.demo"
PID_FILE="$RUN_DIR/server.pid"
LOG_FILE="$RUN_DIR/server.log"
DEMO_DB_NAME=pagemate_demo
SERVER_PORT=8080
HEALTH_URL="http://localhost:$SERVER_PORT/v1/auth/demo/accounts"

say()  { printf '▸ %s\n' "$*"; }
die()  { printf '✗ %s\n' "$*" >&2; exit 1; }

random_hex() { LC_ALL=C od -An -N"$1" -tx1 /dev/urandom | tr -d ' \n'; }

# .env.demo 가 없을 때만 예시에서 만들고 비밀 값은 임의로 채운다 (화면에는 출력하지 않는다)
ensure_env() {
  [ -f "$ENV_FILE" ] && return 0
  (
    umask 077
    sed -e "s|^DB_PASSWORD=\$|DB_PASSWORD=$(random_hex 16)|" \
        -e "s|^JWT_SECRET=\$|JWT_SECRET=$(random_hex 32)|" \
        -e "s|^DEMO_LOGIN_KEY=\$|DEMO_LOGIN_KEY=$(random_hex 16)|" \
        "$ROOT/.env.demo.example" > "$ENV_FILE"
  )
  say ".env.demo 를 새로 만들었습니다 (임의 비밀번호·키 포함, 커밋 금지)"
}

# URL 에 & 와 ? 가 있어 source 하지 않고 한 줄씩 그대로 export 한다
load_env() {
  [ -f "$ENV_FILE" ] || die ".env.demo 가 없습니다. 먼저 scripts/demo-up 을 실행하세요."
  local line
  while IFS= read -r line || [ -n "$line" ]; do
    line="${line%$'\r'}"
    case "$line" in ''|'#'*) continue ;; *=*) ;; *) continue ;; esac
    export "${line%%=*}=${line#*=}"
  done < "$ENV_FILE"
  DEMO_DB_PORT="${DEMO_DB_PORT:-3316}"
}

# 데모 DB 는 반드시 이 컴퓨터의 데모 포트·데모 스키마여야 한다. 하나라도 다르면 즉시 중단.
assert_local_db() {
  local base="${DB_URL%%\?*}"
  case "$base" in
    "jdbc:mysql://127.0.0.1:$DEMO_DB_PORT/$DEMO_DB_NAME"|"jdbc:mysql://localhost:$DEMO_DB_PORT/$DEMO_DB_NAME") ;;
    *) die "DB_URL 이 로컬 데모 DB(127.0.0.1:$DEMO_DB_PORT/$DEMO_DB_NAME)가 아닙니다. 아무것도 건드리지 않고 중단합니다." ;;
  esac
}

compose() { docker compose -f "$ROOT/docker-compose.demo.yml" "$@"; }

require_docker() {
  command -v docker >/dev/null 2>&1 || die "docker 명령이 없습니다. Docker Desktop 을 설치하세요."
  docker info >/dev/null 2>&1 || die "Docker 가 꺼져 있습니다. Docker Desktop 을 켠 뒤 다시 실행하세요."
}

start_db() {
  say "MySQL 시작 (127.0.0.1:$DEMO_DB_PORT)"
  compose up -d --wait mysql >/dev/null || die "MySQL 이 뜨지 않았습니다. 포트 $DEMO_DB_PORT 사용 여부와 'docker logs pagemate-demo-mysql-1' 을 확인하세요."
}

# PID 가 재사용됐을 수 있으므로 실제로 데모 서버인지 명령줄까지 확인한다
server_running() {
  [ -f "$PID_FILE" ] || return 1
  ps -p "$(cat "$PID_FILE")" -o command= 2>/dev/null | grep -q 'pagemate.demo=true'
}

stop_server() {
  if server_running; then
    local pid i; pid="$(cat "$PID_FILE")"
    say "서버 종료"
    kill "$pid" 2>/dev/null || true
    for i in $(seq 1 40); do server_running || break; sleep 0.5; done
    if server_running; then kill -9 "$pid" 2>/dev/null || true; fi
  fi
  rm -f "$PID_FILE"
}

build_server() {
  say "서버 빌드"
  mkdir -p "$RUN_DIR"
  (cd "$ROOT/backend" && sh ./gradlew bootJar -q --console=plain) > "$RUN_DIR/build.log" 2>&1 \
    || { tail -20 "$RUN_DIR/build.log" >&2; die "서버 빌드 실패. Java 21 이 필요합니다. 전체 로그: .demo/build.log"; }
}

start_server() {
  if curl -s -o /dev/null --max-time 2 "http://localhost:$SERVER_PORT/"; then
    die "$SERVER_PORT 포트를 다른 프로그램이 쓰고 있습니다. 끈 뒤 다시 실행하세요."
  fi
  local jar; jar="$(ls "$ROOT"/backend/build/libs/*-SNAPSHOT.jar 2>/dev/null | head -1)"
  [ -n "$jar" ] || die "서버 jar 가 없습니다. scripts/demo-up 을 먼저 실행하세요."
  mkdir -p "$RUN_DIR"
  say "서버 시작 (localhost:$SERVER_PORT)"
  # 개인 application-local.yml 에 운영 DB 주소가 있을 수 있다.
  # demo 프로필로 그 파일을 읽지 않게 하고, 데이터소스도 직접 지정해 이중으로 막는다.
  (
    cd "$RUN_DIR"
    SPRING_PROFILES_ACTIVE=demo SERVER_PORT="$SERVER_PORT" \
    SPRING_DATASOURCE_URL="$DB_URL" SPRING_DATASOURCE_USERNAME="$DB_USERNAME" SPRING_DATASOURCE_PASSWORD="$DB_PASSWORD" \
    nohup java -Dpagemate.demo=true -Duser.timezone=Asia/Seoul -jar "$jar" > "$LOG_FILE" 2>&1 < /dev/null &
    echo $! > "$PID_FILE"
  )
  local i
  for i in $(seq 1 120); do
    if curl -s --max-time 2 "$HEALTH_URL" | grep -q '"available":true'; then
      say "서버 정상 응답 확인"
      return 0
    fi
    server_running || { grep -E 'ERROR|Caused by' "$LOG_FILE" | tail -5 >&2; die "서버가 시작 중 종료됐습니다. 전체 로그: .demo/server.log"; }
    sleep 1
  done
  die "2분 안에 서버가 응답하지 않았습니다. 로그: .demo/server.log"
}
