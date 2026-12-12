package com.hooledger.importexport.internal;

import com.hooledger.ledger.TransactionCommand;
import org.apache.commons.csv.CSVFormat;
import org.apache.commons.csv.CSVParser;
import org.apache.commons.csv.CSVRecord;
import org.apache.commons.csv.DuplicateHeaderMode;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.math.BigDecimal;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import static java.nio.charset.StandardCharsets.UTF_8;

@Component
class CsvTransactionAdapter implements TransactionSourcePort {
    private static final int MAX_BYTES = 1024 * 1024;
    private static final int MAX_ROWS = 1000;
    private static final CSVFormat FORMAT = CSVFormat.DEFAULT.builder().setHeader().setTrim(true)
            .setDuplicateHeaderMode(DuplicateHeaderMode.DISALLOW).get();

    @Override
    public Batch read(String content, Map<String, String> mapping) {
        if (content == null || content.isBlank()) {
            throw new IllegalArgumentException("CSV 파일이 비어 있습니다.");
        }
        if (content.length() > MAX_BYTES || content.getBytes(UTF_8).length > MAX_BYTES) {
            throw new IllegalArgumentException("CSV 파일 크기는 1 MiB까지 허용됩니다.");
        }

        String fileHash = hash(content);
        String csv = content.startsWith("\uFEFF") ? content.substring(1) : content;
        try (CSVParser parser = parse(csv)) {
            List<String> headers = parser.getHeaderNames();
            var columns = Columns.resolve(headers, mapping);
            if (columns == null) return new Batch(headers, List.of());

            var rows = new ArrayList<Candidate>();
            for (CSVRecord record : parser) {
                if (rows.size() >= MAX_ROWS) {
                    throw new IllegalArgumentException("한 번에 1,000행까지 가져올 수 있습니다.");
                }
                // A quoted newline is part of its CSV record. The header occupies record 1.
                int number = rows.size() + 2;
                String rowHash = hash(fileHash + ":" + number);
                rows.add(convert(record, columns, number, rowHash));
            }
            return new Batch(headers, List.copyOf(rows));
        } catch (IOException | UncheckedIOException e) {
            throw new IllegalArgumentException("CSV 파일의 쉼표와 따옴표를 확인하세요.");
        }
    }

    private static CSVParser parse(String csv) throws IOException {
        try {
            return CSVParser.parse(csv, FORMAT);
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("첫 줄에는 중복되거나 비어 있는 열 이름이 없어야 합니다.");
        }
    }

    private record Columns(String type, String amount, String occurredOn, String merchant, String note) {
        static Columns resolve(List<String> headers, Map<String, String> mapping) {
            var fields = mapping == null || mapping.isEmpty()
                    ? Map.of("type", "type", "amount", "amount", "occurredOn", "occurredOn",
                             "merchant", "merchant", "note", "note")
                    : mapping;
            var required = List.of("type", "amount", "occurredOn", "merchant");
            var selected = new HashSet<String>();
            for (String key : required) {
                String header = fields.get(key);
                if (header == null || !headers.contains(header)) return null;
                if (!selected.add(header)) throw new IllegalArgumentException("각 항목에 서로 다른 열을 연결하세요.");
            }
            String note = fields.get("note");
            if (note != null && !headers.contains(note)) note = null;
            if (note != null && selected.contains(note)) {
                throw new IllegalArgumentException("메모에는 별도의 열을 연결하세요.");
            }
            return new Columns(fields.get("type"), fields.get("amount"), fields.get("occurredOn"),
                    fields.get("merchant"), note);
        }
    }

    private Candidate convert(CSVRecord row, Columns columns, int number, String rowHash) {
        if (!row.isConsistent()) {
            return new Candidate(number, rowHash, null, "열 개수가 첫 줄과 다릅니다.");
        }
        String type = switch (row.get(columns.type()).toUpperCase(Locale.ROOT)) {
            case "수입", "INCOME" -> "INCOME";
            case "지출", "EXPENSE" -> "EXPENSE";
            default -> "";
        };
        String raw = row.get(columns.amount());
        if (raw.matches("[0-9]{1,3}(,[0-9]{3}){1,4}")) raw = raw.replace(",", "");
        BigDecimal amount = raw.matches("[+-]?[0-9]{1,16}([.][0-9]{1,12})?") ? new BigDecimal(raw) : null;
        LocalDate date = null;
        String error = null;
        try {
            date = LocalDate.parse(row.get(columns.occurredOn()));
        } catch (DateTimeParseException e) {
            error = "거래일을 YYYY-MM-DD 형식으로 확인하세요.";
        }
        String note = columns.note() == null ? "" : row.get(columns.note());
        var command = new TransactionCommand(type, amount, date, row.get(columns.merchant()), note, null, List.of());
        return new Candidate(number, rowHash, command, error);
    }

    private static String hash(String text) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(text.getBytes(UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256", e);
        }
    }
}
