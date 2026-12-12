package com.hooledger.importexport.internal;

import org.junit.jupiter.api.Test;

import java.util.Map;

import static org.assertj.core.api.Assertions.*;

class CsvTransactionAdapterTest {
    private final TransactionSourcePort adapter = new CsvTransactionAdapter();

    @Test
    void revealsHeadersBeforeMappingAndParsesQuotedFieldsAsLogicalRecords() {
        String input = "\uFEFF일자,종류,원화,상호,비고\r\n"
                + "2024-02-29,지출,\"4,500\",\"서울, 카페\",\"첫 줄\n다음 줄\"\r\n"
                + "2024-03-01,수입,7000,용돈,\r\n";
        var inspection = adapter.read(input, null);
        assertThat(inspection.headers()).containsExactly("일자", "종류", "원화", "상호", "비고");
        assertThat(inspection.rows()).isEmpty();

        var mapping = Map.of("occurredOn", "일자", "type", "종류", "amount", "원화",
                "merchant", "상호", "note", "비고");
        var rows = adapter.read(input, mapping).rows();
        assertThat(rows).hasSize(2);
        assertThat(rows.getFirst().number()).isEqualTo(2);
        assertThat(rows.getLast().number()).isEqualTo(3);
        assertThat(rows.getFirst().command().merchant()).isEqualTo("서울, 카페");
        assertThat(rows.getFirst().command().amount()).isEqualByComparingTo("4500");
        assertThat(rows.getFirst().command().note()).isEqualTo("첫 줄\n다음 줄");
        assertThat(rows.getLast().command().type()).isEqualTo("INCOME");
        assertThat(rows.getFirst().rowHash()).hasSize(64).isNotEqualTo(rows.getLast().rowHash());
        assertThat(adapter.read(input, mapping).rows()).isEqualTo(rows);
    }

    @Test
    void badDatesAndMissingValuesAreLocalToOneRecord() {
        String input = "type,amount,occurredOn,merchant\n"
                + "INCOME,100,2023-02-29,장학금\n"
                + "EXPENSE,200,2024-02-29\n"
                + "EXPENSE,200,2024-02-29,간식\n";
        var rows = adapter.read(input, null).rows();
        assertThat(rows.get(0).error()).contains("YYYY-MM-DD");
        assertThat(rows.get(1).error()).contains("열 개수");
        assertThat(rows.get(2).error()).isNull();
    }

    @Test
    void rejectsAmbiguousHeadersMalformedQuotingAndOversizedUploads() {
        String header = "type,amount,occurredOn,merchant\n";
        assertThatIllegalArgumentException().isThrownBy(() -> adapter.read("type,type\n", null));
        assertThatIllegalArgumentException().isThrownBy(() -> adapter.read(header + "\"unclosed", null));
        assertThatIllegalArgumentException().isThrownBy(() -> adapter.read("가".repeat(350000), null));
        assertThatIllegalArgumentException().isThrownBy(() -> adapter.read(
                header + "EXPENSE,200,2024-02-29,간식\n".repeat(1001), null));
    }
}
