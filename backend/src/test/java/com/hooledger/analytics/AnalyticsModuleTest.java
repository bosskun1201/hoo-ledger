package com.hooledger.analytics;

import com.hooledger.ledger.LedgerService;
import com.hooledger.ledger.SearchCriteria;
import com.hooledger.ledger.TransactionCommand;
import com.hooledger.recurring.BillingCycle;
import com.hooledger.recurring.RecurringService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.modulith.test.ApplicationModuleTest;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import static java.math.BigDecimal.valueOf;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.modulith.test.ApplicationModuleTest.BootstrapMode.ALL_DEPENDENCIES;

@ApplicationModuleTest(ALL_DEPENDENCIES)
@Transactional
class AnalyticsModuleTest {
    private static final SearchCriteria NO_FILTER = new SearchCriteria(null, null, null, null);

    @Autowired AnalyticsService analytics;
    @Autowired LedgerService ledger;
    @Autowired RecurringService recurring;
    @Autowired JdbcTemplate jdbc;
    @Autowired Clock clock;

    @Test
    void postedSalaryCountsOnceAndNextPaydayAddsIncomeAlongsideBillsWithoutPostingAgain() {
        UUID owner = newAccount();
        LocalDate today = LocalDate.now(clock);
        LocalDate payday = today.plusMonths(1);
        var salary = recurring.schedule(owner, new RecurringService.Command("Salary", valueOf(500_000),
                BillingCycle.MONTHLY, null, today, true, "INCOME", List.of()));
        ledger.create(owner, new TransactionCommand("INCOME", valueOf(500_000), today, "Salary", "",
                salary.id(), List.of()));
        schedule(owner, payday, 40_000);
        schedule(owner, payday, 10_000);

        var forecast = analytics.dashboard(owner, NO_FILTER, payday);
        assertThat(forecast.currentBalance()).isEqualByComparingTo("500000");
        assertThat(forecast.income()).isEqualByComparingTo("500000");
        assertThat(forecast.scheduledIncome()).isEqualByComparingTo("500000");
        assertThat(forecast.scheduledExpense()).isEqualByComparingTo("50000");
        assertThat(forecast.projectedBalance()).isEqualByComparingTo("950000");
        assertThat(ledger.search(owner, NO_FILTER, 0, 20).total()).isOne();
        recurring.pause(owner, salary.id());
        var paused = analytics.dashboard(owner, NO_FILTER, payday);
        assertThat(paused.scheduledIncome()).isZero();
        assertThat(paused.projectedBalance()).isEqualByComparingTo("450000");
    }

