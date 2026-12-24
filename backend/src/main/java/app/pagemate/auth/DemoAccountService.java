package app.pagemate.auth;

import app.pagemate.book.Book;
import app.pagemate.book.BookRepository;
import app.pagemate.exchange.Exchange;
import app.pagemate.exchange.ExchangeRepository;
import app.pagemate.user.User;
import app.pagemate.user.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;

/**
 * 심사관이 체험 계정으로 회원 탈퇴까지 확인하고 나면 그 계정이 사라진다.
 * 다시 로그인하거나 다음 심사관이 들어올 때 막히지 않도록 새 체험 계정을 만들어 준다.
 */
@Service
@RequiredArgsConstructor
public class DemoAccountService {

    private record BookSeed(String title, String author, String publisher, String genre, String color) {}

    private final UserRepository userRepository;
    private final BookRepository bookRepository;
    private final ExchangeRepository exchangeRepository;

    @Transactional
    public User recreate(DemoAccount account) {
        boolean borrower = account == DemoAccount.BORROWER;
        String location = borrower ? "서울 강남구 · 역삼동" : "서울 강남구 · 삼성동";
        User user = userRepository.save(User.builder()
                .oauthProvider(account.getProvider())
                .oauthId(account.getOauthId())
                .nickname(account.getNickname())
                .handle(borrower ? "reviewer_demo" : "seoyeon_books")
                .bio(borrower ? "책으로 사람을 만나는 걸 좋아해요." : "소설과 에세이를 사랑하는 직장인이에요.")
                .avatarColor(borrower ? "blue" : "orange")
                .location(location)
                .tags(new ArrayList<>(List.of("소설", "에세이")))
                .isOnboarded(true)
                .build());

        List<BookSeed> seeds = borrower
                ? List.of(new BookSeed("여행의 이유", "김영하", "문학동네", "essay", "sage"),
                          new BookSeed("모순", "양귀자", "쓰다", "novel", "ink"))
                : List.of(new BookSeed("쇼코의 미소", "최은영", "문학동네", "novel", "plum"),
                          new BookSeed("언어의 온도", "이기주", "말글터", "essay", "sage"));
        List<Book> books = seeds.stream().map(s -> bookRepository.save(Book.builder()
                .owner(user).title(s.title()).author(s.author()).publisher(s.publisher())
                .genre(s.genre()).coverColor(s.color()).neighborhood(location)
                .description("깨끗하게 읽은 책이에요. 편하게 요청해 주세요.")
                .build())).toList();

        // 로그인하자마자 받은 요청을 수락해 볼 수 있게 상대 계정의 요청을 하나 넣는다
        DemoAccount other = borrower ? DemoAccount.LENDER : DemoAccount.BORROWER;
        userRepository.findByOauthProviderAndOauthId(other.getProvider(), other.getOauthId())
                .ifPresent(partner -> exchangeRepository.save(Exchange.builder()
                        .requester(partner).respondent(user).requestedBook(books.get(0)).build()));
        return user;
    }
}
