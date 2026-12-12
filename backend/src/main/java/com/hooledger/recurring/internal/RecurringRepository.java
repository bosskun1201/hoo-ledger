package com.hooledger.recurring.internal;

import java.util.List;
import java.util.UUID;

public interface RecurringRepository {
    List<RecurringPayment> findAll(UUID owner);
    RecurringPayment getForUpdate(UUID owner, UUID id);
    void insert(RecurringPayment payment);
    void update(RecurringPayment payment);
}
