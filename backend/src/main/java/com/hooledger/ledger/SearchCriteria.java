package com.hooledger.ledger;

import java.time.LocalDate;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

/** Both endpoints are inclusive. Empty filters match all records of the current owner. */
public record SearchCriteria(LocalDate from, LocalDate to, String merchant, List<UUID> tagIds) {
    public SearchCriteria {
        if (!validDate(from) || !validDate(to)) {
            throw new IllegalArgumentException("조회 날짜의 연도는 1~9999 사이로 입력하세요.");
        }
        if (from != null && to != null && from.isAfter(to)) {
            throw new IllegalArgumentException("시작일은 종료일보다 늦을 수 없습니다.");
        }
        if (tagIds != null && tagIds.stream().anyMatch(Objects::isNull)) {
            throw new IllegalArgumentException("검색할 태그를 확인하세요.");
        }
        merchant = merchant == null ? "" : merchant.strip();
        tagIds = tagIds == null ? List.of() : List.copyOf(tagIds);
    }

    private static boolean validDate(LocalDate date) {
        return date == null || (date.getYear() >= 1 && date.getYear() <= 9999);
    }
}
