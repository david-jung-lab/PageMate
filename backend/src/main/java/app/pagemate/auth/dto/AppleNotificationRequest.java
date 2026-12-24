package app.pagemate.auth.dto;

import jakarta.validation.constraints.NotBlank;

public record AppleNotificationRequest(@NotBlank String payload) {
}
