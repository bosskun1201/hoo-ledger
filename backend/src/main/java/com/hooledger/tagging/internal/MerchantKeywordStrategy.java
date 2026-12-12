package com.hooledger.tagging.internal;

import com.hooledger.tagging.Suggestion;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import org.springframework.stereotype.Component;

@Component
class MerchantKeywordStrategy implements TagSuggestionStrategy {
    private record Rule(String tag, List<String> keywords) {}

    private static final List<Rule> RULES = List.of(
            new Rule("카페", List.of("스타벅스", "메가커피", "커피", "카페", "starbucks", "coffee")),
            new Rule("교통", List.of("버스", "택시", "지하철", "티머니", "코레일")),
            new Rule("식비", List.of("배달의민족", "배민", "맥도날드", "식당", "김밥", "요기요")),
            new Rule("구독", List.of("넷플릭스", "유튜브", "스포티파이", "netflix", "youtube", "spotify")),
            new Rule("쇼핑", List.of("쿠팡", "무신사", "다이소", "올리브영")),
            new Rule("편의점", List.of("편의점", "cu", "gs25", "세븐일레븐")));

    @Override
    public List<Suggestion> suggest(String merchant, List<Tag> candidates) {
        String text = merchant.strip().toLowerCase(Locale.ROOT);
        return candidates.stream().flatMap(tag -> match(text, tag).stream()).toList();
    }

    private Optional<Suggestion> match(String text, Tag tag) {
        return RULES.stream()
                .filter(rule -> rule.tag().equals(tag.name()))
                .flatMap(rule -> rule.keywords().stream())
                .filter(text::contains)
                .findFirst()
                .map(word -> new Suggestion(tag.id(), "상호명에 ‘" + word + "’ 포함"));
    }
}