    @Test
    void expenseCannotBeBookedAgainstAnIncomeSchedule() {
        UUID owner = newAccount();
        LocalDate today = LocalDate.now(clock);
        var salary = recurring.schedule(owner, new RecurringService.Command("Salary", valueOf(500_000),
                BillingCycle.MONTHLY, null, today, true, "INCOME", List.of()));
        var expense = new TransactionCommand("EXPENSE", valueOf(1_000), today, "Snack", "", salary.id(), List.of());
        assertThatThrownBy(() -> ledger.create(owner, expense)).isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void hw3ForecastIsRepeatableOwnerScopedAndNeverBooksARealTransaction() {
        LocalDate today = LocalDate.now(clock);
        LocalDate tomorrow = today.plusDays(1);
        UUID owner = newAccount();
        UUID other = newAccount();
        ledger.create(owner, new TransactionCommand("INCOME", valueOf(100_000), today, "급여", "", null, List.of()));
        schedule(owner, tomorrow, 10_000);
        ledger.create(other, new TransactionCommand("EXPENSE", valueOf(500), today, "간식", "", null, List.of()));
        schedule(other, tomorrow, 2_000);

        var first = analytics.dashboard(owner, NO_FILTER, tomorrow);
        var repeated = analytics.dashboard(owner, NO_FILTER, tomorrow);

        assertThat(first.currentBalance()).isEqualByComparingTo("100000");
        assertThat(first.scheduledExpense()).isEqualByComparingTo("10000");
        assertThat(first.irregularExpense()).isZero();
        assertThat(first.projectedBalance()).isEqualByComparingTo("90000");
        assertThat(first.upcoming()).hasSize(1);
        assertThat(first.explanation()).contains("0원");
        assertThat(repeated).isEqualTo(first);
        assertThat(ledger.search(owner, NO_FILTER, 0, 20).total()).isOne();
        assertThat(analytics.dashboard(other, NO_FILTER, tomorrow).projectedBalance())
                .isEqualByComparingTo("-2500");
    }

    @Test
    void merchantFilterOnlyAffectsStatisticsAndScheduledPaymentsStayOutOfIrregularHistory() {
        LocalDate today = LocalDate.now(clock);
        LocalDate tomorrow = today.plusDays(1);
        LocalDate previousMonth = today.withDayOfMonth(1).minusDays(1);
        UUID owner = newAccount();
        LocalDate previousBill = previousMonth.withDayOfMonth(
                Math.min(tomorrow.getDayOfMonth(), previousMonth.lengthOfMonth()));
        UUID subscription = recurring.schedule(owner, new RecurringService.Command("월간 구독", valueOf(2_000),
                BillingCycle.MONTHLY, tomorrow.getDayOfMonth(), previousBill, true)).id();
        schedule(owner, tomorrow, 3_000);
        ledger.create(owner, new TransactionCommand("EXPENSE", valueOf(2_000), previousBill,
                "구독", "", subscription, List.of()));
        ledger.create(owner, new TransactionCommand("EXPENSE", valueOf(4_000), previousMonth,
                "점심", "", null, List.of()));
        ledger.create(owner, new TransactionCommand("EXPENSE", valueOf(1_000), today,
                "산책 후 간식", "", null, List.of()));
        var filter = new SearchCriteria(previousMonth, today, "간식", List.of());

        var dashboard = analytics.dashboard(owner, filter, tomorrow);

        assertThat(dashboard.expense()).isEqualByComparingTo("1000");
        assertThat(dashboard.daily()).hasSize(1);
        assertThat(dashboard.monthly()).hasSize(2);
        assertThat(dashboard.monthly().getFirst().expense()).isZero();
        assertThat(dashboard.currentBalance()).isEqualByComparingTo("-7000");
        assertThat(dashboard.scheduledExpense()).isEqualByComparingTo("5000");
        assertThat(dashboard.monthlyAverage()).isEqualByComparingTo("4000");
    }

    @Test
    void reportServiceTimeForFiveThousandTransactions() {
        UUID owner = newAccount();
        LocalDate today = LocalDate.now(clock);
        jdbc.update("""
                INSERT INTO ledger_transactions (id, owner_id, type, amount, occurred_on, merchant, note)
                SELECT gen_random_uuid(), ?, 'EXPENSE', 100, CAST(? AS date) - (n % 365), '시험 상호', ''
                FROM generate_series(1, 5000) AS sample(n)
                """, owner, today);
        schedule(owner, today.plusDays(1), 10_000);
        var range = new SearchCriteria(today.minusDays(364), today, "", List.of());

        long start = System.nanoTime();
        var dashboard = analytics.dashboard(owner, range, today.plusDays(30));
        long elapsed = (System.nanoTime() - start) / 1_000_000;

        // The UI target additionally covers network and chart rendering. This measures only SQL and Java.
        System.out.printf("NFR-05 AnalyticsService.dashboard: 5000 rows, 365 days, 30-day forecast, %d ms%n", elapsed);
        assertThat(dashboard.expense()).isEqualByComparingTo("500000");
        assertThat(dashboard.daily()).hasSize(365);
        assertThat(dashboard.forecast()).hasSize(31);
    }

    private UUID newAccount() {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO user_accounts(id, email, password_hash) VALUES (?, ?, ?)",
                id, id + "@example.test", "fixture");
        return id;
    }

    private void schedule(UUID owner, LocalDate date, long amount) {
        recurring.schedule(owner, new RecurringService.Command("구독 " + amount, valueOf(amount),
                BillingCycle.MONTHLY, date.getDayOfMonth(), date, true));
    }
}
