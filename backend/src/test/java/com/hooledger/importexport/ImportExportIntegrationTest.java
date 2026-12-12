package com.hooledger.importexport;

import com.hooledger.importexport.ImportExportService.Row;
import com.hooledger.importexport.ImportExportService.Upload;
import com.hooledger.importexport.internal.ImportedRowRepository;
import com.hooledger.importexport.internal.TransactionSourcePort;
import com.hooledger.importexport.internal.TransactionSourcePort.Batch;
import com.hooledger.importexport.internal.TransactionSourcePort.Candidate;
import com.hooledger.ledger.LedgerService;
import com.hooledger.ledger.SearchCriteria;
import com.hooledger.ledger.TransactionCommand;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static com.hooledger.importexport.ImportExportService.Status.*;
import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
class ImportExportIntegrationTest {
    private static final SearchCriteria ALL = new SearchCriteria(null, null, null, null);
    @Autowired ImportExportService transfers;
    @Autowired LedgerService ledger;
    @Autowired JdbcTemplate jdbc;
    @Autowired ImportedRowRepository imports;
    @Autowired PlatformTransactionManager manager;

    @Test
    void previewIsReadOnlyAndReplayIsScopedByOwner() {
        UUID owner = account();
        UUID other = account();
        var upload = new Upload("""
                type,amount,occurredOn,merchant,note
                지출,4500,2024-02-29,서울 카페,라테
                EXPENSE,-10,2024-02-28,간식,
                INCOME,10000,2024-02-28,장학금,
                """, null);
        assertThat(transfers.preview(owner, upload).rows()).extracting(Row::status)
                .containsExactly(READY, ERROR, READY);
        assertThat(ledger.exportRows(owner, ALL)).isEmpty();
        assertThat(countClaims(owner)).isZero();

        assertThat(transfers.commit(owner, upload).rows()).extracting(Row::status)
                .containsExactly(IMPORTED, ERROR, IMPORTED);
        assertThat(transfers.preview(owner, upload).rows()).extracting(Row::status)
                .containsExactly(DUPLICATE, ERROR, DUPLICATE);
        assertThat(transfers.commit(owner, upload).rows()).extracting(Row::status)
                .containsExactly(DUPLICATE, ERROR, DUPLICATE);
        assertThat(countClaims(owner)).isEqualTo(2);
        assertThat(ledger.exportRows(owner, ALL)).hasSize(2);
        assertThat(ledger.balance(owner)).isEqualByComparingTo("5500");
        assertThat(transfers.commit(other, upload).rows()).extracting(Row::status)
                .containsExactly(IMPORTED, ERROR, IMPORTED);
    }

    @Test
    void exportIsOwnerScopedAndEscapesSpreadsheetFormulas() {
        UUID owner = account();
        UUID other = account();
        ledger.create(owner, new TransactionCommand("EXPENSE", BigDecimal.ONE, LocalDate.of(2024, 1, 1),
                "=1+2", "@name", null, null));
        ledger.create(other, expense(null));
        assertThat(transfers.exportCsv(owner, ALL)).startsWith("\uFEFFtype,amount,occurredOn,merchant,note")
                .contains("'=1+2", "'@name").doesNotContain("교통비", other.toString(), owner.toString());
    }

    @Test
    void swappingSourceExposesRowRollbackWithoutModifyingLedger() {
        UUID owner = account();
        // A simulated input adapter supplies a missing recurring reference on the first row.
        TransactionSourcePort alternate = (content, mapping) -> {
            UUID recurring = mapping.containsKey("recurring") ? UUID.fromString(mapping.get("recurring")) : null;
            return new Batch(List.of(), List.of(
                    new Candidate(1, "a".repeat(64), expense(recurring), null),
                    new Candidate(2, "b".repeat(64), expense(null), null)));
        };
        var service = new ImportExportService(alternate, ledger, imports, manager);

        var badMapping = Map.of("recurring", UUID.randomUUID().toString());
        assertThat(service.commit(owner, new Upload("fixture", badMapping)).rows()).extracting(Row::status)
                .containsExactly(ERROR, IMPORTED);
        assertThat(countClaims(owner)).isEqualTo(1);
        assertThat(ledger.exportRows(owner, ALL)).hasSize(1);

        // Correct the mapping. Only the rolled-back record can now be imported.
        assertThat(service.commit(owner, new Upload("fixture", Map.of())).rows()).extracting(Row::status)
                .containsExactly(IMPORTED, DUPLICATE);
        assertThat(countClaims(owner)).isEqualTo(2);
        assertThat(ledger.exportRows(owner, ALL)).hasSize(2);
    }

    private TransactionCommand expense(UUID recurring) {
        return new TransactionCommand("EXPENSE", BigDecimal.TEN, LocalDate.of(2024, 1, 1),
                "교통비", "", recurring, List.of());
    }

    private long countClaims(UUID owner) {
        return jdbc.queryForObject("SELECT count(*) FROM imported_rows WHERE owner_id = ?", Long.class, owner);
    }

    private UUID account() {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO user_accounts (id, email, password_hash) VALUES (?, ?, ?)",
                id, id + "@example.com", "fixture");
        return id;
    }
}
