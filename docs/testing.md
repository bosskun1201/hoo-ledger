# 테스트 안내

## 구조 검사

프로젝트 루트에서 아래 명령을 실행하면 모듈과 계층에 관한 네 가지 검사를 실행합니다.

```powershell
.\backend\mvnw.cmd -f backend/pom.xml "-Dtest=ArchitectureTest,LayerRulesTest" test
```

| 검사 | 확인하는 내용 |
|---|---|
| [ArchitectureTest](../backend/src/test/java/com/hooledger/ArchitectureTest.java) | 여섯 모듈의 의존 관계가 HW3 설계와 일치하고, 공개 API를 통해서만 다른 모듈에 접근하는지 확인합니다. |
| [LayerRulesTest](../backend/src/test/java/com/hooledger/LayerRulesTest.java) | 컨트롤러, 서비스, 도메인과 저장 구현 사이의 의존 규칙을 확인합니다. |

## 백엔드 전체 검사

통합 테스트는 [공통 설정](../backend/src/test/java/com/hooledger/TestPostgres.java)으로 임시 PostgreSQL을 실행합니다.

```powershell
.\backend\mvnw.cmd -f backend/pom.xml test
```

| 기능 | 주요 검사 |
|---|---|
| FR-01 회원 인증 | [SessionApiTest](../backend/src/test/java/com/hooledger/SessionApiTest.java)는 세션과 계정별 접근 제한을 확인합니다. |
| FR-02 거래 | [LedgerTransactionTest](../backend/src/test/java/com/hooledger/ledger/LedgerTransactionTest.java)는 금액과 날짜 규칙을, [LedgerRollbackTest](../backend/src/test/java/com/hooledger/ledger/LedgerRollbackTest.java)는 태그 연결에 실패했을 때의 롤백을 확인합니다. |
| FR-03 태그 | [TaggingIntegrationTest](../backend/src/test/java/com/hooledger/tagging/TaggingIntegrationTest.java)는 순환 방지와 동시 편집을, [LedgerIntegrationTest](../backend/src/test/java/com/hooledger/ledger/LedgerIntegrationTest.java)는 복수 태그의 집계를, [TagMigrationTest](../backend/src/test/java/com/hooledger/tagging/TagMigrationTest.java)는 기존 기록의 이전을 확인합니다. |
| FR-04 정기 거래 | [RecurringPaymentTest](../backend/src/test/java/com/hooledger/recurring/RecurringPaymentTest.java)는 월말과 윤년의 발생일을, [RecurringIntegrationTest](../backend/src/test/java/com/hooledger/recurring/RecurringIntegrationTest.java)는 일정과 태그의 저장과 조회를 확인합니다. |
| FR-05 분석 | [BalanceProjectionTest](../backend/src/test/java/com/hooledger/analytics/BalanceProjectionTest.java)는 예측식과 반올림을, [AnalyticsModuleTest](../backend/src/test/java/com/hooledger/analytics/AnalyticsModuleTest.java)는 예측이 기존 거래에 영향을 주지 않는지 확인합니다. |
| FR-06 CSV | [CsvTransactionAdapterTest](../backend/src/test/java/com/hooledger/importexport/internal/CsvTransactionAdapterTest.java)는 파일 해석과 행 오류를, [ImportExportIntegrationTest](../backend/src/test/java/com/hooledger/importexport/ImportExportIntegrationTest.java)는 중복 방지, 행별 저장과 입력 어댑터 교체를 확인합니다. |
| FR-07 태그 추천 | [TaggingIntegrationTest](../backend/src/test/java/com/hooledger/tagging/TaggingIntegrationTest.java)는 추천 이유, 계정과 유형에 따른 후보 제한, 추천 전략 교체를 확인합니다. |

## 브라우저 검사

로컬 앱을 별도 테스트용 데이터베이스로 실행한 뒤 아래 명령을 사용합니다. 테스트 중 샘플 계정과 거래가 생성됩니다. 기본 주소는 `http://localhost:8080`이며 다른 주소에서 실행하는 경우 `HOO_E2E_URL`로 지정할 수 있습니다.

```powershell
npm.cmd ci --prefix frontend
npm.cmd run build:pages --prefix frontend
npm.cmd run test:e2e --prefix frontend
```

| 검사 | 확인하는 내용 |
|---|---|
| [app.spec.ts](../frontend/tests/app.spec.ts) | 주요 기능 일곱 가지와 모바일 회원가입 및 거래 입력 |
| [income.spec.ts](../frontend/tests/income.spec.ts) | 정기 수입과 태그, 예상 잔액, 실제 거래 저장 및 언어 전환 |
| [pages.spec.ts](../frontend/tests/pages.spec.ts) | 체험 데이터의 브라우저 내 저장, 새로고침 초기화, 서버 API 요청 여부 |
