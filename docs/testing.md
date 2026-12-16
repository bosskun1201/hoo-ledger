# Tests

Use the architecture checks for the code review. They show how the implementation enforces the module and layer boundaries described in HW3 and HW4.

```powershell
.\Review-Architecture.cmd run
```

| Architecture check | What it protects |
|---|---|
| [ArchitectureTest](../backend/src/test/java/com/hooledger/ArchitectureTest.java) | The six-module dependency graph, including which public APIs one module can call and which internal types stay private |
| [LayerRulesTest](../backend/src/test/java/com/hooledger/LayerRulesTest.java) | The boundaries between HTTP controllers, services, domain rules, and database implementations |

Run the full Java suite from the repository root with the following command. Integration tests use a temporary PostgreSQL cluster.

```powershell
.\backend\mvnw.cmd -f backend/pom.xml test
```

| Report feature | What the Java tests protect |
|---|---|
| FR-01 Accounts | [SessionApiTest](../backend/src/test/java/com/hooledger/SessionApiTest.java) checks session requirements and account separation, including exports. |
| FR-02 Transactions | [LedgerTransactionTest](../backend/src/test/java/com/hooledger/ledger/LedgerTransactionTest.java) checks amount and date rules. [LedgerRollbackTest](../backend/src/test/java/com/hooledger/ledger/LedgerRollbackTest.java) checks that a failed tag write rolls back the transaction. |
| FR-03 Tags | [TaggingIntegrationTest](../backend/src/test/java/com/hooledger/tagging/TaggingIntegrationTest.java) checks hierarchy edits, including concurrent changes. [LedgerIntegrationTest](../backend/src/test/java/com/hooledger/ledger/LedgerIntegrationTest.java) checks totals for multiple tags. [TagMigrationTest](../backend/src/test/java/com/hooledger/tagging/TagMigrationTest.java) checks that upgrades preserve existing records and hierarchy. |
| FR-04 Recurring entries | [RecurringPaymentTest](../backend/src/test/java/com/hooledger/recurring/RecurringPaymentTest.java) covers month ends and leap years. [RecurringIntegrationTest](../backend/src/test/java/com/hooledger/recurring/RecurringIntegrationTest.java) covers storing and retrieving schedules and tags. |
| FR-05 Analysis | [BalanceProjectionTest](../backend/src/test/java/com/hooledger/analytics/BalanceProjectionTest.java) covers the forecast formula and rounding. [AnalyticsModuleTest](../backend/src/test/java/com/hooledger/analytics/AnalyticsModuleTest.java) checks that the modules calculate the forecast without adding real transactions. |
| FR-06 CSV | [CsvTransactionAdapterTest](../backend/src/test/java/com/hooledger/importexport/internal/CsvTransactionAdapterTest.java) covers parsing and row errors. [ImportExportIntegrationTest](../backend/src/test/java/com/hooledger/importexport/ImportExportIntegrationTest.java) covers duplicate imports, exports, failed rows, and replacing the source adapter. |
| FR-07 Suggestions | [TaggingIntegrationTest](../backend/src/test/java/com/hooledger/tagging/TaggingIntegrationTest.java) also covers recommendation reasons, account and type scoping, and replacing the suggestion strategy. |

[TestPostgres](../backend/src/test/java/com/hooledger/TestPostgres.java) is shared test setup for the temporary database.

## Browser tests

Start the full app and build the Pages version before running the browser suite. The server-backed scenarios create sample accounts and records in the test app's database. Use a test instance. Set `HOO_E2E_URL` if it runs at a URL other than `http://localhost:8080`.

```powershell
npm.cmd ci --prefix frontend
npm.cmd run build:pages --prefix frontend
npm.cmd run test:e2e --prefix frontend
```

| Browser check | What it protects |
|---|---|
| [app.spec.ts](../frontend/tests/app.spec.ts) | The report's seven feature flows through the real UI, plus mobile signup and transaction entry |
| [income.spec.ts](../frontend/tests/income.spec.ts) | Recurring income and its tag, the forecast, saving an actual paycheck, and switching languages in both builds |
| [pages.spec.ts](../frontend/tests/pages.spec.ts) | The public demo's browser-only storage, page reload reset, and lack of app-server requests |
