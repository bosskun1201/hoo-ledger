package com.hooledger.recurring;

import com.hooledger.recurring.internal.RecurringPayment;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

import static com.hooledger.recurring.BillingCycle.*;
import static org.assertj.core.api.Assertions.*;

class RecurringPaymentTest {
    private RecurringPayment payment(LocalDate start, int day, BillingCycle cycle, BigDecimal amount) {
        return new RecurringPayment(UUID.randomUUID(), UUID.randomUUID(), "구독", amount, cycle, day, start, true,
                "EXPENSE", List.of());
    }

    @Test
    void anAnnualBonusRetainsItsDirectionAndRejectsDuplicateTags() {
        LocalDate start = LocalDate.of(2024, 2, 29);
        UUID tag = UUID.randomUUID();
        var bonus = new RecurringPayment(UUID.randomUUID(), UUID.randomUUID(), "Bonus", BigDecimal.TEN,
                YEARLY, 29, start, true, "INCOME", List.of(tag));
        assertThat(bonus.nextDate(start.plusDays(1))).isEqualTo(LocalDate.of(2025, 2, 28));
        assertThat(bonus.pause().tagIds()).containsExactly(tag);
        assertThat(bonus.pause().type()).isEqualTo("INCOME");
        assertThatIllegalArgumentException().isThrownBy(() -> bonus.revise("Bonus", BigDecimal.TEN,
                YEARLY, 29, start, true, "EXPENSE", List.of()));
        assertThatIllegalArgumentException().isThrownBy(() -> bonus.revise("Bonus", BigDecimal.TEN,
                YEARLY, 29, start, true, "INCOME", List.of(tag, tag)));
    }

    @Test
    void monthEndFallsBackWithoutLosingTheOriginalDay() {
        LocalDate january = LocalDate.of(2025, 1, 31);
        LocalDate february = LocalDate.of(2025, 2, 28);
        LocalDate march = LocalDate.of(2025, 3, 31);
        var payment = payment(january, 31, MONTHLY, BigDecimal.TEN);

        assertThat(payment.datesUntil(january.minusMonths(1), march)).containsExactly(january, february, march);
        assertThat(payment.nextDate(february)).isEqualTo(february);
        assertThat(payment.nextDate(february.plusDays(1))).isEqualTo(march);
        assertThat(payment.datesUntil(march, february)).isEmpty();
        assertThat(payment.pause().datesUntil(january, march)).isEmpty();
        assertThat(payment.pause().nextDate(january)).isNull();
    }

    @Test
    void leapDayReturnsEvenWhenQueryStartsYearsAfterTheFirstPayment() {
        var payment = payment(LocalDate.of(2016, 2, 29), 29, YEARLY, BigDecimal.TEN);
        assertThat(payment.datesUntil(LocalDate.of(2026, 3, 1), LocalDate.of(2028, 12, 31)))
                .containsExactly(LocalDate.of(2027, 2, 28), LocalDate.of(2028, 2, 29));
    }

    @Test
    void amountMustBeWholePositiveWonAndAnchorMustBeACalendarDay() {
        LocalDate start = LocalDate.of(2024, 2, 1);
        for (BigDecimal amount : new BigDecimal[]{null, BigDecimal.ZERO, new BigDecimal("0.5"),
                BigDecimal.ONE.negate(), new BigDecimal("1000000000000000")}) {
            assertThatIllegalArgumentException().isThrownBy(() -> payment(start, 1, MONTHLY, amount));
        }
        assertThatIllegalArgumentException().isThrownBy(() -> payment(start, 32, MONTHLY, BigDecimal.ONE));
        assertThatIllegalArgumentException().isThrownBy(() -> payment(start, 0, MONTHLY, BigDecimal.ONE));
    }
}
