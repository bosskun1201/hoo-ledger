package com.hooledger.tagging;

import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.ConnectionCallback;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.init.ScriptUtils;
import org.springframework.test.context.jdbc.Sql;
import org.springframework.transaction.annotation.Transactional;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
@Transactional
class TagMigrationTest {
    @Autowired JdbcTemplate jdbc;

    // The schema, fixture and migration all roll back with the test.
    @Test
    @Sql(statements = {"CREATE SCHEMA legacy_tags", "SET LOCAL search_path = legacy_tags"})
    @Sql("/db/migration/V1__ledger.sql")
    void sharesOnlyWithinOneTypeAndKeepsExistingIncomeOnlyIdsAndChildren() {
        UUID owner = UUID.randomUUID();
        jdbc.update("INSERT INTO user_accounts VALUES (?, 'legacy@example.test', 'test')", owner);
        UUID parent = tag(owner, "Work", null);
        UUID shared = tag(owner, "Books", parent);
        UUID income = tag(owner, "Royalties", shared);
        UUID unused = tag(owner, "Paperback", income);
        UUID sale = transaction(owner, "INCOME", shared, income);
        UUID purchase = transaction(owner, "EXPENSE", shared);

        jdbc.execute((ConnectionCallback<Void>) connection -> {
            ScriptUtils.executeSqlScript(connection, new ClassPathResource("db/migration/V2__tag_types.sql"));
            return null;
        });

        assertThat(jdbc.queryForObject("SELECT count(*) FROM tags", Integer.class)).isEqualTo(6);
        assertThat(jdbc.queryForObject("SELECT tag_id FROM transaction_tags WHERE transaction_id = ?",
                UUID.class, purchase)).isEqualTo(shared);
        UUID copy = jdbc.queryForObject("SELECT parent_id FROM tags WHERE id = ?", UUID.class, income);
        assertThat(copy).isNotNull().isNotEqualTo(shared);
        assertThat(jdbc.queryForList("SELECT tag_id FROM transaction_tags WHERE transaction_id = ?",
                UUID.class, sale)).containsExactlyInAnyOrder(copy, income);
        assertThat(jdbc.queryForObject("SELECT type FROM tags WHERE id = ? AND parent_id = ?",
                String.class, unused, income)).isEqualTo("INCOME");
        assertThat(jdbc.queryForList("SELECT id FROM tags WHERE type = 'EXPENSE'", UUID.class))
                .containsExactlyInAnyOrder(parent, shared);
    }

    private UUID tag(UUID owner, String name, UUID parent) {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO tags VALUES (?, ?, ?, '#123abc', ?)", id, owner, name, parent);
        return id;
    }

    private UUID transaction(UUID owner, String type, UUID... tags) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO ledger_transactions (id, owner_id, type, amount, occurred_on, merchant)
                VALUES (?, ?, ?, 1000, CURRENT_DATE, 'Bookshop')
                """, id, owner, type);
        for (UUID tag : tags) {
            jdbc.update("INSERT INTO transaction_tags VALUES (?, ?, ?)", owner, id, tag);
        }
        return id;
    }
}
