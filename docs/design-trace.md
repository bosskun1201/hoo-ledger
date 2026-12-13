# Hoo Ledger · 요구사항에서 검증까지

설계 기준은 제안서 3~5절과 HW3 5~6절이다. 제안서의 SA Ledger라는 이름은 HW3의 Hoo Ledger로 통일했다. 아래 요구사항은 Spring Boot와 PostgreSQL을 사용하는 전체 프로젝트 기준이다. [설계도 원본 및 변경 이유](architecture.md) · [검증 기록](verification.md)

## 1. 기능과 품질 요구사항

| Use case | 역할과 책임 | 처리 정보 | 기능 요구사항 | 구조·원칙·패턴 | 비기능 요구사항과 품질 속성 |
|---|---|---|---|---|---|
| UC-01 인증 | 본인 기록만 접근 | 이메일, 암호 해시, 세션, 소유자 UUID | FR-01 가입·로그인·로그아웃 | Client–Server, Controller, SRP | NFR-01 보안. 다른 계정의 거래 ID로 읽기·수정·삭제 및 내보내기 불가 |
| UC-02 거래 | 실제 수입·지출을 확정 | 유형, 금액, 날짜, 상호명, 선택 메모·태그·일정 | FR-02 CRUD, 필수값 확인 | Layered, Repository, Information Expert | NFR-02 사용성. 필수 4개와 입력 검증. NFR-03 무결성. 실패 후 부분 저장 0건 |
| UC-03 태그 | 수입·지출별 계층 관리와 다중 연결 | 유형, 이름, 색, 부모 ID, 거래·태그 쌍 | FR-03 부모 변경, 연결·해제, 하위 검색 | 자기 연관, High Cohesion, 트랜잭션 잠금 | NFR-03 정확성. 중복, 순환, 다른 소유자·유형 참조 거부 |
| UC-04 정기 수입·지출 | 실제 거래와 일정 분리 | 유형, 태그, 이름, 금액, 월·년, 기준일, 시작일, 활성 상태 | FR-04 등록·수정·중지·재개·예정 계산 | Information Expert, 주입된 Clock | NFR-04 신뢰성. 같은 기간 재조회 시 추가 저장 0건, 말일·윤년 복원 |
| UC-05 분석 | 조건별 집계와 계정 잔액 예측 | 기간, 상호명, 태그, 과거 비정기 지출, 예정 수입·지출 | FR-05 달력, 검색, 월별·유형별 태그 집계, 잔액 | 조회 서비스, 조건 객체, 읽기 전용 트랜잭션 | NFR-05 성능·이해 용이성. 5,000건에서 분석 화면 3초 이내 목표, 계산 근거 표시 |
| UC-06 CSV | 외부 거래 이동 | UTF-8 텍스트, 열 매핑, 행 해시, 오류 | FR-06 미리보기, 확정, 내보내기 | Ports and Adapters, DIP | NFR-01·04·06. 소유자별 출력, 동일 파일 재처리 추가 0건, 입력 어댑터 교체 |
| UC-07 추천 | 상호명으로 기존 태그 제안 | 상호명, 현재 계정의 같은 유형 태그, 키워드, 이유 | FR-07 이유 표시와 선택 적용 | Strategy, OCP | NFR-06 변경 용이성. 추천 전략 교체 시 Ledger 코드 변경 0건 |

## 2. 세 가지 아키텍처 스타일과 적용 범위

| 스타일 | 이 프로젝트에서 답할 질문 | 구현 지점 | 선택 이유와 비용 |
|---|---|---|---|
| Client–Server | 누가 거래의 소유자를 결정하는가 | React의 [api.ts](../frontend/src/api.ts) → REST → [WebConfig](../backend/src/main/java/com/hooledger/WebConfig.java)와 기능별 컨트롤러 | 서버가 로그인과 데이터 권한을 일관되게 검사한다. 세션·CSRF 갱신과 네트워크 왕복이 생긴다. |
| Layered | 규칙, 저장, HTTP 처리를 어디에 두는가 | LedgerController → LedgerService → LedgerTransaction과 TransactionRepositoryPort. JdbcTransactionAdapter가 포트를 구현한다. | 규칙을 DB 없이 시험할 수 있다. 작은 입력도 여러 파일을 따라가야 한다. |
| Modular Monolith | 무엇을 함께 배포하고 무엇을 나눠 수정하는가 | 단일 JAR, 여섯 기능별 패키지, 모듈별 package-info.java와 내부 구현 | 한 트랜잭션으로 거래와 태그를 묶을 수 있다. 변경 시 전체 서버를 다시 배포하고 공용 DB 제약 변경을 조율한다. |

**Hexagonal의 적용 범위.** 거래 저장·외부 입력 경계에 Ports and Adapters를 적용했다. `LedgerService`가 의존하는 타입은 `TransactionRepositoryPort`이고, PostgreSQL용 어댑터가 이 계약을 구현한다. 외부 파일은 `TransactionSourcePort`로 들어온다. 추천은 별도의 Strategy로 교체한다. 인증과 중복 키 저장은 구체적인 내부 저장소를 사용한다. 전체 시스템에 모든 포트가 존재한다고 가정하지 않는다.

