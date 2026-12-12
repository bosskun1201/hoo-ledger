package com.hooledger.importexport.internal;

import com.hooledger.ledger.LedgerTransaction;
import org.apache.commons.csv.CSVFormat;
import org.apache.commons.csv.CSVPrinter;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.List;

public final class CsvWriter {
    private CsvWriter() {}

    public static String write(List<LedgerTransaction> rows) {
        var output = new StringBuilder("\uFEFF");
        try (CSVPrinter printer = new CSVPrinter(output, CSVFormat.RFC4180)) {
            printer.printRecord("type", "amount", "occurredOn", "merchant", "note");
            for (var row : rows) {
                printer.printRecord(row.type(), row.amount().toPlainString(), row.occurredOn(),
                        textCell(row.merchant()), textCell(row.note()));
            }
            return output.toString();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    // CSV quoting handles separators, but spreadsheet apps may still evaluate a formula.
    private static String textCell(String value) {
        String trimmed = value.stripLeading();
        if (!trimmed.isEmpty() && "=+-@＝＋－＠".indexOf(trimmed.charAt(0)) >= 0) {
            return "'" + value;
        }
        return value;
    }
}
