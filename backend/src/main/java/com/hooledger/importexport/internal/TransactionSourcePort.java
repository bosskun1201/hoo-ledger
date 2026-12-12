package com.hooledger.importexport.internal;

import com.hooledger.ledger.TransactionCommand;

import java.util.List;
import java.util.Map;

/** External inputs become ledger commands. The adapter identifies rows, but cannot save them. */
public interface TransactionSourcePort {
    Batch read(String content, Map<String, String> mapping);

    record Batch(List<String> headers, List<Candidate> rows) {}
    record Candidate(int number, String rowHash, TransactionCommand command, String error) {}
}
