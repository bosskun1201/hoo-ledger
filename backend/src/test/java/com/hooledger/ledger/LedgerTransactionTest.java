package com.hooledger.ledger;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;

class LedgerTransactionTest {
    private final UUID owner = UUID.randomUUID();
    private final LocalDate today = LocalDate.of(2024, 2, 29);

    private TransactionCommand expense(String amount, LocalDate date, List<UUID> tags) {
        return new TransactionCommand("EXPENSE", new BigDecimal(amount), date, " 카페 ", null, null, tags);
    }

    @ParameterizedTest
    @ValueSource(strings = {"0", "-100", "0.5", "1234.56", "1000000000000000"})
    void rejectsInvalidWonAmounts(String amount) {
        assertThatIllegalArgumentException()
                .isThrownBy(() -> LedgerTransaction.create(owner, expense(amount, today, null), today));
    }

    @Test
    void refusesFutureDatesAndDuplicateTagsEvenOnRevision() {
        LedgerTransaction original = LedgerTransaction.create(owner, expense("3500.00", today, null), today);
        assertThat(original.merchant()).isEqualTo("카페");
        assertThat(original.amount()).isEqualTo(new BigDecimal("3500"));
        var tag = UUID.randomUUID();
        assertThatIllegalArgumentException()
                .isThrownBy(() -> original.revise(expense("4000", today.plusDays(1), null), today));
        assertThatIllegalArgumentException()
                .isThrownBy(() -> original.revise(expense("4000", today, List.of(tag, tag)), today));
        LedgerTransaction revised = original.revise(expense("4000", today, List.of(tag)), today);
        assertThat(revised.ownerId()).isEqualTo(owner);
        assertThat(revised.id()).isEqualTo(original.id());
        assertThat(revised.tagIds()).containsExactly(tag);
    }
}