**모듈 경계**는 [ArchitectureTest](../backend/src/test/java/com/hooledger/ArchitectureTest.java)로 검사한다. 여섯 모듈의 직접 Java 의존은 Analytics → Ledger, Analytics → Recurring, Ledger → Tagging, ImportExport → Ledger 네 개다. Identity는 세션을 통해 사용자 ID를 전달한다. [LayerRulesTest](../backend/src/test/java/com/hooledger/LayerRulesTest.java)는 모듈 안의 계층을 검사한다.

**공유 DB의 참조 규칙**은 PostgreSQL에서 따로 확인한다. [V1](../backend/src/main/resources/db/migration/V1__ledger.sql)의 소유자 제약에 [V2](../backend/src/main/resources/db/migration/V2__tag_types.sql)가 태그 유형을 추가하고 [V3](../backend/src/main/resources/db/migration/V3__recurring_income.sql)가 일정에도 적용한다. [기존 태그 이전 테스트](../backend/src/test/java/com/hooledger/tagging/TagMigrationTest.java)는 두 유형에 쓰이던 태그를 분리한 뒤 기존 거래의 연결을 확인한다. [일정 통합 테스트](../backend/src/test/java/com/hooledger/recurring/RecurringIntegrationTest.java)는 급여 일정에 다른 계정의 태그나 지출 태그를 연결하면 저장이 실패하는지 확인한다.

## 3. 클래스별 책임과 설계 전술

경로의 기준은 [com.hooledger](../backend/src/main/java/com/hooledger)이다. 표에서 FR과 NFR은 위 요구사항 번호를 사용한다. 같은 책임의 단순 전달 객체와 그 구현체는 함께 읽는다.

