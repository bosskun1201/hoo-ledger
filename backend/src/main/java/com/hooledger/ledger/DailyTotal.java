package com.hooledger.ledger;

import java.math.BigDecimal;
import java.time.LocalDate;

public record DailyTotal(LocalDate date, BigDecimal income, BigDecimal expense) {}
