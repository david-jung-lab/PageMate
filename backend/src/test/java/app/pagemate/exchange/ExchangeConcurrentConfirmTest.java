package app.pagemate.exchange;

import app.pagemate.auth.OAuthProvider;
import app.pagemate.auth.client.GoogleOAuthClient;
import app.pagemate.auth.client.KakaoOAuthClient;
import app.pagemate.book.Book;
import app.pagemate.book.BookRepository;
import app.pagemate.common.security.JwtProvider;
import app.pagemate.common.service.ImageStorage;
import app.pagemate.user.User;
import app.pagemate.user.UserRepository;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.time.LocalDate;
import java.util.List;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.function.Supplier;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

/**
 * 두 사람이 같은 순간에 요청해도 한쪽 처리가 사라지지 않아야 한다.
 *
 * 두 스레드가 각자 커밋해야 경쟁이 생기므로 {@code @Transactional} 롤백을 쓰지 않는다.
 * CI 에서는 H2 로, 로컬에서는 scripts/demo-race-test 로 MySQL + Flyway 스키마에서 돈다.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("local")
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class ExchangeConcurrentConfirmTest {

    private static final int ROUNDS = 50;

    @Autowired MockMvc mockMvc;
    @Autowired UserRepository userRepository;
    @Autowired BookRepository bookRepository;
    @Autowired ExchangeRepository exchangeRepository;
    @Autowired JwtProvider jwtProvider;
    @Autowired JdbcTemplate jdbc;

    @MockitoBean KakaoOAuthClient kakaoOAuthClient;
    @MockitoBean GoogleOAuthClient googleOAuthClient;
    @MockitoBean ImageStorage imageStorage;

    private final ExecutorService pool = Executors.newFixedThreadPool(2);
    private User requester;
    private User respondent;
    private Book requestedBook;
    private Book selectedBook;

    @BeforeAll
    void setUp() {
        requester = saveUser("race_req");
        respondent = saveUser("race_resp");
        requestedBook = saveBook(respondent);
        selectedBook = saveBook(requester);
    }

    // 다른 테스트와 H2 컨텍스트를 공유하므로 커밋한 데이터를 직접 지운다
    @AfterAll
    void tearDown() {
        pool.shutdownNow();
        Object[] users = {requester.getId(), respondent.getId()};
        jdbc.update("DELETE FROM notifications WHERE user_id IN (?, ?)", users);
        jdbc.update("DELETE FROM reviews WHERE reviewer_id IN (?, ?)", users);
        String rooms = "(SELECT id FROM chat_rooms WHERE requester_id IN (?, ?))";
        jdbc.update("DELETE FROM messages WHERE room_id IN " + rooms, users);
        jdbc.update("DELETE FROM chat_room_participants WHERE room_id IN " + rooms, users);
        jdbc.update("DELETE FROM chat_rooms WHERE requester_id IN (?, ?)", users);
        jdbc.update("DELETE FROM exchanges WHERE requester_id IN (?, ?)", users);
        jdbc.update("DELETE FROM books WHERE user_id IN (?, ?)", users);
        jdbc.update("DELETE FROM users WHERE id IN (?, ?)", users);
    }

    @Test
    @DisplayName("약속문 동시 동의 → 항상 PLEDGED")
    void pledge() throws Exception {
        assertNoLostConfirm(ExchangeStatus.ACCEPTED, ExchangeStatus.PLEDGED,
                id -> post("/exchanges/" + id + "/pledge"));
    }

    @Test
    @DisplayName("1차 교환 동시 확인 → 항상 FIRST_EXCHANGED")
    void firstConfirm() throws Exception {
        assertNoLostConfirm(ExchangeStatus.SCHEDULED, ExchangeStatus.FIRST_EXCHANGED,
                id -> patch("/exchanges/" + id + "/complete")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"durationDays\":7}"));
    }

    @Test
    @DisplayName("2차 교환 동시 확인 → 항상 SECOND_EXCHANGED")
    void secondConfirm() throws Exception {
        assertNoLostConfirm(ExchangeStatus.FIRST_EXCHANGED, ExchangeStatus.SECOND_EXCHANGED,
                id -> patch("/exchanges/" + id + "/complete-second"));
    }

    @Test
    @DisplayName("후기 동시 작성 → 항상 COMPLETED")
    void review() throws Exception {
        assertNoLostConfirm(ExchangeStatus.SECOND_EXCHANGED, ExchangeStatus.COMPLETED,
                id -> post("/exchanges/" + id + "/reviews")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rating\":5}"));
    }

    @Test
    @DisplayName("요청 취소와 수락이 동시에 오면 한쪽만 성공한다")
    void cancelVersusAccept() throws Exception {
        int bothSucceeded = 0;
        for (int i = 0; i < ROUNDS; i++) {
            Long id = saveExchange(ExchangeStatus.PENDING);
            makeBooksAvailable();
            CyclicBarrier barrier = new CyclicBarrier(2);
            Future<Integer> cancel = pool.submit(() -> send(barrier, () -> patch("/exchanges/" + id + "/cancel"), requester));
            Future<Integer> accept = pool.submit(() -> send(barrier, () -> accept(id, selectedBook), respondent));
            boolean cancelled = cancel.get() == 200;
            boolean accepted = accept.get() == 200;
            assertThat(cancelled || accepted).as("둘 중 하나는 성공해야 한다").isTrue();
            if (cancelled && accepted) bothSucceeded++;
        }
        System.out.printf("[동시 확인] 취소 vs 수락: %d회 중 둘 다 성공 %d회%n", ROUNDS, bothSucceeded);
        assertThat(bothSucceeded).as("취소와 수락이 모두 성공한 횟수").isZero();
    }

    @Test
    @DisplayName("같은 책에 걸린 두 요청을 동시에 수락하면 하나만 성공한다")
    void acceptSameBookConcurrently() throws Exception {
        int doubleLent = 0;
        int errors = 0;
        for (int i = 0; i < ROUNDS; i++) {
            Long first = saveExchange(ExchangeStatus.PENDING);
            Long second = saveExchange(ExchangeStatus.PENDING);
            makeBooksAvailable();
            CyclicBarrier barrier = new CyclicBarrier(2);
            Future<Integer> a = pool.submit(() -> send(barrier, () -> accept(first, selectedBook), respondent));
            Future<Integer> b = pool.submit(() -> send(barrier, () -> accept(second, selectedBook), respondent));
            List<Integer> statuses = List.of(a.get(), b.get());
            if (statuses.equals(List.of(200, 200))) doubleLent++;
            else if (!statuses.contains(200) || !statuses.contains(400)) errors++;
        }
        System.out.printf("[동시 확인] 같은 책 두 요청 수락: %d회 중 둘 다 성공 %d회, 오류 응답 %d회%n", ROUNDS, doubleLent, errors);
        assertThat(doubleLent).as("같은 책이 두 거래에 묶인 횟수").isZero();
        assertThat(errors).as("한쪽 200, 한쪽 400 이 아닌 횟수").isZero();
    }

    @Test
    @DisplayName("이미 다른 거래에 묶인 책의 요청은 차례로 수락해도 거절된다")
    void acceptAlreadyLentBook() throws Exception {
        Book anotherBook = saveBook(requester);
        Long first = saveExchange(ExchangeStatus.PENDING);
        Long second = saveExchange(ExchangeStatus.PENDING);
        makeBooksAvailable();
        CyclicBarrier alone = new CyclicBarrier(1);

        assertThat(send(alone, () -> accept(first, selectedBook), respondent)).isEqualTo(200);
        int status = send(alone, () -> accept(second, anotherBook), respondent);

        System.out.printf("[동시 확인] 이미 묶인 책의 두 번째 수락: HTTP %d%n", status);
        assertThat(status).isEqualTo(400);
        assertThat(exchangeRepository.findById(second).orElseThrow().getStatus()).isEqualTo(ExchangeStatus.PENDING);
    }

    private MockHttpServletRequestBuilder accept(Long exchangeId, Book book) {
        return patch("/exchanges/" + exchangeId + "/respond")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"action\":\"ACCEPT\",\"selectedBookId\":" + book.getId() + "}");
    }

    private void makeBooksAvailable() {
        jdbc.update("UPDATE books SET status = 'AVAILABLE' WHERE id IN (?, ?)", requestedBook.getId(), selectedBook.getId());
    }

    private interface RequestFor {
        MockHttpServletRequestBuilder build(Long exchangeId);
    }

    private void assertNoLostConfirm(ExchangeStatus from, ExchangeStatus to, RequestFor request) throws Exception {
        int stuck = 0;
        int errors = 0;
        for (int i = 0; i < ROUNDS; i++) {
            Long id = saveExchange(from);
            CyclicBarrier barrier = new CyclicBarrier(2);
            Future<Integer> a = pool.submit(() -> send(barrier, () -> request.build(id), requester));
            Future<Integer> b = pool.submit(() -> send(barrier, () -> request.build(id), respondent));
            if (a.get() != 200 || b.get() != 200) errors++;
            if (exchangeRepository.findById(id).orElseThrow().getStatus() != to) stuck++;
        }
        System.out.printf("[동시 확인] %s → %s: %d회 중 멈춤 %d회, 오류 응답 %d회%n", from, to, ROUNDS, stuck, errors);
        assertThat(stuck).as("두 사람이 모두 확인했는데 %s 에 멈춘 횟수", from).isZero();
        assertThat(errors).as("200 이 아닌 응답이 나온 횟수").isZero();
    }

    private int send(CyclicBarrier barrier, Supplier<MockHttpServletRequestBuilder> request, User user) throws Exception {
        String token = jwtProvider.createAccessToken(user.getId());
        barrier.await();
        return mockMvc.perform(request.get().header("Authorization", "Bearer " + token))
                .andReturn().getResponse().getStatus();
    }

    private User saveUser(String prefix) {
        String key = prefix + "_" + System.nanoTime();
        return userRepository.save(User.builder()
                .oauthProvider(OAuthProvider.KAKAO)
                .oauthId(key).nickname(prefix).handle(key).avatarColor("blue")
                .build());
    }

    private Book saveBook(User owner) {
        return bookRepository.save(Book.builder()
                .owner(owner).title("책").author("작가").genre("소설").coverColor("blue")
                .build());
    }

    private Long saveExchange(ExchangeStatus status) {
        return exchangeRepository.save(Exchange.builder()
                .requester(requester).respondent(respondent)
                .requestedBook(requestedBook).selectedBook(selectedBook)
                .status(status)
                .firstExchangeDate(LocalDate.now()).firstExchangePlace("역삼역")
                .build()).getId();
    }
}
