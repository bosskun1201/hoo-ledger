package com.hooledger.recurring;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** Computed for one query. Occurrences are never persisted as actual transactions. */
public record Occurrence(UUID recurringPaymentId, String name, LocalDate date, BigDecimal amount,
                         String type, List<UUID> tagIds) {}
