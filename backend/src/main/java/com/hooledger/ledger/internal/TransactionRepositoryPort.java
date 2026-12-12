package com.hooledger.ledger.internal;

import com.hooledger.ledger.DailyTotal;
import com.hooledger.ledger.LedgerTransaction;
import com.hooledger.ledger.SearchCriteria;
import com.hooledger.ledger.TagTotal;
import com.hooledger.ledger.TransactionPage;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/** Outbound port. Every operation requires the owner directly or through the aggregate. */
public interface TransactionRepositoryPort {
    void insert(LedgerTransaction entry);
    Optional<LedgerTransaction> find(UUID owner, UUID id);
    boolean update(LedgerTransaction entry);
    boolean delete(UUID owner, UUID id);
    TransactionPage search(UUID owner, SearchCriteria criteria, int page, int size);
    List<LedgerTransaction> exportRows(UUID owner, SearchCriteria criteria);
    List<DailyTotal> totals(UUID owner, SearchCriteria criteria);
    List<TagTotal> tagTotals(UUID owner, SearchCriteria criteria);
    BigDecimal balance(UUID owner);
    Map<YearMonth, BigDecimal> irregularExpenses(UUID owner, LocalDate from, LocalDate to);
}
