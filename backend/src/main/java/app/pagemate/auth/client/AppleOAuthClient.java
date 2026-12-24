package app.pagemate.auth.client;

import app.pagemate.common.exception.ErrorCode;
import app.pagemate.common.exception.PagemateException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.jsonwebtoken.Jwts;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtClaimValidator;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.util.StringUtils;
import org.springframework.web.client.RestClient;

import java.security.KeyFactory;
import java.security.PrivateKey;
import java.security.spec.PKCS8EncodedKeySpec;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Collection;
import java.util.Date;

/**
 * Sign in with Apple.
 * 로그인은 앱이 받은 identityToken 의 서명만 확인하면 되므로 별도 키가 필요 없다.
 * 키(팀 ID·키 ID·.p8)는 탈퇴할 때 Apple 쪽 연결을 끊는 데 쓴다.
 */
@Slf4j
@Component
public class AppleOAuthClient {

    private static final String ISSUER = "https://appleid.apple.com";

    private final String clientId;
    private final String teamId;
    private final String keyId;
    private final String privateKey;
    private final JwtDecoder jwtDecoder;
    private final RestClient restClient;
    private final ObjectMapper objectMapper = new ObjectMapper();

    @Autowired
    public AppleOAuthClient(
            @Value("${oauth.apple.client-id:app.pagemate}") String clientId,
            @Value("${oauth.apple.team-id:}") String teamId,
            @Value("${oauth.apple.key-id:}") String keyId,
            @Value("${oauth.apple.private-key:}") String privateKey
    ) {
        this(clientId, teamId, keyId, privateKey,
                NimbusJwtDecoder.withJwkSetUri(ISSUER + "/auth/keys").build(),
                RestClient.builder().requestFactory(requestFactory()));
    }

    /** Apple 이 응답하지 않아도 로그인·탈퇴가 오래 멈추지 않게 한다. */
    private static SimpleClientHttpRequestFactory requestFactory() {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(5));
        factory.setReadTimeout(Duration.ofSeconds(5));
        return factory;
    }

    AppleOAuthClient(String clientId, String teamId, String keyId, String privateKey,
                     NimbusJwtDecoder decoder, RestClient.Builder restClientBuilder) {
        this.clientId = clientId;
        this.teamId = teamId;
        this.keyId = keyId;
        this.privateKey = privateKey;
        // 다른 앱에 발급된 토큰으로 로그인하지 못하게 aud 를 반드시 확인한다
        decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(
                JwtValidators.createDefaultWithIssuer(ISSUER),
                new JwtClaimValidator<Collection<String>>("aud", aud -> aud != null && aud.contains(clientId))));
        this.jwtDecoder = decoder;
        this.restClient = restClientBuilder.build();
    }

    public UserInfo verify(String identityToken) {
        Jwt jwt = decode(identityToken);
        if (!StringUtils.hasText(jwt.getSubject())) {
            throw new PagemateException(ErrorCode.UNAUTHORIZED);
        }
        return new UserInfo(jwt.getSubject(), jwt.getClaimAsString("email"));
    }

    /** Apple 이 서버로 보내는 계정 변경 알림. 서명이 맞지 않으면 거부한다. */
    public AccountEvent verifyNotification(String payload) {
        String events = decode(payload).getClaimAsString("events");
        try {
            JsonNode node = objectMapper.readTree(events == null ? "{}" : events);
            String type = node.path("type").asText();
            String sub = node.path("sub").asText();
            if (type.isEmpty() || sub.isEmpty()) {
                throw new PagemateException(ErrorCode.UNAUTHORIZED);
            }
            return new AccountEvent(type, sub);
        } catch (com.fasterxml.jackson.core.JsonProcessingException e) {
            throw new PagemateException(ErrorCode.UNAUTHORIZED);
        }
    }

    /** 탈퇴 때 쓸 토큰을 받아 둔다. 실패해도 로그인은 막지 않는다. */
    public String fetchRefreshToken(String authorizationCode) {
        if (!hasKey() || !StringUtils.hasText(authorizationCode)) return null;
        try {
            MultiValueMap<String, String> params = credentials();
            params.add("grant_type", "authorization_code");
            params.add("code", authorizationCode);
            JsonNode body = post("/auth/token", params).body(JsonNode.class);
            return body == null ? null : body.path("refresh_token").asText(null);
        } catch (Exception e) {
            log.warn("Apple 토큰 발급 실패: {}", e.getClass().getSimpleName());
            return null;
        }
    }

    /** 앱과 Apple 계정의 연결을 끊는다. 실패해도 탈퇴는 진행한다. */
    public void revoke(String refreshToken) {
        try {
            MultiValueMap<String, String> params = credentials();
            params.add("token", refreshToken);
            params.add("token_type_hint", "refresh_token");
            post("/auth/revoke", params).toBodilessEntity();
        } catch (Exception e) {
            log.error("Apple 연결 해제 실패: {}", e.getClass().getSimpleName());
        }
    }

    private Jwt decode(String token) {
        try {
            return jwtDecoder.decode(token);
        } catch (JwtException e) {
            log.warn("Apple 토큰 검증 실패: {}", e.getMessage());
            throw new PagemateException(ErrorCode.UNAUTHORIZED);
        }
    }

    private boolean hasKey() {
        return StringUtils.hasText(teamId) && StringUtils.hasText(keyId) && StringUtils.hasText(privateKey);
    }

    private RestClient.ResponseSpec post(String path, MultiValueMap<String, String> params) {
        return restClient.post().uri(ISSUER + path)
                .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                .body(params)
                .retrieve();
    }

    private MultiValueMap<String, String> credentials() throws Exception {
        // .p8 파일 내용을 그대로 넣어도, 머리말과 줄바꿈을 뺀 한 줄로 넣어도 읽는다
        String base64 = privateKey.replaceAll("-----[A-Z ]+-----|\\\\n|\\s", "");
        PrivateKey key = KeyFactory.getInstance("EC")
                .generatePrivate(new PKCS8EncodedKeySpec(Base64.getDecoder().decode(base64)));
        Instant now = Instant.now();
        String clientSecret = Jwts.builder()
                .header().keyId(keyId).and()
                .issuer(teamId)
                .subject(clientId)
                .audience().single(ISSUER)
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plusSeconds(300)))
                .signWith(key, Jwts.SIG.ES256)
                .compact();
        MultiValueMap<String, String> params = new LinkedMultiValueMap<>();
        params.add("client_id", clientId);
        params.add("client_secret", clientSecret);
        return params;
    }

    public record UserInfo(String oauthId, String email) {}

    public record AccountEvent(String type, String oauthId) {}
}
