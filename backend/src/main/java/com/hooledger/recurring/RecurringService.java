package com.hooledger.recurring;

import com.hooledger.recurring.internal.RecurringPayment;
import com.hooledger.recurring.internal.RecurringRepository;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class RecurringService {
    public record Command(String name, BigDecimal amount, BillingCycle cycle, Integer anchorDay,
                          LocalDate startDate, Boolean active, String type, List<UUID> tagIds) {
        public Command(String name, BigDecimal amount, BillingCycle cycle, Integer anchorDay,
                       LocalDate startDate, Boolean active) {
            this(name, amount, cycle, anchorDay, startDate, active, null, null);
        }
    }
    public record View(UUID id, String name, BigDecimal amount, BillingCycle cycle, int anchorDay,
                       LocalDate startDate, boolean active, LocalDate nextDate, String type, List<UUID> tagIds) {
        static View of(RecurringPayment payment, LocalDate today) {
            return new View(payment.id(), payment.name(), payment.amount(), payment.cycle(),
                    payment.anchorDay(), payment.startDate(), payment.active(), payment.nextDate(today),
                    payment.type(), payment.tagIds());
        }
    }

    private final RecurringRepository payments;
    private final Clock clock;

    public RecurringService(RecurringRepository payments, Clock clock) {
        this.payments = payments;
        this.clock = clock;
    }

    public List<View> list(UUID owner) {
        LocalDate today = LocalDate.now(clock);
        return payments.findAll(owner).stream().map(p -> View.of(p, today))
                .sorted(Comparator.comparing(View::nextDate, Comparator.nullsLast(Comparator.naturalOrder())))
                .toList();
    }

    @Transactional
    public View schedule(UUID owner, Command command) {
        if (command.startDate() == null) {
            throw new IllegalArgumentException("정기결제 시작일을 입력하세요.");
        }
        int anchor = command.anchorDay() == null ? command.startDate().getDayOfMonth() : command.anchorDay();
        var payment = new RecurringPayment(UUID.randomUUID(), owner, command.name(), command.amount(),
                command.cycle(), anchor, command.startDate(), !Boolean.FALSE.equals(command.active()),
                command.type() == null ? "EXPENSE" : command.type(),
                command.tagIds() == null ? List.of() : command.tagIds());
        payments.insert(payment);
        return View.of(payment, LocalDate.now(clock));
    }

    @Transactional
    public View update(UUID owner, UUID id, Command command) {
        var current = payments.getForUpdate(owner, id);
        var changed = current.revise(command.name(), command.amount(), command.cycle(),
                command.anchorDay(), command.startDate(), command.active(), command.type(), command.tagIds());
        payments.update(changed);
        return View.of(changed, LocalDate.now(clock));
    }

    @Transactional
    public View pause(UUID owner, UUID id) {
        var paused = payments.getForUpdate(owner, id).pause();
        payments.update(paused);
        return View.of(paused, LocalDate.now(clock));
    }

    /** FR-04 / NFR-04. Inclusive dates. Analytics supplies tomorrow as its lower bound. */
    public List<Occurrence> upcoming(UUID owner, LocalDate from, LocalDate to) {
        return payments.findAll(owner).stream()
                .flatMap(payment -> payment.datesUntil(from, to).stream()
                        .map(date -> new Occurrence(payment.id(), payment.name(), date, payment.amount(),
                                payment.type(), payment.tagIds())))
                .sorted(Comparator.comparing(Occurrence::date).thenComparing(Occurrence::recurringPaymentId))
                .toList();
    }
}
