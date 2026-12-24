package app.pagemate.common.exception;

import lombok.Getter;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;

@Getter
@RequiredArgsConstructor
public enum ErrorCode {

    // Auth
    UNAUTHORIZED("인증 토큰이 없거나 만료되었습니다.", HttpStatus.UNAUTHORIZED),
    FORBIDDEN("접근 권한이 없습니다.", HttpStatus.FORBIDDEN),
    INVALID_TOKEN("유효하지 않은 토큰입니다.", HttpStatus.UNAUTHORIZED),
    DEMO_LOGIN_DISABLED("사용할 수 없는 로그인 방식입니다.", HttpStatus.FORBIDDEN),

    // User
    USER_NOT_FOUND("사용자를 찾을 수 없습니다.", HttpStatus.NOT_FOUND),
    DUPLICATE_HANDLE("이미 사용 중인 핸들입니다.", HttpStatus.CONFLICT),

    // Book
    BOOK_NOT_FOUND("도서를 찾을 수 없습니다.", HttpStatus.NOT_FOUND),
    KAKAO_API_ERROR("카카오 도서 검색 중 오류가 발생했습니다.", HttpStatus.BAD_GATEWAY),
    BOOK_NOT_AVAILABLE("교환 불가 상태의 도서입니다.", HttpStatus.BAD_REQUEST),
    BOOK_ACCESS_DENIED("본인 소유 도서만 수정할 수 있습니다.", HttpStatus.FORBIDDEN),

    // Exchange
    SELF_EXCHANGE("본인 도서에 교환 요청할 수 없습니다.", HttpStatus.BAD_REQUEST),
    DUPLICATE_REQUEST("이미 요청한 도서입니다.", HttpStatus.CONFLICT),
    EXCHANGE_NOT_FOUND("교환 요청을 찾을 수 없습니다.", HttpStatus.NOT_FOUND),
    EXCHANGE_ACCESS_DENIED("교환 요청에 대한 권한이 없습니다.", HttpStatus.FORBIDDEN),

    // Chat
    CHAT_ROOM_NOT_FOUND("채팅방을 찾을 수 없습니다.", HttpStatus.NOT_FOUND),
    CHAT_ACCESS_DENIED("채팅방 참여자만 접근할 수 있습니다.", HttpStatus.FORBIDDEN),
    IMAGE_UPLOAD_FAILED("이미지 업로드에 실패했습니다.", HttpStatus.INTERNAL_SERVER_ERROR),
    INVALID_IMAGE_TYPE("이미지 파일만 업로드할 수 있습니다.", HttpStatus.BAD_REQUEST),
    IMAGE_TOO_LARGE("이미지 용량이 너무 큽니다. (최대 5MB)", HttpStatus.PAYLOAD_TOO_LARGE),

    // Notification
    NOTIFICATION_NOT_FOUND("알림을 찾을 수 없습니다.", HttpStatus.NOT_FOUND),
    NOTIFICATION_ACCESS_DENIED("본인 알림에만 접근할 수 있습니다.", HttpStatus.FORBIDDEN),

    // Review
    REVIEW_NOT_FOUND("평가를 찾을 수 없습니다.", HttpStatus.NOT_FOUND),
    REVIEW_ALREADY_EXISTS("이미 평가를 남기셨습니다.", HttpStatus.CONFLICT),

    // Report
    REPORT_TARGET_NOT_FOUND("신고 대상을 찾을 수 없습니다.", HttpStatus.NOT_FOUND),
    SELF_REPORT("본인은 신고할 수 없습니다.", HttpStatus.BAD_REQUEST),
    DUPLICATE_REPORT("이미 신고한 대상입니다.", HttpStatus.CONFLICT),

    // Block
    SELF_BLOCK("본인은 차단할 수 없습니다.", HttpStatus.BAD_REQUEST),
    BLOCKED_USER("차단된 사용자입니다.", HttpStatus.FORBIDDEN),

    // Content
    OBJECTIONABLE_CONTENT("부적절한 표현이 포함되어 있어요. 내용을 수정해 주세요.", HttpStatus.BAD_REQUEST),

    // Common
    VALIDATION_ERROR("요청 값 검증에 실패했습니다.", HttpStatus.BAD_REQUEST),
    NOT_FOUND("리소스를 찾을 수 없습니다.", HttpStatus.NOT_FOUND),
    INTERNAL_ERROR("서버 내부 오류가 발생했습니다.", HttpStatus.INTERNAL_SERVER_ERROR);

    private final String message;
    private final HttpStatus status;
}
