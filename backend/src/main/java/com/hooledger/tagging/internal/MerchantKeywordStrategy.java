package com.hooledger.tagging.internal;

import com.hooledger.tagging.Suggestion;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import org.springframework.stereotype.Component;

@Component
class MerchantKeywordStrategy implements TagSuggestionStrategy {
    private record Rule(String korean, String english, List<String> keywords) {
        boolean matches(String name) {
            return korean.equals(name) || english.equalsIgnoreCase(name);
        }
    }

    private static final List<Rule> RULES = List.of(
            new Rule("카페", "Coffee", List.of("스타벅스", "메가커피", "커피", "카페", "starbucks", "coffee", "cafe")),
            new Rule("교통", "Transport", List.of("버스", "택시", "지하철", "티머니", "코레일", "bus", "taxi", "subway", "metro")),
            new Rule("식비", "Food", List.of("배달의민족", "배민", "맥도날드", "식당", "김밥", "요기요",
                    "restaurant", "meal", "lunch", "dinner")),
            new Rule("구독", "Subscriptions", List.of("넷플릭스", "유튜브", "스포티파이", "netflix", "youtube",
                    "spotify", "streaming", "cloud")),
            new Rule("쇼핑", "Shopping", List.of("쿠팡", "무신사", "다이소", "올리브영")),
            new Rule("편의점", "Convenience", List.of("편의점", "cu", "gs25", "세븐일레븐")),
            new Rule("생활", "Household", List.of("마트", "생활비", "groceries", "supermarket", "household")),
            new Rule("공부", "Study", List.of("교보문고", "강의", "bookstore", "course")),
            new Rule("급여", "Salary", List.of("급여", "월급", "봉급", "salary", "payroll", "paycheck")),
            new Rule("판매", "Sales", List.of("판매", "중고", "sale", "resale")),
            new Rule("프리랜스", "Freelance", List.of("프리랜스", "프리랜서", "외주", "freelance", "contract work")));

    @Override
    public List<Suggestion> suggest(String merchant, List<Tag> candidates) {
        String text = merchant.strip().toLowerCase(Locale.ROOT);
        return candidates.stream().flatMap(tag -> match(text, tag).stream()).toList();
    }

    private Optional<Suggestion> match(String text, Tag tag) {
        return RULES.stream()
                .filter(rule -> rule.matches(tag.name()))
                .flatMap(rule -> rule.keywords().stream())
                .filter(text::contains)
                .findFirst()
                .map(word -> new Suggestion(tag.id(), "상호명에 ‘" + word + "’ 포함"));
    }
}
