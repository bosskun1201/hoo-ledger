package com.hooledger.importexport;

import com.hooledger.importexport.internal.CsvWriter;
import com.hooledger.importexport.internal.ImportedRowRepository;
import com.hooledger.importexport.internal.TransactionSourcePort;
import com.hooledger.importexport.internal.TransactionSourcePort.Candidate;
import com.hooledger.ledger.LedgerService;
import com.hooledger.ledger.SearchCriteria;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Service
public class ImportExportService {
    private final TransactionSourcePort source;
    private final LedgerService ledger;
    private final ImportedRowRepository imports;
    private final TransactionTemplate rowTransaction;

    public ImportExportService(TransactionSourcePort source, LedgerService ledger,
                               ImportedRowRepository imports, PlatformTransactionManager manager) {
        this.source = source;
        this.ledger = ledger;
        this.imports = imports;
        this.rowTransaction = new TransactionTemplate(manager);
        this.rowTransaction.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    public record Upload(String content, Map<String, String> mapping) {}
    public enum Status { READY, IMPORTED, DUPLICATE, ERROR }
    public record Row(int number, String merchant, BigDecimal amount, Status status, String message) {}
    public record Result(List<String> headers, List<Row> rows) {}

    public Result preview(UUID owner, Upload upload) {
        return process(owner, upload, false);
    }

    public Result commit(UUID owner, Upload upload) {
        // Re-parse the supplied content. A browser cannot approve a row by changing its status.
        return process(owner, upload, true);
    }

    private Result process(UUID owner, Upload upload, boolean commit) {
        var batch = source.read(upload.content(), upload.mapping());
        if (commit && batch.rows().isEmpty()) {
            throw new IllegalArgumentException("열 연결과 가져올 거래가 있는지 확인하세요.");
        }
        var hashes = batch.rows().stream().map(Candidate::rowHash).toList();
        Set<String> previous = imports.processed(owner, hashes);
        var rows = batch.rows().stream().map(row -> {
            if (previous.contains(row.rowHash())) return duplicate(row);
            if (row.error() != null) return result(row, Status.ERROR, row.error());
            try {
                ledger.validate(row.command());
                if (!commit) return result(row, Status.READY, "가져올 수 있습니다.");
                return saveOne(owner, row);
            } catch (IllegalArgumentException e) {
                return result(row, Status.ERROR, e.getMessage());
            } catch (DataIntegrityViolationException e) {
                return result(row, Status.ERROR, "저장 조건을 충족하지 않아 이 행을 취소했습니다.");
            }
        }).toList();
        return new Result(batch.headers(), rows);
    }

    // FR-06 / NFR-04. If create fails, the key is rolled back and that row can be retried.
    private Row saveOne(UUID owner, Candidate row) {
        return rowTransaction.execute(status -> {
            if (!imports.claim(owner, row.rowHash())) return duplicate(row);
            ledger.create(owner, row.command());
            return result(row, Status.IMPORTED, "저장했습니다.");
        });
    }

    private static Row duplicate(Candidate row) {
        return result(row, Status.DUPLICATE, "이 파일에서 이미 가져온 행입니다.");
    }

    private static Row result(Candidate row, Status status, String message) {
        var command = row.command();
        return new Row(row.number(), command == null ? "" : command.merchant(),
                command == null ? null : command.amount(), status, message);
    }

    public String exportCsv(UUID owner, SearchCriteria criteria) {
        return CsvWriter.write(ledger.exportRows(owner, criteria));
    }
}
