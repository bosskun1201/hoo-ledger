package com.hooledger;

import org.junit.jupiter.api.Test;
import org.springframework.modulith.core.ApplicationModules;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import static org.assertj.core.api.Assertions.assertThat;

class ArchitectureTest {
    @Test
    void verifyModuleBoundaries() {
        var modules = ApplicationModules.of(HooLedgerApplication.class);
        modules.verify();
        // Compare compiled Java dependencies with HW3, even if someone relaxes a package annotation.
        var actual = new TreeMap<String, List<String>>();
        for (var module : modules) {
            var targets = module.getDirectDependencies(modules).uniqueModules()
                    .map(target -> target.getIdentifier().toString()).sorted().toList();
            actual.put(module.getIdentifier().toString(), targets);
        }
        actual.forEach((name, targets) -> System.out.printf("HW3   %-14s -> %s%n", name, targets));
        assertThat(actual).containsExactlyInAnyOrderEntriesOf(Map.of(
                "analytics", List.of("ledger", "recurring"),
                "importexport", List.of("ledger"),
                "ledger", List.of("tagging"),
                "identity", List.of(),
                "tagging", List.of(),
                "recurring", List.of()));
    }
}
