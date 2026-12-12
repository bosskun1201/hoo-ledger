package com.hooledger.ledger.internal;

import com.hooledger.ledger.SearchCriteria;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;

import java.util.UUID;

/** SQL fragments are fixed. All user input travels as bound parameters. */
record TransactionFilter(String where, MapSqlParameterSource parameters) {
    static TransactionFilter of(UUID owner, SearchCriteria criteria) {
        var params = new MapSqlParameterSource("owner", owner);
        String where = " WHERE t.owner_id = :owner";
        if (criteria.from() != null) {
            where += " AND t.occurred_on >= :startDate";
            params.addValue("startDate", criteria.from());
        }
        if (criteria.to() != null) {
            where += " AND t.occurred_on <= :endDate";
            params.addValue("endDate", criteria.to());
        }
        if (!criteria.merchant().isEmpty()) {
            where += " AND strpos(lower(t.merchant), lower(:merchant)) > 0";
            params.addValue("merchant", criteria.merchant());
        }
        if (!criteria.tagIds().isEmpty()) {
            // A transaction matching multiple descendants contributes only once.
            where += """
                     AND EXISTS (
                        SELECT 1 FROM transaction_tags f
                        WHERE f.owner_id = t.owner_id AND f.transaction_id = t.id
                          AND f.tag_id IN (:tagIds)
                     )
                    """;
            params.addValue("tagIds", criteria.tagIds());
        }
        return new TransactionFilter(where, params);
    }
}
