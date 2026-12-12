package com.hooledger.ledger.internal;

import com.hooledger.ledger.LedgerService;
import com.hooledger.ledger.LedgerTransaction;
import com.hooledger.ledger.SearchCriteria;
import com.hooledger.ledger.TransactionCommand;
import com.hooledger.ledger.TransactionPage;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/transactions")
class LedgerController {
    private final LedgerService ledger;

    LedgerController(LedgerService ledger) {
        this.ledger = ledger;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    LedgerTransaction create(@SessionAttribute("owner") UUID owner, @RequestBody TransactionCommand command) {
        return ledger.create(owner, command);
    }

    @GetMapping("/{id}")
    LedgerTransaction get(@SessionAttribute("owner") UUID owner, @PathVariable UUID id) {
        return ledger.get(owner, id);
    }

    @PutMapping("/{id}")
    LedgerTransaction update(@SessionAttribute("owner") UUID owner, @PathVariable UUID id,
                             @RequestBody TransactionCommand command) {
        return ledger.update(owner, id, command);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@SessionAttribute("owner") UUID owner, @PathVariable UUID id) {
        ledger.delete(owner, id);
    }

    @GetMapping
    TransactionPage search(@SessionAttribute("owner") UUID owner,
                           @RequestParam(required = false) LocalDate from,
                           @RequestParam(required = false) LocalDate to,
                           @RequestParam(required = false) String merchant,
                           @RequestParam(required = false) List<UUID> tagIds,
                           @RequestParam(defaultValue = "0") int page,
                           @RequestParam(defaultValue = "20") int size) {
        return ledger.search(owner, new SearchCriteria(from, to, merchant, tagIds), page, size);
    }
}
