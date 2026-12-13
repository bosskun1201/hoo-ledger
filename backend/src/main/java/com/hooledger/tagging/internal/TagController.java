package com.hooledger.tagging.internal;

import com.hooledger.tagging.Suggestion;
import com.hooledger.tagging.TaggingService;
import com.hooledger.tagging.TaggingService.Command;
import com.hooledger.tagging.TaggingService.View;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/tags")
class TagController {
    private final TaggingService service;

    TagController(TaggingService service) {
        this.service = service;
    }

    @GetMapping
    List<View> list(@SessionAttribute("owner") UUID owner) {
        return service.list(owner);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    View create(@SessionAttribute("owner") UUID owner, @RequestBody Command command) {
        return service.createTag(owner, command);
    }

    @PutMapping("/{id}")
    View update(@SessionAttribute("owner") UUID owner, @PathVariable UUID id, @RequestBody Command command) {
        return service.update(owner, id, command);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@SessionAttribute("owner") UUID owner, @PathVariable UUID id) {
        service.deleteTag(owner, id);
    }

    @GetMapping("/suggestions")
    List<Suggestion> suggest(@SessionAttribute("owner") UUID owner, @RequestParam String merchant,
                             @RequestParam(defaultValue = "EXPENSE") String type) {
        return service.suggest(owner, merchant, type);
    }
}
