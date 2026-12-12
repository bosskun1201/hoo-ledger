package com.hooledger.ledger;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

/** FR-02. A real transaction always stores a positive, whole number of won. */
public record LedgerTransaction(
        UUID id, UUID ownerId, String type, BigDecimal amount, LocalDate occurredOn,
        String merchant, String note, UUID recurringPaymentId, List<UUID> tagIds) {

    private static final BigDecimal MAX_WON = new BigDecimal("999999999999999");

    public LedgerTransaction {
        tagIds = List.copyOf(tagIds);
    }

    static LedgerTransaction create(UUID owner, TransactionCommand command, LocalDate today) {
        return from(UUID.randomUUID(), owner, command, today);
    }

    LedgerTransaction revise(TransactionCommand changes, LocalDate today) {
        return from(id, ownerId, changes, today);
    }

    private static LedgerTransaction from(UUID id, UUID owner, TransactionCommand c, LocalDate today) {
        validate(c, today);
        return new LedgerTransaction(id, owner, c.type(), c.amount().setScale(0), c.occurredOn(),
                c.merchant().strip(), c.note() == null ? "" : c.note().strip(), c.recurringPaymentId(),
                c.tagIds() == null ? List.of() : c.tagIds());
    }

    static void validate(TransactionCommand c, LocalDate today) {
        if (!"INCOME".equals(c.type()) && !"EXPENSE".equals(c.type())) {
            throw new IllegalArgumentException("수입 또는 지출을 선택하세요.");
        }
        if (c.amount() == null || c.amount().signum() <= 0 || c.amount().compareTo(MAX_WON) > 0
                || c.amount().stripTrailingZeros().scale() > 0) {
            throw new IllegalArgumentException("금액은 1원 이상 15자리 이하의 정수로 입력하세요.");
        }
        if (c.occurredOn() == null || c.occurredOn().getYear() < 1 || c.occurredOn().isAfter(today)) {
            throw new IllegalArgumentException("거래일은 오늘까지의 날짜로 입력하세요.");
        }
        if (c.merchant() == null || c.merchant().isBlank() || c.merchant().strip().length() > 100) {
            throw new IllegalArgumentException("상호명은 1~100자로 입력하세요.");
        }
        if (c.note() != null && c.note().strip().length() > 500) {
            throw new IllegalArgumentException("메모는 500자 이내로 입력하세요.");
        }
        if (c.recurringPaymentId() != null && !"EXPENSE".equals(c.type())) {
            throw new IllegalArgumentException("정기결제는 지출에만 연결할 수 있습니다.");
        }
        if (c.tagIds() != null && (c.tagIds().stream().anyMatch(Objects::isNull)
                || new HashSet<>(c.tagIds()).size() != c.tagIds().size())) {
            throw new IllegalArgumentException("비어 있거나 중복된 태그는 연결할 수 없습니다.");
        }
    }
}
