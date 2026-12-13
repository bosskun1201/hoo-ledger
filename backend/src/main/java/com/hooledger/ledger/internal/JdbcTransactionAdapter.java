package com.hooledger.ledger.internal;

import com.hooledger.ledger.DailyTotal;
import com.hooledger.ledger.LedgerTransaction;
import com.hooledger.ledger.SearchCriteria;
import com.hooledger.ledger.TagTotal;
import com.hooledger.ledger.TransactionPage;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.namedparam.BeanPropertySqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.jdbc.core.namedparam.SqlParameterSource;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@Repository
class JdbcTransactionAdapter implements TransactionRepositoryPort {
    private final NamedParameterJdbcTemplate jdbc;

    JdbcTransactionAdapter(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public void insert(LedgerTransaction entry) {
        jdbc.update("""
                INSERT INTO ledger_transactions
                    (id, owner_id, type, amount, occurred_on, merchant, note, recurring_payment_id)
                VALUES (:id, :ownerId, :type, :amount, :occurredOn, :merchant, :note, :recurringPaymentId)
                """, new BeanPropertySqlParameterSource(entry));
        insertTags(entry);
    }

    @Override
    public boolean update(LedgerTransaction entry) {
        var values = new BeanPropertySqlParameterSource(entry);
        int changed = jdbc.update("""
                UPDATE ledger_transactions
                SET type = :type, amount = :amount, occurred_on = :occurredOn, merchant = :merchant,
                    note = :note, recurring_payment_id = :recurringPaymentId
                WHERE id = :id AND owner_id = :ownerId
                """, values);
        if (changed == 0) return false;

        jdbc.update("DELETE FROM transaction_tags WHERE owner_id = :ownerId AND transaction_id = :id", values);
        insertTags(entry);
        return true;
    }

    private void insertTags(LedgerTransaction entry) {
        if (entry.tagIds().isEmpty()) return;
        var links = entry.tagIds().stream()
                .map(tag -> new TransactionTag(entry.ownerId(), entry.id(), tag, entry.type()))
                .map(BeanPropertySqlParameterSource::new)
                .toArray(SqlParameterSource[]::new);
        jdbc.batchUpdate("""
                INSERT INTO transaction_tags (owner_id, transaction_id, tag_id, type)
                VALUES (:ownerId, :transactionId, :tagId, :type)
                """, links);
    }

    @Override
    public boolean delete(UUID owner, UUID id) {
        return jdbc.update("DELETE FROM ledger_transactions WHERE owner_id = :owner AND id = :id",
                Map.of("owner", owner, "id", id)) == 1;
    }

    private static final String SELECT_ENTRY = """
            SELECT t.*, ARRAY(
                SELECT link.tag_id FROM transaction_tags link
                WHERE link.owner_id = t.owner_id AND link.transaction_id = t.id
                ORDER BY link.tag_id
            ) AS tag_ids
            FROM ledger_transactions t
            """;
    private static final String ORDER = " ORDER BY t.occurred_on DESC, t.created_at DESC, t.id DESC";
    private static final RowMapper<LedgerTransaction> ENTRY = (rs, index) -> new LedgerTransaction(
            rs.getObject("id", UUID.class), rs.getObject("owner_id", UUID.class),
            rs.getString("type"), rs.getBigDecimal("amount"), rs.getObject("occurred_on", LocalDate.class),
            rs.getString("merchant"), rs.getString("note"), rs.getObject("recurring_payment_id", UUID.class),
            Arrays.asList((UUID[]) rs.getArray("tag_ids").getArray()));

    @Override
    public Optional<LedgerTransaction> find(UUID owner, UUID id) {
        return jdbc.query(SELECT_ENTRY + " WHERE t.owner_id = :owner AND t.id = :id",
                Map.of("owner", owner, "id", id), ENTRY).stream().findFirst();
    }

    @Override
    public TransactionPage search(UUID owner, SearchCriteria criteria, int page, int size) {
        var filter = TransactionFilter.of(owner, criteria);
        var params = filter.parameters().addValue("size", size).addValue("offset", (long) page * size);
        long count = jdbc.queryForObject("SELECT count(*) FROM ledger_transactions t" + filter.where(),
                params, Long.class);
        var items = jdbc.query(SELECT_ENTRY + filter.where() + ORDER + " LIMIT :size OFFSET :offset",
                params, ENTRY);
        return new TransactionPage(items, count, page, size);
    }

    @Override
    public List<LedgerTransaction> exportRows(UUID owner, SearchCriteria criteria) {
        var filter = TransactionFilter.of(owner, criteria);
        return jdbc.query(SELECT_ENTRY + filter.where() + ORDER, filter.parameters(), ENTRY);
    }

    @Override
    public List<DailyTotal> totals(UUID owner, SearchCriteria criteria) {
        var filter = TransactionFilter.of(owner, criteria);
        String sql = """
                SELECT t.occurred_on,
                       COALESCE(sum(t.amount) FILTER (WHERE t.type = 'INCOME'), 0) AS income,
                       COALESCE(sum(t.amount) FILTER (WHERE t.type = 'EXPENSE'), 0) AS expense
                FROM ledger_transactions t
                """ + filter.where() + " GROUP BY t.occurred_on ORDER BY t.occurred_on";
        return jdbc.query(sql, filter.parameters(), (rs, i) -> new DailyTotal(
                rs.getObject("occurred_on", LocalDate.class), rs.getBigDecimal("income"), rs.getBigDecimal("expense")));
    }

    @Override
    public List<TagTotal> tagTotals(UUID owner, SearchCriteria criteria) {
        var filter = TransactionFilter.of(owner, criteria);
        // Each tag identifies a single type and receives the full amount of each attached transaction.
        String sql = """
                SELECT link.tag_id, sum(t.amount) AS total
                FROM ledger_transactions t
                JOIN transaction_tags link ON link.owner_id = t.owner_id AND link.transaction_id = t.id
                """ + filter.where() + " GROUP BY link.tag_id ORDER BY total DESC, link.tag_id";
        return jdbc.query(sql, filter.parameters(), (rs, i) ->
                new TagTotal(rs.getObject("tag_id", UUID.class), rs.getBigDecimal("total")));
    }

    @Override
    public BigDecimal balance(UUID owner) {
        return jdbc.queryForObject("""
                SELECT COALESCE(sum(CASE WHEN type = 'INCOME' THEN amount ELSE -amount END), 0)
                FROM ledger_transactions WHERE owner_id = :owner
                """, Map.of("owner", owner), BigDecimal.class);
    }

    @Override
    public Map<YearMonth, BigDecimal> irregularExpenses(UUID owner, LocalDate from, LocalDate to) {
        // FILTER preserves months with only income or recurring transactions as zero.
        return jdbc.query("""
                SELECT CAST(date_trunc('month', occurred_on) AS date) AS month_start,
                       COALESCE(sum(amount) FILTER (
                           WHERE type = 'EXPENSE' AND recurring_payment_id IS NULL
                       ), 0) AS irregular
                FROM ledger_transactions
                WHERE owner_id = :owner AND occurred_on BETWEEN :startDate AND :endDate
                GROUP BY month_start ORDER BY month_start
                """, Map.of("owner", owner, "startDate", from, "endDate", to), rs -> {
            var months = new LinkedHashMap<YearMonth, BigDecimal>();
            while (rs.next()) {
                var month = YearMonth.from(rs.getObject("month_start", LocalDate.class));
                months.put(month, rs.getBigDecimal("irregular"));
            }
            return months;
        });
    }
}
