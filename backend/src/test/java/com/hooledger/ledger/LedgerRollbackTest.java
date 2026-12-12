package com.hooledger.ledger;

import com.hooledger.tagging.TaggingService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest
class LedgerRollbackTest {
    @Autowired LedgerService ledger;
    @Autowired JdbcTemplate jdbc;

    // Let an absent tag pass pre-validation to force a real FK failure on the second write.
    @MockitoBean TaggingService tagging;

    @Test
    void failedTagInsertRollsBackTheAlreadyInsertedTransaction() {
        var owner = UUID.randomUUID();
        jdbc.update("INSERT INTO user_accounts (id, email, password_hash) VALUES (?, ?, ?)",
                owner, owner + "@example.com", "test");
        var command = new TransactionCommand("EXPENSE", BigDecimal.TEN, LocalDate.of(2024, 1, 1),
                "카페", "", null, List.of(UUID.randomUUID()));

        assertThatThrownBy(() -> ledger.create(owner, command))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("transaction_tags");

        // No test-level transaction. These assertions observe the committed database.
        assertThat(jdbc.queryForObject("SELECT count(*) FROM ledger_transactions WHERE owner_id = ?",
                Integer.class, owner)).isZero();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM transaction_tags WHERE owner_id = ?",
                Integer.class, owner)).isZero();
    }
}
