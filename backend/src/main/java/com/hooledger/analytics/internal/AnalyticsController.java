package com.hooledger.analytics.internal;

import com.hooledger.analytics.AnalyticsService;
import com.hooledger.ledger.SearchCriteria;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.SessionAttribute;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import static org.springframework.format.annotation.DateTimeFormat.ISO.DATE;

@RestController
class AnalyticsController {
    private final AnalyticsService analytics;

    AnalyticsController(AnalyticsService analytics) {
        this.analytics = analytics;
    }

    @GetMapping("/api/dashboard")
    AnalyticsService.Dashboard dashboard(
            @SessionAttribute("owner") UUID owner,
            @RequestParam(required = false) @DateTimeFormat(iso = DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DATE) LocalDate to,
            @RequestParam(required = false) String merchant,
            @RequestParam(required = false) List<UUID> tagIds,
            @RequestParam(required = false) @DateTimeFormat(iso = DATE) LocalDate projectUntil) {
        return analytics.dashboard(owner, new SearchCriteria(from, to, merchant, tagIds), projectUntil);
    }
}
