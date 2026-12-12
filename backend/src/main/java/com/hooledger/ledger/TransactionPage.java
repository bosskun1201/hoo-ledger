package com.hooledger.ledger;

import java.util.List;

public record TransactionPage(List<LedgerTransaction> items, long total, int page, int size) {}
