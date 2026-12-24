package app.pagemate.auth.dto;

import jakarta.validation.constraints.NotBlank;

/** fullName 은 Apple 이 첫 로그인에만 앱에 알려주므로 없을 수 있다. */
public record AppleLoginRequest(@NotBlank String identityToken, String authorizationCode, String fullName) {
}
