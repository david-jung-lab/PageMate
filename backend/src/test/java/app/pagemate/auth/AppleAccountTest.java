package app.pagemate.auth;

import app.pagemate.auth.client.AppleOAuthClient;
import app.pagemate.auth.dto.AppleLoginRequest;
import app.pagemate.book.Book;
import app.pagemate.book.BookRepository;
import app.pagemate.book.BookStatus;
import app.pagemate.exchange.Exchange;
import app.pagemate.exchange.ExchangeRepository;
import app.pagemate.exchange.ExchangeStatus;
import app.pagemate.user.ProfileService;
import app.pagemate.user.User;
import app.pagemate.user.UserRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.annotation.Transactional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.verify;

@SpringBootTest
@ActiveProfiles("local")
@TestPropertySource(properties = {"demo.login.enabled=true", "demo.login.key="})
@Transactional
@DisplayName("Apple 로그인·탈퇴와 체험 계정 복구")
class AppleAccountTest {

    @MockitoBean AppleOAuthClient appleOAuthClient;
    @Autowired AuthService authService;
    @Autowired ProfileService profileService;
    @Autowired UserRepository userRepository;
    @Autowired BookRepository bookRepository;
    @Autowired ExchangeRepository exchangeRepository;

    private Long login() {
        given(appleOAuthClient.verify("id-token")).willReturn(new AppleOAuthClient.UserInfo("sub-1", null));
        given(appleOAuthClient.fetchRefreshToken("code")).willReturn("apple-refresh");
        return authService.loginWithApple(new AppleLoginRequest("id-token", "code", "김독서")).getUser().getId();
    }

    @Test
    @DisplayName("같은 Apple 계정은 같은 회원으로 로그인되고, 탈퇴하면 Apple 연결도 끊는다")
    void loginAndDelete() {
        Long id = login();
        assertThat(login()).isEqualTo(id);
        assertThat(userRepository.findById(id).orElseThrow().getNickname()).isEqualTo("김독서");

        profileService.deleteAccount(id);

        verify(appleOAuthClient).revoke("apple-refresh");
        assertThat(login()).isNotEqualTo(id);
    }

    @Test
    @DisplayName("Apple 이 계정 삭제를 알리면 회원도 탈퇴 처리한다")
    void accountDeletedByApple() {
        Long id = login();
        given(appleOAuthClient.verifyNotification("payload"))
                .willReturn(new AppleOAuthClient.AccountEvent("account-delete", "sub-1"));

        authService.handleAppleNotification("payload");

        assertThat(userRepository.findById(id).orElseThrow().isDeleted()).isTrue();
    }

    @Test
    @DisplayName("체험 계정을 탈퇴해도 다시 로그인되고, 묶여 있던 상대 책은 풀린다")
    void demoAccountComesBack() {
        Long lenderId = authService.loginAsDemo(null, DemoAccount.LENDER).getUser().getId();
        Long borrowerId = authService.loginAsDemo(null, DemoAccount.BORROWER).getUser().getId();
        User lender = userRepository.findById(lenderId).orElseThrow();
        Exchange exchange = exchangeRepository.findByUserIdAndStatusIn(
                borrowerId, java.util.List.of(ExchangeStatus.PENDING)).get(0);
        Book lenderBook = bookRepository.findByOwnerIdAndStatus(lender.getId(), BookStatus.AVAILABLE).get(0);
        exchange.accept(lenderBook);
        lenderBook.updateStatus(BookStatus.IN_PROGRESS);

        profileService.deleteAccount(borrowerId);
        assertThat(exchange.getStatus()).isEqualTo(ExchangeStatus.CANCELLED);
        assertThat(lenderBook.getStatus()).isEqualTo(BookStatus.AVAILABLE);

        Long again = authService.loginAsDemo(null, DemoAccount.BORROWER).getUser().getId();
        assertThat(again).isNotEqualTo(borrowerId);
        assertThat(exchangeRepository.countByUserIdAndStatus(again, ExchangeStatus.PENDING)).isEqualTo(1);
    }
}
