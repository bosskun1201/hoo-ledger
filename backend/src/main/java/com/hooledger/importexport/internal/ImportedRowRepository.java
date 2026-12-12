package com.hooledger.importexport.internal;

import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Repository
public class ImportedRowRepository {
    private final NamedParameterJdbcTemplate jdbc;

    public ImportedRowRepository(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public Set<String> processed(UUID owner, List<String> hashes) {
        if (hashes.isEmpty()) return Set.of();
        return Set.copyOf(jdbc.queryForList("""
                SELECT row_hash FROM imported_rows
                WHERE owner_id = :owner AND row_hash IN (:hashes)
                """, Map.of("owner", owner, "hashes", hashes), String.class));
    }

    /** A concurrent re-upload may arrive after preview. The database arbitrates the claim. */
    public boolean claim(UUID owner, String hash) {
        return jdbc.update("""
                INSERT INTO imported_rows(owner_id, row_hash) VALUES (:owner, :hash)
                ON CONFLICT (owner_id, row_hash) DO NOTHING
                """, Map.of("owner", owner, "hash", hash)) == 1;
    }
}
