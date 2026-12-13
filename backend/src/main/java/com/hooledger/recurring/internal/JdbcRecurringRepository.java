package com.hooledger.recurring.internal;

import com.hooledger.recurring.BillingCycle;
import java.time.LocalDate;
import java.util.List;
import java.util.NoSuchElementException;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

@Repository
class JdbcRecurringRepository implements RecurringRepository {
    private final JdbcTemplate jdbc;

    JdbcRecurringRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    // Keep the original first date in next_date. A query never advances the stored schedule.
    private static final String SELECT = """
            select p.*, array(
                select link.tag_id from recurring_payment_tags link
                where link.owner_id = p.owner_id and link.recurring_payment_id = p.id
                order by link.tag_id
            ) as tag_ids
            from recurring_payments p where p.owner_id = ?
            """;

    private static final RowMapper<RecurringPayment> MAPPER = (rs, row) -> new RecurringPayment(
            rs.getObject("id", UUID.class), rs.getObject("owner_id", UUID.class),
            rs.getString("name"), rs.getBigDecimal("amount"), BillingCycle.valueOf(rs.getString("cycle")),
            rs.getInt("anchor_day"), rs.getObject("next_date", LocalDate.class), rs.getBoolean("active"),
            rs.getString("type"), List.of((UUID[]) rs.getArray("tag_ids").getArray()));

    @Override
    public List<RecurringPayment> findAll(UUID owner) {
        return jdbc.query(SELECT + " order by name, id", MAPPER, owner);
    }

    @Override
    public RecurringPayment getForUpdate(UUID owner, UUID id) {
        return jdbc.query(SELECT + " and id = ? for update", MAPPER, owner, id).stream()
                .findFirst().orElseThrow(() -> new NoSuchElementException("정기결제를 찾을 수 없습니다."));
    }

    @Override
    public void insert(RecurringPayment payment) {
        jdbc.update("""
                insert into recurring_payments(id, owner_id, name, amount, cycle, anchor_day, next_date, active, type)
                values (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, payment.id(), payment.ownerId(), payment.name(), payment.amount(), payment.cycle().name(),
                payment.anchorDay(), payment.startDate(), payment.active(), payment.type());
        insertTags(payment);
    }

    @Override
    public void update(RecurringPayment payment) {
        jdbc.update("""
                update recurring_payments
                set name = ?, amount = ?, cycle = ?, anchor_day = ?, next_date = ?, active = ?
                where owner_id = ? and id = ?
                """, payment.name(), payment.amount(), payment.cycle().name(), payment.anchorDay(),
                payment.startDate(), payment.active(), payment.ownerId(), payment.id());
        jdbc.update("delete from recurring_payment_tags where owner_id = ? and recurring_payment_id = ?",
                payment.ownerId(), payment.id());
        insertTags(payment);
    }

    private void insertTags(RecurringPayment payment) {
        if (payment.tagIds().isEmpty()) return;
        // Both composite foreign keys enforce the owner and type inside the schedule's transaction.
        jdbc.batchUpdate("""
                insert into recurring_payment_tags (owner_id, recurring_payment_id, tag_id, type)
                values (?, ?, ?, ?)
                """, payment.tagIds().stream()
                .map(tag -> new Object[]{payment.ownerId(), payment.id(), tag, payment.type()})
                .toList());
    }
}
