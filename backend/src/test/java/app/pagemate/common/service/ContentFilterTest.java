package app.pagemate.common.service;

import app.pagemate.common.exception.PagemateException;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@DisplayName("ContentFilter")
class ContentFilterTest {

    @ParameterizedTest
    @DisplayName("부적절한 표현은 가리거나 거부한다")
    @ValueSource(strings = {"씨발 뭐야", "시1발", "개새끼야", "이 병신아", "What the FUCK", "you bitch"})
    void blocked(String text) {
        assertThat(ContentFilter.mask(text)).contains("**");
        assertThatThrownBy(() -> ContentFilter.requireClean(null, text)).isInstanceOf(PagemateException.class);
    }

    @ParameterizedTest
    @DisplayName("정상 표현은 그대로 둔다")
    @ValueSource(strings = {"아저씨 발 조심하세요", "근대의 시발점이 된 책", "아직 보지 못한 책이에요", "1866년 병신박해를 다룬 책",
            "새끼 고양이 책", "Shiitake 요리책", "Moby Dick 있어요"})
    void allowed(String text) {
        assertThat(ContentFilter.mask(text)).isEqualTo(text);
        ContentFilter.requireClean(text);
    }
}
