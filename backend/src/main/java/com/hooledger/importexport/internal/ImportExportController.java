package com.hooledger.importexport.internal;

import com.hooledger.importexport.ImportExportService;
import com.hooledger.importexport.ImportExportService.Result;
import com.hooledger.importexport.ImportExportService.Upload;
import com.hooledger.ledger.SearchCriteria;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/csv")
class ImportExportController {
    private final ImportExportService transfers;

    ImportExportController(ImportExportService transfers) {
        this.transfers = transfers;
    }

    @PostMapping("/preview")
    Result preview(@SessionAttribute("owner") UUID owner, @RequestBody Upload upload) {
        return transfers.preview(owner, upload);
    }

    @PostMapping("/commit")
    Result commit(@SessionAttribute("owner") UUID owner, @RequestBody Upload upload) {
        return transfers.commit(owner, upload);
    }

    @GetMapping(value = "/export", produces = "text/csv;charset=UTF-8")
    ResponseEntity<String> exportCsv(@SessionAttribute("owner") UUID owner,
                                     @RequestParam(required = false) LocalDate from,
                                     @RequestParam(required = false) LocalDate to,
                                     @RequestParam(required = false) String merchant,
                                     @RequestParam(required = false) List<UUID> tagIds) {
        String csv = transfers.exportCsv(owner, new SearchCriteria(from, to, merchant, tagIds));
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=hoo-ledger.csv")
                .body(csv);
    }
}
