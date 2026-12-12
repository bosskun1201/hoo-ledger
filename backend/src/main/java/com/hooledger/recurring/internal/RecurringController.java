package com.hooledger.recurring.internal;

import com.hooledger.recurring.RecurringService;
import com.hooledger.recurring.RecurringService.Command;
import com.hooledger.recurring.RecurringService.View;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/recurring")
class RecurringController {
    private final RecurringService service;

    RecurringController(RecurringService service) {
        this.service = service;
    }

    @GetMapping
    List<View> list(@SessionAttribute("owner") UUID owner) {
        return service.list(owner);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    View schedule(@SessionAttribute("owner") UUID owner, @RequestBody Command command) {
        return service.schedule(owner, command);
    }

    @PutMapping("/{id}")
    View update(@SessionAttribute("owner") UUID owner, @PathVariable UUID id, @RequestBody Command command) {
        return service.update(owner, id, command);
    }

    @PatchMapping("/{id}/pause")
    View pause(@SessionAttribute("owner") UUID owner, @PathVariable UUID id) {
        return service.pause(owner, id);
    }
}
