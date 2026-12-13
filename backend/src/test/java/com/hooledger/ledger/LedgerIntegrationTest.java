package com.hooledger.ledger;

import com.hooledger.tagging.TaggingService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;
import java.util.NoSuchElementException;
import java.util.UUID;

import static org.assertj.core.api.Assertions.*;

@SpringBootTest
@Transactional
class LedgerIntegrationTest {
    @Autowired LedgerService ledger;
    @Autowired TaggingService tagging;
    @Autowired JdbcTemplate jdbc;

    private UUID account() {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO user_accounts (id, email, password_hash) VALUES (?, ?, ?)",
                id, id + "@example.com", "test");
        return id;
    }

    @Test
    void parentFilterCountsTaggedPurchaseOnceButCreditsBothDirectTags() {
        UUID owner = account();
        UUID parent = tagging.createTag(owner, new TaggingService.Command("식비", null, null)).id();
        UUID child = tagging.createTag(owner, new TaggingService.Command("카페", null, parent)).id();
        LocalDate day = LocalDate.of(2024, 2, 29);
        BigDecimal won = new BigDecimal("3500");
        var entry = ledger.create(owner, new TransactionCommand(
                "EXPENSE", won, day, "Cafe 100%", "", null, List.of(parent, child)));

        var criteria = new SearchCriteria(day, day, "CAFE 100%", List.of(parent));
        assertThat(ledger.search(owner, criteria, 0, 1).total()).isEqualTo(1);
        assertThat(ledger.search(owner, criteria, 1, 1).items()).isEmpty();
        assertThat(ledger.totals(owner, criteria)).containsExactly(new DailyTotal(day, BigDecimal.ZERO, won));
        assertThat(ledger.tagTotals(owner, criteria)).containsExactlyInAnyOrder(
                new TagTotal(parent, won), new TagTotal(child, won));

        ledger.update(owner, entry.id(), new TransactionCommand(
                "EXPENSE", won, day, "Cafe 100%", "", null, List.of(child)));
        assertThat(ledger.exportRows(owner, criteria)).singleElement()
                .satisfies(row -> assertThat(row.tagIds()).containsExactly(child));
        ledger.delete(owner, entry.id());
        assertThat(ledger.tagTotals(owner, criteria)).isEmpty();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM transaction_tags WHERE transaction_id = ?",
                Integer.class, entry.id())).isZero();
    }

    @Test
    void incomeAndExpenseTagsStaySeparateWhenEditingOrAggregating() {
        UUID owner = account();
        UUID food = tagging.createTag(owner, new TaggingService.Command("Food", null, null)).id();
        UUID salary = tagging.createTag(owner, new TaggingService.Command("Salary", null, null, "INCOME")).id();
        var day = LocalDate.of(2024, 2, 1);
        var income = new TransactionCommand("INCOME", BigDecimal.TEN, day, "Payroll", "", null, List.of(salary));
        var expense = new TransactionCommand("EXPENSE", BigDecimal.ONE, day, "Lunch", "", null, List.of(food));
        var all = new SearchCriteria(day, day, null, null);
        var entry = ledger.create(owner, expense);
        ledger.create(owner, income);
        assertThat(ledger.tagTotals(owner, all)).containsExactlyInAnyOrder(
                new TagTotal(food, BigDecimal.ONE), new TagTotal(salary, BigDecimal.TEN));
        ledger.update(owner, entry.id(), income);
        jdbc.execute("SET CONSTRAINTS ALL IMMEDIATE");
        assertThat(ledger.get(owner, entry.id()).tagIds()).containsExactly(salary);
        assertThat(ledger.tagTotals(owner, all)).containsExactly(new TagTotal(salary, BigDecimal.valueOf(20)));

        assertThatIllegalArgumentException().isThrownBy(() -> ledger.create(owner,
                new TransactionCommand("INCOME", BigDecimal.TEN, day, "Payroll", "", null, List.of(food))));
        assertThatIllegalArgumentException().isThrownBy(() -> ledger.update(owner, entry.id(),
                new TransactionCommand("EXPENSE", BigDecimal.ONE, day, "Lunch", "", null, List.of(salary))));
    }

    @Test
    void historyPreservesIncomeOnlyMonthsButSkipsEmptyMonths() {
        UUID owner = account();
        var day = LocalDate.of(2024, 1, 1);
        ledger.create(owner, new TransactionCommand("INCOME", BigDecimal.TEN, day, "급여", "", null, null));
        ledger.create(owner, new TransactionCommand("EXPENSE", BigDecimal.ONE, day.plusMonths(2), "차", "", null, null));
        assertThat(ledger.irregularExpenses(owner, day, day.plusMonths(3)))
                .hasSize(2)
                .containsEntry(YearMonth.of(2024, 1), BigDecimal.ZERO)
                .containsEntry(YearMonth.of(2024, 3), BigDecimal.ONE);
        assertThat(ledger.balance(owner)).isEqualByComparingTo("9");
    }

    @Test
    void aKnownIdDoesNotGrantAccessToAnotherAccount() {
        UUID owner = account();
        UUID other = account();
        var day = LocalDate.of(2024, 1, 1);
        var command = new TransactionCommand("EXPENSE", BigDecimal.ONE, day, "점심", "", null, null);
        UUID id = ledger.create(owner, command).id();
        assertThat(ledger.exportRows(other, new SearchCriteria(null, null, null, null))).isEmpty();
        assertThatThrownBy(() -> ledger.get(other, id)).isInstanceOf(NoSuchElementException.class);
        assertThatThrownBy(() -> ledger.update(other, id, command)).isInstanceOf(NoSuchElementException.class);
        assertThatThrownBy(() -> ledger.delete(other, id)).isInstanceOf(NoSuchElementException.class);
        assertThat(ledger.get(owner, id).ownerId()).isEqualTo(owner);
    }
}
