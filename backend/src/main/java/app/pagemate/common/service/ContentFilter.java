package app.pagemate.common.service;

import app.pagemate.common.exception.ErrorCode;
import app.pagemate.common.exception.PagemateException;

import java.util.regex.Pattern;

/**
 * 욕설·성적 비하 표현이 올라가지 않게 막는다 (App Store 심사 지침 1.2).
 * 채팅은 대화가 끊기지 않게 가리고, 프로필·책 소개·후기처럼 남는 글은 저장을 거부한다.
 * "아저씨 발", "시발점" 같은 정상 표현이 걸리지 않도록 단어를 좁게 잡았고, 나머지는 신고로 처리한다.
 */
public final class ContentFilter {

    private static final Pattern BLOCKED = Pattern.compile(
            "[씨씹][1!.\\-_*]*[발팔빨]|시[1!.\\-_*]*발(?![점역])|ㅅㅂ|ㅆㅂ|개[1!.\\-_*]*새[1!.\\-_*]*끼|병[1!.\\-_*]*신(?=[아이같새]|\\b|\\s|$)"
                    + "|ㅂㅅ|지랄|ㅈㄹ|좆|존나|창녀|걸레년|미친[년놈]|썅|니애미|느금마"
                    + "|\\b(?:fuck\\w*|motherfuck\\w*|shit|bullshit|bitch(?:es)?|cunts?|whores?|sluts?|nigg(?:er|a)s?|faggots?)\\b",
            Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE | Pattern.UNICODE_CHARACTER_CLASS);

    private ContentFilter() {
    }

    public static String mask(String text) {
        return text == null ? null : BLOCKED.matcher(text).replaceAll(m -> "*".repeat(m.group().length()));
    }

    public static void requireClean(String... texts) {
        for (String text : texts) {
            if (text != null && BLOCKED.matcher(text).find()) {
                throw new PagemateException(ErrorCode.OBJECTIONABLE_CONTENT);
            }
        }
    }
}
