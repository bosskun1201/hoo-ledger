package com.hooledger.analytics;

import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.time.YearMonth;
import java.util.Map;

import static java.math.BigDecimal.ZERO;
import static java.math.BigDecimal.valueOf;
import static org.assertj.core.api.Assertions.assertThat;

class BalanceProjectionTest {
    @Test
    void includesTomorrowThroughTheEndAndTreatsMissingHistoryAsZero() {
        LocalDate today = LocalDate.of(2026, 12, 31);
        var result = BalanceProjection.calculate(today, today.plusDays(2), valueOf(100_000), Map.of(), Map.of(),
                Map.of(today, valueOf(20_000), today.plusDays(1), valueOf(6_000),
                        today.plusDays(2), valueOf(4_000), today.plusDays(3), valueOf(100)));

        assertThat(result.historyMonths()).isZero();
        assertThat(result.irregularExpense()).isZero();
        assertThat(result.scheduledExpense()).isEqualByComparingTo("10000");
        assertThat(result.forecast()).containsExactly(
                new BalanceProjection.Point(today, valueOf(100_000)),
                new BalanceProjection.Point(today.plusDays(1), valueOf(94_000)),
                new BalanceProjection.Point(today.plusDays(2), valueOf(90_000)));
    }

    @Test
    void scheduledIncomeAddsToBalanceOnlyOnItsDueDateAndDoesNotMaskExpenses() {
        LocalDate today = LocalDate.of(2026, 12, 31);
        LocalDate payday = today.plusDays(2);
        var projection = BalanceProjection.calculate(today, payday, valueOf(1_000), Map.of(),
                Map.of(today, valueOf(1_000), payday, valueOf(10_000), payday.plusDays(1), valueOf(100)),
                Map.of(payday, valueOf(2_000)));
        assertThat(projection.scheduledIncome()).isEqualByComparingTo("10000");
        assertThat(projection.scheduledExpense()).isEqualByComparingTo("2000");
        assertThat(projection.forecast().get(1).balance()).isEqualByComparingTo("1000");
        assertThat(projection.projectedBalance()).isEqualByComparingTo("9000");
    }

    @Test
    void countsEmptyMonthsWithinTheWindowAndProratesEachCalendarMonth() {
        LocalDate today = LocalDate.of(2024, 1, 30);
        var history = Map.of(YearMonth.of(2023, 9), valueOf(100_000),
                YearMonth.of(2023, 10), valueOf(28_000),
                YearMonth.of(2023, 12), valueOf(25_940),
                YearMonth.of(2024, 1), valueOf(200_000));
        var result = BalanceProjection.calculate(today, LocalDate.of(2024, 3, 2), valueOf(30_000),
                history, Map.of(), Map.of(LocalDate.of(2024, 2, 29), valueOf(900)));

        // (28,000 + 0 + 25,940) / 3 = 17,980. Jan 31 + all of leap February + Mar 1–2.
        assertThat(result.historyMonths()).isEqualTo(3);
        assertThat(result.monthlyAverage()).isEqualByComparingTo("17980");
        assertThat(result.irregularExpense()).isEqualByComparingTo("19720");
        assertThat(result.forecast().get(30)).isEqualTo(
                new BalanceProjection.Point(LocalDate.of(2024, 2, 29), valueOf(10_540)));
        assertThat(result.projectedBalance()).isEqualByComparingTo("9380");
    }

    @Test
    void roundsTheCumulativeEstimateOnlyOnceEvenWhenTheDisplayedAverageIsZero() {
        LocalDate today = LocalDate.of(2025, 4, 30);
        var result = BalanceProjection.calculate(today, LocalDate.of(2025, 7, 31), ZERO,
                Map.of(YearMonth.of(2025, 1), valueOf(1)), Map.of(), Map.of());
        assertThat(result.monthlyAverage()).isZero();
        assertThat(result.forecast().get(45).balance()).isZero();
        assertThat(result.forecast().get(46).balance()).isEqualByComparingTo("-1");
        assertThat(result.projectedBalance()).isEqualByComparingTo("-1");
    }

    @Test
    void usesOneMonthForANewAccountAndDoesNotAssumeThirtyDaysPerMonth() {
        LocalDate today = LocalDate.of(2025, 1, 31);
        LocalDate end = LocalDate.of(2025, 2, 28);
        var result = BalanceProjection.calculate(today, end, ZERO, Map.of(YearMonth.of(2024, 12), valueOf(1_000)),
                Map.of(), Map.of(end, valueOf(5_000)));
        assertThat(result.historyMonths()).isOne();
        assertThat(result.irregularExpense()).isEqualByComparingTo("1000");
        assertThat(result.projectedBalance()).isEqualByComparingTo("-6000");
    }
}
