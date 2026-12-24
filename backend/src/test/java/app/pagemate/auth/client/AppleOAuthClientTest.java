package app.pagemate.auth.client;

import app.pagemate.common.exception.PagemateException;
import io.jsonwebtoken.Jwts;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.mock.http.client.MockClientHttpRequest;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.UriComponentsBuilder;

import java.security.KeyPair;
import java.security.interfaces.RSAPublicKey;
import java.time.Instant;
import java.util.Base64;
import java.util.Date;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

@DisplayName("AppleOAuthClient - 토큰 검증")
class AppleOAuthClientTest {

    private static final KeyPair APPLE = Jwts.SIG.RS256.keyPair().build();
    private static final KeyPair ATTACKER = Jwts.SIG.RS256.keyPair().build();

    private AppleOAuthClient client;

    @BeforeEach
    void setUp() {
        client = new AppleOAuthClient("app.pagemate", "", "", "",
                NimbusJwtDecoder.withPublicKey((RSAPublicKey) APPLE.getPublic()).build(), RestClient.builder());
    }

    private String token(KeyPair key, String issuer, String audience, long expiresInSeconds) {
        return Jwts.builder().issuer(issuer).audience().single(audience).subject("apple-user-1")
                .claim("email", "relay@privaterelay.appleid.com")
                .expiration(Date.from(Instant.now().plusSeconds(expiresInSeconds)))
                .signWith(key.getPrivate(), Jwts.SIG.RS256).compact();
    }

    private void assertRejected(String token) {
        assertThatThrownBy(() -> client.verify(token)).isInstanceOf(PagemateException.class);
    }

    @Test
    @DisplayName("이 앱에 발급된 정상 토큰은 통과한다")
    void valid() {
        var info = client.verify(token(APPLE, "https://appleid.apple.com", "app.pagemate", 600));
        assertThat(info.oauthId()).isEqualTo("apple-user-1");
        assertThat(info.email()).isEqualTo("relay@privaterelay.appleid.com");
    }

    @Test
    @DisplayName("서명·앱·발급자·만료 중 하나라도 어긋나면 거부한다")
    void invalid() {
        assertRejected(token(ATTACKER, "https://appleid.apple.com", "app.pagemate", 600));
        assertRejected(token(APPLE, "https://appleid.apple.com", "com.other.app", 600));
        assertRejected(token(APPLE, "https://evil.example.com", "app.pagemate", 600));
        assertRejected(token(APPLE, "https://appleid.apple.com", "app.pagemate", -600));
        assertRejected("not-a-token");
    }

    @Test
    @DisplayName("서버 알림에서 이벤트와 사용자를 읽고, 로그인 토큰을 알림으로 보내면 거부한다")
    void notification() {
        String payload = Jwts.builder().issuer("https://appleid.apple.com").audience().single("app.pagemate")
                .claim("events", "{\"type\":\"consent-revoked\",\"sub\":\"apple-user-1\"}")
                .signWith(APPLE.getPrivate(), Jwts.SIG.RS256).compact();

        var event = client.verifyNotification(payload);
        assertThat(event.type()).isEqualTo("consent-revoked");
        assertThat(event.oauthId()).isEqualTo("apple-user-1");

        assertRejected(payload);
        assertThatThrownBy(() -> client.verifyNotification(
                token(APPLE, "https://appleid.apple.com", "app.pagemate", 600))).isInstanceOf(PagemateException.class);
    }

    @Test
    @DisplayName("탈퇴할 때 .p8 키로 서명한 요청을 Apple 에 보낸다")
    void revoke() {
        KeyPair key = Jwts.SIG.ES256.keyPair().build();
        String p8 = "-----BEGIN PRIVATE KEY-----\n"
                + Base64.getMimeEncoder().encodeToString(key.getPrivate().getEncoded()) + "\n-----END PRIVATE KEY-----";
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        AppleOAuthClient withKey = new AppleOAuthClient("app.pagemate", "TEAM", "KEY", p8,
                NimbusJwtDecoder.withPublicKey((RSAPublicKey) APPLE.getPublic()).build(), builder);

        server.expect(requestTo("https://appleid.apple.com/auth/revoke")).andExpect(request -> {
            var form = UriComponentsBuilder.fromUriString("?" + ((MockClientHttpRequest) request).getBodyAsString())
                    .build().getQueryParams();
            assertThat(form.getFirst("token")).isEqualTo("apple-refresh");
            var secret = Jwts.parser().verifyWith(key.getPublic()).build().parseSignedClaims(form.getFirst("client_secret"));
            assertThat(secret.getHeader().getKeyId()).isEqualTo("KEY");
            assertThat(secret.getPayload().getIssuer()).isEqualTo("TEAM");
            assertThat(secret.getPayload().getSubject()).isEqualTo("app.pagemate");
        }).andRespond(withSuccess());

        withKey.revoke("apple-refresh");
        server.verify();
    }
}
