package com.hooledger.recurring;

import com.hooledger.recurring.RecurringService.Command;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.NoSuchElementException;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

import static org.assertj.core.api.Assertions.*;

@SpringBootTest
@Transactional
class RecurringIntegrationTest {
    @Autowired RecurringService service;
    @Autowired JdbcTemplate jdbc;

    private UUID account() {
        UUID id = UUID.randomUUID();
        jdbc.update("insert into user_accounts(id, email, password_hash) values (?, ?, ?)",
                id, id + "@example.com", "test");
        return id;
    }

    @Test
    void scheduleIsOwnerScopedAndRepeatedQueriesKeepDistinctPaymentsOnTheSameDay() {
        UUID owner = account();
        UUID other = account();
        LocalDate start = LocalDate.of(2024, 2, 29);
        LocalDate end = LocalDate.of(2024, 3, 31);
        var command = new Command("월간 구독", BigDecimal.TEN, BillingCycle.MONTHLY, 31, start, true);
        var first = service.schedule(owner, command);
        var second = service.schedule(owner, command);
        var dates = service.upcoming(owner, start, end);
        assertThat(dates).hasSize(4).doesNotHaveDuplicates();
        assertThat(service.upcoming(owner, start, end)).isEqualTo(dates);
        assertThat(service.upcoming(other, start, end)).isEmpty();
        assertThat(service.list(other)).isEmpty();

        assertThatThrownBy(() -> service.pause(other, first.id())).isInstanceOf(NoSuchElementException.class);
        assertThatThrownBy(() -> service.update(other, second.id(), command)).isInstanceOf(NoSuchElementException.class);
        service.pause(owner, first.id());
        service.update(owner, second.id(), new Command("음악", BigDecimal.ONE, BillingCycle.MONTHLY, null, start, null));
        assertThat(service.upcoming(owner, start, end)).containsExactly(
                new Occurrence(second.id(), "음악", start, BigDecimal.ONE),
                new Occurrence(second.id(), "음악", end, BigDecimal.ONE));
    }
}
