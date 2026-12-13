package com.hooledger.ledger;

import com.hooledger.ledger.internal.TransactionRepositoryPort;
import com.hooledger.tagging.TaggingService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.UUID;

/** The sole use-case API shared with Analytics and ImportExport. */
@Service
@Transactional(readOnly = true)
public class LedgerService {
    private final TransactionRepositoryPort transactions;
    private final TaggingService tagging;
    private final Clock clock;

    public LedgerService(TransactionRepositoryPort transactions, TaggingService tagging, Clock clock) {
        this.transactions = transactions;
        this.tagging = tagging;
        this.clock = clock;
    }

    // CSV preview can validate many rows without opening a database transaction per row.
    @Transactional(propagation = Propagation.SUPPORTS, readOnly = true)
    public void validate(TransactionCommand command) {
        LedgerTransaction.validate(command, LocalDate.now(clock));
    }

    // NFR-03. The transaction and its tag links commit or roll back together.
    @Transactional
    public LedgerTransaction create(UUID owner, TransactionCommand command) {
        var entry = LedgerTransaction.create(owner, command, LocalDate.now(clock));
        tagging.verifyTags(owner, entry.tagIds(), entry.type());
        transactions.insert(entry);
        return entry;
    }

    public LedgerTransaction get(UUID owner, UUID id) {
        return transactions.find(owner, id).orElseThrow(LedgerService::notFound);
    }

    @Transactional
    public LedgerTransaction update(UUID owner, UUID id, TransactionCommand command) {
        var entry = get(owner, id).revise(command, LocalDate.now(clock));
        tagging.verifyTags(owner, entry.tagIds(), entry.type());
        if (!transactions.update(entry)) throw notFound();
        return entry;
    }

    @Transactional
    public void delete(UUID owner, UUID id) {
        if (!transactions.delete(owner, id)) throw notFound();
    }

    private static NoSuchElementException notFound() {
        return new NoSuchElementException("거래를 찾을 수 없습니다.");
    }

    // Use a single snapshot for tag expansion, count and page contents.
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public TransactionPage search(UUID owner, SearchCriteria criteria, int page, int size) {
        if (page < 0 || size < 1 || size > 100) {
            throw new IllegalArgumentException("페이지는 0 이상, 페이지 크기는 1~100으로 지정하세요.");
        }
        return transactions.search(owner, expanded(owner, criteria), page, size);
    }

    public List<LedgerTransaction> exportRows(UUID owner, SearchCriteria criteria) {
        return transactions.exportRows(owner, expanded(owner, criteria));
    }

    public List<DailyTotal> totals(UUID owner, SearchCriteria criteria) {
        return transactions.totals(owner, expanded(owner, criteria));
    }

    public List<TagTotal> tagTotals(UUID owner, SearchCriteria criteria) {
        return transactions.tagTotals(owner, expanded(owner, criteria));
    }

    // FR-03. Share exactly the same descendant rule across search, export and charts.
    private SearchCriteria expanded(UUID owner, SearchCriteria criteria) {
        if (criteria.tagIds().isEmpty()) return criteria;
        var ids = tagging.expand(owner, criteria.tagIds());
        return new SearchCriteria(criteria.from(), criteria.to(), criteria.merchant(), List.copyOf(ids));
    }

    public BigDecimal balance(UUID owner) {
        return transactions.balance(owner);
    }

    public Map<YearMonth, BigDecimal> irregularExpenses(UUID owner, LocalDate from, LocalDate to) {
        return transactions.irregularExpenses(owner, from, to);
    }
}
