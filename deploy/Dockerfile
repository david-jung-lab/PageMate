# 서버 이미지. 저장소 루트가 아니라 backend/ 를 빌드 컨텍스트로 쓴다 (deploy/compose.yml 참고).
FROM eclipse-temurin:21-jdk AS build
WORKDIR /src
COPY gradlew settings.gradle build.gradle ./
COPY gradle ./gradle
RUN sh ./gradlew --no-daemon dependencies --configuration runtimeClasspath > /dev/null
COPY src ./src
RUN sh ./gradlew --no-daemon bootJar

FROM eclipse-temurin:21-jre-alpine
RUN adduser -D -H pagemate
USER pagemate
COPY --from=build /src/build/libs/*-SNAPSHOT.jar /app.jar
# 알림 스케줄러와 날짜 계산이 한국 시간 기준이다
ENTRYPOINT ["java", "-Duser.timezone=Asia/Seoul", "-XX:MaxRAMPercentage=60", "-jar", "/app.jar"]
