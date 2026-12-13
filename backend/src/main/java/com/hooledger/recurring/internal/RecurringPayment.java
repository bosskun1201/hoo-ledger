package com.hooledger.recurring.internal;

import com.hooledger.recurring.BillingCycle;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

/** FR-04. Each date is computed from the original billing day, including after short months. */
public record RecurringPayment(
        UUID id, UUID ownerId, String name, BigDecimal amount, BillingCycle cycle,
        int anchorDay, LocalDate startDate, boolean active, String type, List<UUID> tagIds) {

    private static final BigDecimal MAX_WON = new BigDecimal("999999999999999");

    public RecurringPayment {
        if (!"EXPENSE".equals(type) && !"INCOME".equals(type)) {
            throw new IllegalArgumentException("수입 또는 지출을 선택하세요.");
        }
        if (tagIds.stream().anyMatch(Objects::isNull) || new HashSet<>(tagIds).size() != tagIds.size()) {
            throw new IllegalArgumentException("비어 있거나 중복된 태그는 연결할 수 없습니다.");
        }
        tagIds = List.copyOf(tagIds);
        if (name == null || name.isBlank() || name.strip().length() > 100) {
            throw new IllegalArgumentException("정기결제 이름은 1~100자로 입력하세요.");
        }
        name = name.strip();
        if (amount == null || amount.signum() <= 0 || amount.compareTo(MAX_WON) > 0
                || amount.stripTrailingZeros().scale() > 0) {
            throw new IllegalArgumentException("금액은 1원 이상 15자리 이하의 정수로 입력하세요.");
        }
        amount = amount.setScale(0);
        if (cycle == null) {
            throw new IllegalArgumentException("월간 또는 연간 주기를 선택하세요.");
        }
        if (anchorDay < 1 || anchorDay > 31) {
            throw new IllegalArgumentException("결제 기준일은 1~31일로 입력하세요.");
        }
        if (startDate == null || startDate.getYear() < 1 || startDate.getYear() > 9999) {
            throw new IllegalArgumentException("정기결제 시작일을 확인하세요.");
        }
    }

    public RecurringPayment revise(String newName, BigDecimal newAmount, BillingCycle newCycle,
                                   Integer newAnchor, LocalDate newStart, Boolean newActive,
                                   String newType, List<UUID> newTags) {
        if (newType != null && !type.equals(newType)) {
            throw new IllegalArgumentException("정기 거래의 수입·지출 구분은 변경할 수 없습니다.");
        }
        return new RecurringPayment(id, ownerId, newName, newAmount, newCycle,
                newAnchor == null ? anchorDay : newAnchor, newStart, newActive == null ? active : newActive,
                type, newTags == null ? tagIds : newTags);
    }

    public RecurringPayment pause() {
        return new RecurringPayment(id, ownerId, name, amount, cycle, anchorDay, startDate, false, type, tagIds);
    }

    private LocalDate dueIn(YearMonth month) {
        return month.atDay(Math.min(anchorDay, month.lengthOfMonth()));
    }

    public LocalDate nextDate(LocalDate from) {
        if (!active) {
            return null;
        }
        LocalDate first = from.isBefore(startDate) ? startDate : from;
        YearMonth month = cycle == BillingCycle.MONTHLY
                ? YearMonth.from(first)
                : YearMonth.of(first.getYear(), startDate.getMonth());
        LocalDate due = dueIn(month);
        return due.isBefore(first) ? dueIn(month.plusMonths(cycle.months())) : due;
    }

    public List<LocalDate> datesUntil(LocalDate from, LocalDate to) {
        var dates = new ArrayList<LocalDate>();
        LocalDate due = nextDate(from);
        while (due != null && !due.isAfter(to)) {
            dates.add(due);
            // Jan 31 → Feb 28 → Mar 31. Advancing the clamped date would drift to Mar 28.
            due = dueIn(YearMonth.from(due).plusMonths(cycle.months()));
        }
        return List.copyOf(dates);
    }
}
