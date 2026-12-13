package com.hooledger.tagging.internal;

import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
class JdbcTagRepository implements TagRepository {
    private final JdbcTemplate jdbc;

    JdbcTagRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public void lockTree(UUID owner) {
        // Acquire before reading the tree, even if it is empty. PostgreSQL unlocks at commit/rollback.
        jdbc.query("select pg_advisory_xact_lock(hashtextextended(?::text, 0))", rs -> {
            rs.next();
            return null;
        }, owner);
    }

    @Override
    public List<Tag> findAll(UUID owner) {
        return jdbc.query("""
                select id, owner_id, name, color, parent_id, type from tags
                where owner_id = ? order by name, id
                """, (rs, row) -> new Tag(rs.getObject("id", UUID.class), rs.getObject("owner_id", UUID.class),
                rs.getString("name"), rs.getString("color"), rs.getObject("parent_id", UUID.class),
                rs.getString("type")), owner);
    }

    @Override
    public void insert(Tag tag) {
        jdbc.update("insert into tags(id, owner_id, name, color, parent_id, type) values (?, ?, ?, ?, ?, ?)",
                tag.id(), tag.ownerId(), tag.name(), tag.color(), tag.parentId(), tag.type());
    }

    @Override
    public void update(Tag tag) {
        jdbc.update("update tags set name = ?, color = ?, parent_id = ? where owner_id = ? and id = ?",
                tag.name(), tag.color(), tag.parentId(), tag.ownerId(), tag.id());
    }

    @Override
    public void delete(UUID owner, UUID id) {
        jdbc.update("delete from tags where owner_id = ? and id = ?", owner, id);
    }
}
