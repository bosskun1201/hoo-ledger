package com.hooledger;

import com.tngtech.archunit.core.domain.JavaClasses;
import com.tngtech.archunit.core.importer.ClassFileImporter;
import com.tngtech.archunit.core.importer.ImportOption;
import org.junit.jupiter.api.Test;
import org.springframework.web.bind.annotation.RestController;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;

/** Modulith verifies dependencies between modules. These rules check the layers inside each module. */
class LayerRulesTest {
    private static final JavaClasses PRODUCTION = new ClassFileImporter()
            .withImportOption(ImportOption.Predefined.DO_NOT_INCLUDE_TESTS)
            .importPackages("com.hooledger");

    @Test
    void controllersMustGoThroughTheApplicationLayer() {
        noClasses().that().areAnnotatedWith(RestController.class)
                .should().dependOnClassesThat().haveSimpleNameEndingWith("Repository")
                .orShould().dependOnClassesThat().haveSimpleNameEndingWith("Port")
                .orShould().dependOnClassesThat().haveSimpleNameEndingWith("Adapter")
                .orShould().dependOnClassesThat().resideInAnyPackage("org.springframework.jdbc..", "java.sql..")
                .check(PRODUCTION);
    }

    @Test
    void servicesDoNotKnowTheWebLayerOrConcreteAdapters() {
        noClasses().that().haveSimpleNameEndingWith("Service")
                .should().dependOnClassesThat().resideInAnyPackage("org.springframework.web..", "jakarta.servlet..",
                        "org.springframework.jdbc..", "java.sql..", "org.apache.commons.csv..")
                .orShould().dependOnClassesThat().haveSimpleNameEndingWith("Adapter")
                .orShould().dependOnClassesThat().haveSimpleNameStartingWith("Jdbc")
                .orShould().dependOnClassesThat().haveSimpleName("MerchantKeywordStrategy")
                .check(PRODUCTION);
    }

    @Test
    void domainRulesRunWithoutTheFrameworkOrStorage() {
        noClasses().that().haveSimpleName("LedgerTransaction")
                .or().haveSimpleName("TransactionTag")
                .or().haveSimpleName("UserAccount")
                .or().haveSimpleName("Tag")
                .or().haveSimpleName("TagHierarchy")
                .or().haveSimpleName("RecurringPayment")
                .or().haveSimpleName("BalanceProjection")
                .should().dependOnClassesThat().resideInAnyPackage("org.springframework..", "java.sql..",
                        "jakarta..", "com.fasterxml..", "org.postgresql..")
                .orShould().dependOnClassesThat().haveSimpleNameEndingWith("Service")
                .orShould().dependOnClassesThat().haveSimpleNameEndingWith("Repository")
                .check(PRODUCTION);
    }
}
