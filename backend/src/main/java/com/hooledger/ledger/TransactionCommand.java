package com.hooledger.ledger;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** HTTP and CSV share this input. Only the session can supply the owner. */
public record TransactionCommand(
        String type, BigDecimal amount, LocalDate occurredOn, String merchant,
        String note, UUID recurringPaymentId, List<UUID> tagIds) {}
