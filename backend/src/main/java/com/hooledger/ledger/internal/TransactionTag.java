package com.hooledger.ledger.internal;

import java.util.UUID;

/** Both composite foreign keys carry the same owner and income/expense type. */
record TransactionTag(UUID ownerId, UUID transactionId, UUID tagId, String type) {}
