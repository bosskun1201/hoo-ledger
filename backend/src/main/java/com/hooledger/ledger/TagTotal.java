package com.hooledger.ledger;

import java.math.BigDecimal;
import java.util.UUID;

public record TagTotal(UUID tagId, BigDecimal amount) {}