| 클래스 및 계약 | 역할 | 핵심 정보 | FR | 설계 원칙·구현 전술 | NFR·확인할 품질 |
|---|---|---|---|---|---|
| HooLedgerApplication, WebConfig, ApiErrors | 시간·세션 검사·실패 응답 구성 | 서울 시계, 허용 출처, 오류 유형 | 01~07 | 조립 지점, 공통 필터, 예외 응답 변환 | 01·04 소유자 확인과 기준일 일치 |
| IdentityController, WebSession | 인증 요청과 세션 교체 | Credentials, Status, owner | 01 | GRASP Controller, Session 구현 | 01 이전 세션 폐기와 새 CSRF 토큰 |
| UserAccount, UserAccountRepository | 계정 식별·조회 | id, email, passwordHash | 01 | SRP, 이메일 유일 제약, 응답 DTO 분리 | 01 인증 비밀 출력 차단 |
| IdentityService | 로그인 판단과 세션 전환 지시 | Member, Session, PasswordEncoder | 01 | BCrypt 검증, 웹 세션 추상화 | 01 가입·인증과 가계부 규칙 분리 |
| LedgerController, TransactionCommand | HTTP 입력을 거래 명령으로 전달 | 세션 owner, 네 필수값, 선택값 | 02·03 | Controller. 요청 본문에 owner 필드가 없다 | 01·02 요청자와 입력값 구분 |
| LedgerTransaction | 확정 거래 생성과 수정 | id, ownerId, type, amount, occurredOn, merchant, note, recurringPaymentId, tagIds | 02~05 | Information Expert. 양의 정수 원, 미래일 금지 | 03 등록·수정·CSV에서 동일 검증 |
| LedgerService | 거래·연결의 저장 단위와 조회 범위 조정 | 저장 포트, TaggingService, Clock | 02~06 | 트랜잭션 경계, 공개 모듈 API | 01·03 태그 실패 시 전체 롤백 |
| TransactionRepositoryPort, JdbcTransactionAdapter | 거래 저장·조회와 SQL 집계 | owner, 거래, 조회 조건 | 02·03·05 | DIP, Repository, Adapter, 일괄 INSERT | 03·05·06 저장 방법 분리, 페이지 조회 |
| TransactionTag | 다대다 연결 | ownerId, transactionId, tagId, type | 03 | 거래·태그 쌍 PK, 소유자·유형 복합 FK, 삭제 연쇄 | 01·03 중복 및 교차 계정·유형 연결 거부 |
| SearchCriteria, TransactionFilter | 공통 검색 조건 구성 | 기간·상호·태그, 바인드 변수 | 03·05·06 | EXISTS로 태그 일치 여부만 검사 | 03·05 여러 태그가 일치해도 총액 1회 |
| TransactionPage, DailyTotal, TagTotal | 페이징과 집계 결과 전달 | items, total, date, income, expense, tagId, amount | 05 | 조회 DTO 분리 | 05 집계용 전체 거래 전송 방지 |
| TagController, TaggingService | 계층 편집, 연결 검증, 추천 요청 | Command, View, owner, 후보 태그 | 03·07 | 트리 변경 전 소유자별 트랜잭션 잠금 | 03·06 동시 변경과 추천 변경 분리 |
| Tag, TagHierarchy | 단일 태그 규칙과 트리 규칙 분리 | type, name, color, parentId, 방문 집합, 자식 목록 | 03 | 자기 연관, 조상 순회, 자손 탐색 | 03 유형 간 부모 연결, 간접 순환 및 부모 선삭제 방지 |
| TagRepository, JdbcTagRepository | 태그 조회와 변경 직렬화 | owner_id, 태그 행 | 03 | PostgreSQL advisory transaction lock | 03 두 요청이 서로를 부모로 지정해도 하나만 성공 |
| TagSuggestionStrategy, MerchantKeywordStrategy, Suggestion | 상호와 키워드 비교 | 후보 태그, 규칙, tagId, reason | 07 | OCP, Strategy, 생성자 주입 | 06 추천 방식 교체와 근거 표시 |
| RecurringController, RecurringService | 등록·수정·중지와 예정일 조회 | Command, View, 활성 여부, 조회 구간 | 04·05 | Controller, 공개 조회 API | 04 계산한 일정을 거래로 저장하지 않음 |
| RecurringPayment, BillingCycle, Occurrence | 월간·연간 수입과 지출의 발생일 계산 | type, tagIds, anchorDay, startDate, 월 간격, 일정 ID, 예정일 | 04·05 | Information Expert, 유형 고정과 원래 기준일 보존 | 04 1월 31일 → 2월 말일 → 3월 31일 |
| RecurringRepository, JdbcRecurringRepository | 일정과 태그 연결 저장 | owner, type, next_date, active, recurring_payment_tags | 03·04 | 수정 시 행 잠금, 일정·태그 연결 일괄 저장 | 01·04 일정 변경과 중지 후에도 과거 거래 유지 |
| AnalyticsController, AnalyticsService | 달력·그래프·예상 잔액 통합 | Dashboard, MonthlyTotal, 조건, 일정 | 05 | 공개 API 조합, REPEATABLE_READ | 05 집계 시점 일치, 필터와 전체 잔액 구분 |
| BalanceProjection, Point | 일별 예상 잔액 계산 | 완료 월 이력, scheduledIncome, scheduledExpense, 누적 비정기 지출 | 05 | 순수 계산, 누적값 원 단위 반올림 | 04·05 같은 날 급여와 청구액을 별도 집계 |
| ImportExportController, ImportExportService | 행별 미리보기·확정·출력 | Upload, Row, Status, Result | 06 | 공개 Ledger API, 행 단위 REQUIRES_NEW | 04 올바른 행은 저장하고 실패한 행만 취소 |
| TransactionSourcePort, CsvTransactionAdapter | 외부 행을 거래 후보로 변환 | Batch, Candidate, 열 매핑, 파일 해시 | 06 | DIP, Adapter, CSV 구문 분석 격리 | 04·06 같은 파일의 같은 레코드에 같은 키 |
| ImportedRowRepository, CsvWriter | 중복 키 점유 및 출력 | owner_id, row_hash, 기본 5열 | 06 | 유일 키, ON CONFLICT, 수식 시작 문자 처리 | 01·04·06 계정별 재처리 차단 |

## 4. 변경 용이성과 설계 부채

- **후속 입력 방식**은 TransactionSourcePort 구현을 추가한 뒤 주입 구성을 선택한다. 교체 테스트는 다른 구현을 직접 주입한다. 화면에서 연결할 은행을 선택하는 기능은 없다.
- **수입과 지출**은 양의 정수 금액과 유형을 따로 저장한다. [태그별 집계](../backend/src/test/java/com/hooledger/ledger/LedgerIntegrationTest.java)는 각 태그에 거래 금액 전부를 반영하고, 일별·월별 합계는 실제 거래를 한 번씩만 센다.
- **예상 잔액**은 [현재 잔액에 예정 수입을 더하고 예정 지출과 예상 비정기 지출을 뺀 값](../backend/src/main/java/com/hooledger/analytics/BalanceProjection.java)이다. [급여 시나리오 테스트](../backend/src/test/java/com/hooledger/analytics/AnalyticsModuleTest.java)처럼 일정을 조회해도 거래가 새로 생기지 않는다. 실제 입금·출금은 사용자가 기록한다.
- **공유 스키마**는 소유자 일치와 원자적 변경을 단순하게 만든다. 나중에 DB를 서비스별로 나누면 복합 외래 키와 트랜잭션을 대신할 일관성 정책이 필요하다.
- **보관과 배포**는 로컬 학습·시연 조건이다. 세션은 서버 재시작 시 종료된다. 샘플 계정과 테스트 데이터는 해당 로컬 DB에 남는다. 운영 서비스의 계정 복구·정리·백업은 구현 범위 밖이다.

[HW3 대비 변경표와 UML 원본](architecture.md) · [컴포넌트 구성도](figures/diagram-6.svg) · [배치도](figures/diagram-7.svg)
