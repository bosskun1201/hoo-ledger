# Hoo Ledger 설계도

HW3의 네 그림을 구현에 맞게 갱신한 Mermaid 원본이다. 그림 1~3은 클래스와 의존 관계, 그림 4와 5는 한 거래가 처리되는 순서, 그림 6과 7은 구성과 배치를 보여 준다.

브라우저에서 [도메인](figures/diagram-1.svg), [응용 서비스](figures/diagram-2.svg), [포트와 전략](figures/diagram-3.svg), [거래 저장](figures/diagram-4.svg), [조회·삭제](figures/diagram-5.svg), [시스템 구성](figures/diagram-6.svg), [배치](figures/diagram-7.svg) 그림을 개별적으로 확대할 수 있다.

## 그림 1. 계정, 거래, 태그와 정기 수입·지출 · FR-01~04

```mermaid
classDiagram
    direction LR
    class UserAccount {
        UUID id
        String email
        String passwordHash
    }
    class LedgerTransaction {
        UUID id
        UUID ownerId
        String type
        BigDecimal amount
        LocalDate occurredOn
        String merchant
        String note
        UUID recurringPaymentId
        List~UUID~ tagIds
        create(owner, command, today)
        revise(changes, today)
        validate(command, today)
    }
    class Tag {
        UUID id
        UUID ownerId
        String type
        String name
        String color
        UUID parentId
        +rename(newName, newColor)
        +reparent(newParent)
    }
    class TransactionTag {
        UUID ownerId
        UUID transactionId
        UUID tagId
        String type
    }
    class RecurringPayment {
        UUID id
        UUID ownerId
        String type
        List~UUID~ tagIds
        String name
        BigDecimal amount
        BillingCycle cycle
        int anchorDay
        LocalDate startDate
        boolean active
        +pause()
        +nextDate(from)
        +datesUntil(from, to)
    }
    UserAccount "1" -- "0..*" LedgerTransaction : 소유
    UserAccount "1" -- "0..*" Tag : 소유
    UserAccount "1" -- "0..*" RecurringPayment : 소유
    LedgerTransaction "1" -- "0..*" TransactionTag : 거래
    Tag "1" -- "0..*" TransactionTag : 태그
    Tag "0..*" --> "0..1" Tag : parentId
    RecurringPayment "0..*" -- "0..*" Tag : recurring_payment_tags
    LedgerTransaction "0..*" --> "0..1" RecurringPayment : recurringPaymentId
```

선은 데이터의 관계를 나타낸다. [LedgerTransaction](../backend/src/main/java/com/hooledger/ledger/LedgerTransaction.java)은 실제 거래에 연결된 일정의 UUID를 보관한다. 금액은 항상 양수이고 `type`이 수입(`INCOME`)과 지출(`EXPENSE`)을 구분한다.

| 스키마 변경 | 보장하는 규칙 |
|---|---|
| [V1 기본 원장](../backend/src/main/resources/db/migration/V1__ledger.sql) | 소유자 ID를 외래 키에 포함해 다른 계정의 데이터 연결을 막는다. |
| [V2 태그 분리](../backend/src/main/resources/db/migration/V2__tag_types.sql) | 기존에 양쪽에서 쓰던 태그는 수입용 사본을 만든다. 부모와 자식, 거래와 태그의 소유자와 유형이 일치해야 한다. |
| [V3 정기 수입](../backend/src/main/resources/db/migration/V3__recurring_income.sql) | 기존 일정은 지출로 유지한다. 일정과 태그, 실제 거래와 일정도 같은 소유자·유형끼리 연결한다. 일정의 태그를 바꿔도 과거 거래의 태그는 유지된다. |

- 커피 4,500원에 **‘카페’와 ‘친구’ 두 태그**를 붙이면 거래 1행과 [TransactionTag](../backend/src/main/java/com/hooledger/ledger/internal/TransactionTag.java) 2행이 생긴다. 지출 총액은 4,500원이고, 두 태그의 통계에는 각각 4,500원이 잡힌다.
- [Tag](../backend/src/main/java/com/hooledger/tagging/internal/Tag.java)는 자기 자신을 부모로 지정하는 요청을 막는다. [TagHierarchy.checkParent](../backend/src/main/java/com/hooledger/tagging/internal/TagHierarchy.java)는 조상 경로를 따라가 **여러 단계에 걸친 순환**도 막는다.
- [RecurringPayment](../backend/src/main/java/com/hooledger/recurring/internal/RecurringPayment.java)는 월간·연간 급여와 구독료에 같은 날짜 규칙을 적용한다. **매월 31일 급여**는 평년 2월 28일, 3월 31일로 계산한다. [일정 통합 테스트](../backend/src/test/java/com/hooledger/recurring/RecurringIntegrationTest.java)는 발생일에 수입 태그가 유지되고 지출 태그 연결이 거부되는지 확인한다.

## 그림 2. 여섯 응용 서비스의 호출 방향 · FR-01~07

```mermaid
classDiagram
    direction TB
    class IdentityService {
        +register(email, password, session)
        +login(email, password, session)
        +logout(session)
    }
    class UserAccountRepository
    class LedgerService {
        +create(owner, command)
        +get(owner, id)
        +update(owner, id, command)
        +delete(owner, id)
        +search(owner, criteria, page, size)
        +totals(owner, criteria)
        +tagTotals(owner, criteria)
        +balance(owner)
        +irregularExpenses(owner, from, to)
    }
    class TaggingService {
        +createTag(owner, command)
        +update(owner, id, command)
        +deleteTag(owner, id)
        +verifyTags(owner, tagIds, transactionType)
        +expand(owner, tagIds)
        +suggest(owner, merchant, type)
    }
    class RecurringService {
        +schedule(owner, command)
        +update(owner, id, command)
        +pause(owner, id)
        +upcoming(owner, from, to)
    }
    class AnalyticsService {
        +dashboard(owner, criteria, projectUntil)
        -projectBalance(owner, today, until, current, upcoming)
    }
    class BalanceProjection {
        int historyMonths
        BigDecimal monthlyAverage
        BigDecimal scheduledIncome
        BigDecimal scheduledExpense
        BigDecimal irregularExpense
        calculate(today, until, currentBalance, history, incomeByDay, expenseByDay)
        projectedBalance()
    }
    class ImportExportService {
        +preview(owner, upload)
        +commit(owner, upload)
        +exportCsv(owner, criteria)
    }
    IdentityService --> UserAccountRepository : 회원 조회와 저장
    ImportExportService --> LedgerService : 거래 검증과 등록 및 조회
    AnalyticsService --> LedgerService : 실제 거래 집계
    AnalyticsService --> RecurringService : 미래 일정
    AnalyticsService ..> BalanceProjection : 예상 잔액 계산
    LedgerService --> TaggingService : 소유자·유형 검증과 하위 태그 확장
```

화살표는 호출자에서 대상 코드로 향한다. [IdentityController.WebSession](../backend/src/main/java/com/hooledger/identity/internal/IdentityController.java)은 세션에 사용자 ID를 담고, 각 컨트롤러가 `@SessionAttribute("owner")`로 꺼낸다. 그래서 Ledger에서 Identity의 회원 저장소를 호출하는 선이 없다.

[Analytics](../backend/src/main/java/com/hooledger/analytics/package-info.java)는 Ledger와 Recurring을, [Ledger](../backend/src/main/java/com/hooledger/ledger/package-info.java)는 Tagging을, [ImportExport](../backend/src/main/java/com/hooledger/importexport/package-info.java)는 Ledger를 호출한다. [Recurring](../backend/src/main/java/com/hooledger/recurring/package-info.java)은 다른 모듈의 Java 코드를 참조하지 않는다. 일정과 태그 연결은 [전용 저장소](../backend/src/main/java/com/hooledger/recurring/internal/JdbcRecurringRepository.java)가 한 트랜잭션에서 저장하고 DB가 복합 외래 키로 검사한다.

[AnalyticsService.dashboard](../backend/src/main/java/com/hooledger/analytics/AnalyticsService.java)는 같은 DB 스냅샷에서 두 서비스의 공개 연산을 호출한다. 기간·상호명·태그 필터는 수입·지출 통계에 적용하고, 잔액은 계정 전체를 기준으로 계산한다.

**예상 잔액 = 현재 잔액 + 예정 수입 − 예정 지출 − 예상 비정기 지출**이다. 내일부터 기준일까지의 일정을 반영한다. [AnalyticsModuleTest](../backend/src/test/java/com/hooledger/analytics/AnalyticsModuleTest.java)에서 현재 잔액 50만 원에 다음 급여 50만 원과 같은 날 청구될 5만 원을 반영하면 95만 원이다. 급여 일정을 중지하면 45만 원이 된다. 두 경우 모두 실제 거래는 1건으로 유지된다.

## 그림 3. 저장 포트, 입력 어댑터, 추천 전략 · FR-02·06·07

```mermaid
classDiagram
    direction TB
    class TransactionRepositoryPort {
        <<interface>>
        +insert(entry)
        +find(owner, id)
        +update(entry)
        +delete(owner, id)
        +search(owner, criteria, page, size)
    }
    class TransactionSourcePort {
        <<interface>>
        +read(content, mapping)
    }
    class TagSuggestionStrategy {
        <<interface>>
        +suggest(merchant, candidates)
    }
    LedgerService --> TransactionRepositoryPort
    JdbcTransactionAdapter ..|> TransactionRepositoryPort
    ImportExportService --> TransactionSourcePort
    CsvTransactionAdapter ..|> TransactionSourcePort
    TaggingService --> TagSuggestionStrategy
    MerchantKeywordStrategy ..|> TagSuggestionStrategy
```

실선은 서비스가 사용하는 계약이고 점선의 빈 삼각형은 구현체가 따르는 인터페이스다. 위 세 계약은 각 모듈의 `internal`에 있다. 다른 모듈은 서비스 API를 사용한다.

| 변경할 부분 | 구현 위치 | 기존 동작을 지키는 방법 |
|---|---|---|
| 거래를 저장하는 SQL | [JdbcTransactionAdapter](../backend/src/main/java/com/hooledger/ledger/internal/JdbcTransactionAdapter.java) | [TransactionRepositoryPort](../backend/src/main/java/com/hooledger/ledger/internal/TransactionRepositoryPort.java)가 소유자와 거래를 전달한다. 거래 도메인은 JDBC를 호출하지 않는다. |
| 외부 파일 형식 | [CsvTransactionAdapter](../backend/src/main/java/com/hooledger/importexport/internal/CsvTransactionAdapter.java) | 파일 해시와 레코드 번호로 행의 키를 만든다. [ImportExportService.saveOne](../backend/src/main/java/com/hooledger/importexport/ImportExportService.java)은 소유자별 중복 키 기록과 거래 등록을 한 행씩 묶어 처리한다. |
| 추천 규칙 | [MerchantKeywordStrategy](../backend/src/main/java/com/hooledger/tagging/internal/MerchantKeywordStrategy.java) | [TaggingService.suggest](../backend/src/main/java/com/hooledger/tagging/TaggingService.java)가 소유자와 거래 유형에 맞는 후보만 전략에 넘긴다. 사용자가 고른 태그만 저장한다. |

## 그림 4. 여러 태그를 붙인 거래 등록·수정 · FR-02·03

```mermaid
sequenceDiagram
    autonumber
    participant UI as React
    participant C as LedgerController
    participant L as LedgerService
    participant T as TaggingService
    participant A as JdbcTransactionAdapter
    participant DB as PostgreSQL
    Note over UI,C: 로그인한 세션과 변경 요청의 CSRF 토큰 확인
    alt 거래 등록
        UI->>C: POST /api/transactions
        C->>L: create(owner, command)
        L->>L: LedgerTransaction.create
    else 거래 수정
        UI->>C: PUT /api/transactions/{id}
        C->>L: update(owner, id, command)
        L->>A: find(owner, id)
        A->>DB: 소유자와 거래 ID로 조회
        A-->>L: 기존 거래
        L->>L: LedgerTransaction.revise
    end
    L->>T: verifyTags(owner, tagIds, transactionType)
    T-->>L: 소유자·유형 일치 및 중복 검증 완료
    L->>A: insert 또는 update
    A->>DB: 거래 저장
    opt 수정인 경우
        A->>DB: 기존 태그 연결 해제
    end
    A->>DB: transaction_tags 일괄 저장
    alt 모두 성공
        A-->>L: 저장 완료
        Note over L,DB: Spring이 트랜잭션 커밋
        L-->>C: 저장한 거래
        C-->>UI: 등록 201 또는 수정 200
        UI->>UI: 목록과 대시보드 다시 조회
    else 연결 저장 실패
        DB-->>A: 제약 위반
        A-->>L: 예외 전파
        Note over L,DB: 거래와 태그 변경을 함께 롤백
        L-->>C: 제약 위반 예외
        C-->>UI: ApiErrors가 409 응답으로 변환
    end
```

[LedgerController](../backend/src/main/java/com/hooledger/ledger/internal/LedgerController.java)에서 `owner`의 출처를 먼저 확인한다. [LedgerService](../backend/src/main/java/com/hooledger/ledger/LedgerService.java)의 `@Transactional`은 검증부터 어댑터 호출까지 감싼다. [LedgerRollbackTest](../backend/src/test/java/com/hooledger/ledger/LedgerRollbackTest.java)는 새 거래의 태그 연결 저장을 강제로 실패시킨 뒤 거래와 연결이 모두 0건인지 확인한다.

## 그림 5. 거래 조회·검색·삭제 · FR-02·03·05

```mermaid
sequenceDiagram
    participant UI as React
    participant C as LedgerController
    participant L as LedgerService
    participant T as TaggingService
    participant A as JdbcTransactionAdapter
    alt 개별 거래
        UI->>C: GET /api/transactions/{id}
        C->>L: get(owner, id)
        L->>A: find(owner, id)
        C-->>UI: 거래 또는 404
    else 목록과 검색
        UI->>C: GET /api/transactions
        C->>L: search(owner, criteria, page, size)
        opt 태그 필터가 있는 경우
            L->>T: expand(owner, tagIds)
            T-->>L: 선택한 태그와 모든 자손 ID의 합집합
        end
        L->>A: search(owner, expandedCriteria, page, size)
        A-->>L: TransactionPage
        C-->>UI: 결과 목록과 전체 건수
    else 거래 삭제
        UI->>C: DELETE /api/transactions/{id}
        C->>L: delete(owner, id)
        L->>A: delete(owner, id)
        A-->>L: 삭제된 행이 있는지 반환
        C-->>UI: 삭제 성공 204 또는 404
    end
```

[TransactionFilter.of](../backend/src/main/java/com/hooledger/ledger/internal/TransactionFilter.java)는 소유자 조건을 항상 적용하고 태그를 `EXISTS`로 검사한다. ‘식비’ 아래의 ‘카페’와 ‘간식’이 모두 붙은 거래도 ‘식비’ 검색 결과에 한 번만 나온다. 거래 삭제 시 DB가 연결 행을 함께 지우고 태그 자체는 남긴다.

## 그림 6. 시스템 구성과 프레임워크 경계

녹색은 프로젝트 코드와 산출물, 회색은 기존 기술이다. 외부 요청은 REST로 들어오고, 서버 내부에서는 Java 메서드를 호출한다. [ArchitectureTest](../backend/src/test/java/com/hooledger/ArchitectureTest.java)는 Spring Modulith의 `verify()`를 실행하고 여섯 모듈과 네 개의 직접 의존이 HW3의 설계와 일치하는지 검사한다.

```mermaid
flowchart TB
    subgraph Client["휴대전화 또는 PC 브라우저"]
        UI["입력 폼 · 달력 · 검색 · 그래프"]
        Lib["React · TypeScript · Chart.js"]
        UI -.-> Lib
    end
    subgraph Server["Hoo Ledger API · JVM 한 개"]
        HTTP["Spring Security · Spring MVC"]
        Controllers["기능별 REST 컨트롤러"]
        Services["Identity · Ledger · Tagging<br/>Recurring · Analytics · ImportExport"]
        Domain["거래 검증 · 태그 계층 · 예정일 · 잔액 계산"]
        Storage["모듈별 저장소와 JDBC 어댑터"]
        JDBC["Spring 트랜잭션 관리 · Spring JDBC"]
        HTTP --> Controllers --> Services
        Services --> Domain
        Services --> Storage --> JDBC
    end
    UI -->|REST · JSON| HTTP
    JDBC -->|JDBC| PG[("PostgreSQL")]
    Verify["Spring Modulith · 구조 테스트"] -.->|테스트 시 의존 검사| Services
    classDef custom fill:#e1f5ed,stroke:#19745c,color:#113f33
    classDef framework fill:#edf1f6,stroke:#6c7b90,color:#23374e
    class UI,Controllers,Services,Domain,Storage custom
    class Lib,HTTP,JDBC,PG,Verify framework
```

## 그림 7. 배치와 실행 단위

[Dockerfile](../Dockerfile)과 [Compose 설정](../compose.yaml)에 정의된 개발 배치다. 녹색은 프로젝트가 배포하는 번들·JAR·스키마, 회색은 실행 환경과 저장 장치다.

```mermaid
flowchart TB
    subgraph Device["개발 PC · 브라우저 환경"]
        Browser["웹 브라우저"]
        SPA["실행 중인 React 앱"]
        Browser --> SPA
    end
    subgraph Host["개발 호스트 · Docker Compose"]
        subgraph API["app 컨테이너 · JVM 21"]
            Boot["Spring Boot 내장 웹 서버"]
            Jar["hoo-ledger.jar"]
            Static["JAR 내부 정적 번들<br/>HTML · CSS · JavaScript"]
            Boot --> Jar
            Jar --> Static
        end
        subgraph DB["db 컨테이너"]
            Postgres["PostgreSQL 17"]
            Schema["Hoo Ledger 테이블 · 제약 · 인덱스"]
            Postgres --> Schema
        end
        Volume[("ledger-data 볼륨")]
        Postgres --> Volume
        Jar -->|내부망 JDBC · 5432| Postgres
    end
    Browser -->|정적 리소스 요청 · HTTP 8080| Boot
    SPA -->|동일 출처 REST 요청| Boot
    classDef custom fill:#e1f5ed,stroke:#19745c,color:#113f33
    classDef platform fill:#edf1f6,stroke:#6c7b90,color:#23374e
    class SPA,Jar,Static,Schema custom
    class Browser,Boot,Postgres,Volume platform
```

| 실행 방식 | 브라우저에서 접속하는 주소 | API가 접속하는 DB | 데이터 위치 |
|---|---|---|---|
| [Windows 로컬 실행](../scripts/local.mjs) · [PostgreSQL 준비](../scripts/postgres.mjs) | `http://localhost:8080` | `127.0.0.1:55432` | `.local/data17` |
| Docker Compose | `http://localhost:8080` | 내부망 `db:5432` | `ledger-data` 볼륨 |

두 방식 모두 JAR 하나가 화면과 API를 제공한다. 브라우저는 DB에 직접 접속하지 않는다. 기본 설정은 개발 PC에서만 접속할 수 있다. 모바일 화면은 브라우저에서 기기 너비를 바꿔 시연한다.

정적 화면과 API를 분리하려면 `VITE_API_ORIGIN`으로 화면의 API 주소를, `HOO_WEB_ORIGIN`으로 [서버가 허용하는 화면 출처](../backend/src/main/java/com/hooledger/WebConfig.java)를 설정한다.

### 공개 데모의 경계

[GitHub Pages](https://bosskun1201.github.io/hoo-ledger/)에는 정적 번들만 배포한다. 별도 빌드 모드에서 [api.ts](../frontend/src/api.ts)가 브라우저 메모리 기반 [데모 어댑터](../frontend/src/pages/adapter.ts)를 선택한다. 화면과 예시 입력을 재사용하고 [예측 계산](../frontend/src/pages/calculations.ts)과 CSV 처리는 브라우저 안에서 실행한다. 새로고침하면 초기 데이터로 돌아간다. 위 UML의 Java 모듈과 인증, 소유권, 동시성 및 DB 트랜잭션은 전체 프로젝트를 실행할 때 검증한다.

## HW3에서 달라진 설계

| HW3 설계안 | 구현 | 이유와 확인 지점 |
|---|---|---|
| 태그의 이름 변경과 부모 변경을 각각 서비스로 호출 | `TaggingService.update`가 `Tag.rename`과 `Tag.reparent`를 함께 호출 | [lockAndRead](../backend/src/main/java/com/hooledger/tagging/TaggingService.java)로 소유자별 잠금을 잡은 뒤 부모 경로를 확인하고 한 번에 저장한다. |
| 정기 지출 중심의 일정과 공용 태그 | 수입·지출별 태그 트리와 월간·연간 일정 | 급여와 구독료에 날짜 계산을 재사용한다. [태그 테스트](../backend/src/test/java/com/hooledger/tagging/TaggingIntegrationTest.java)에서 이름이 같아도 추천과 부모 연결이 각 유형 안에서만 이뤄지는지 확인한다. |
| 정기결제의 `nextDate`를 상태로 표현 | `startDate`와 `anchorDay`를 보존하고 조회 시 `nextDate(from)` 계산 | [JdbcRecurringRepository](../backend/src/main/java/com/hooledger/recurring/internal/JdbcRecurringRepository.java)는 `next_date` 열에 최초 기준 날짜를 보관한다. 2월의 짧은 말일 때문에 3월 기준일이 바뀌는 문제를 피한다. |
| `AnalyticsService.projectBalance`에 잔액 계산을 배치 | 서비스가 데이터를 모으고 [BalanceProjection.calculate](../backend/src/main/java/com/hooledger/analytics/BalanceProjection.java)가 계산 | 지난 최대 3개 완료 월의 평균을 월별 일수에 따라 배분한다. [단위 테스트](../backend/src/test/java/com/hooledger/analytics/BalanceProjectionTest.java)에서 윤년과 누적 원 단위 반올림을 DB 없이 재현한다. |
| 선택 기능으로 제안한 CSV와 규칙 기반 태그 추천 | 그림 3의 입력 어댑터와 추천 전략으로 구현 | 외부 입력과 추천을 바꿔도 거래 규칙을 그대로 사용한다. 실제 은행 연동은 향후 범위다. |
| 제안서의 거래 변경 이벤트, HW3의 저장 후 재조회 | 저장 후 공개 조회 API로 갱신 | 분석 캐시와 이벤트 구독은 두지 않았다. 화면이 갱신될 때 실제 기록과 일정을 다시 읽는다. |
| 정적 호스팅과 API 호스트 분리 | 기본 실행은 하나의 JAR로 화면과 API 제공 | 시연 시 동일 출처에서 로그인과 API 호출을 확인할 수 있다. 별도 화면 호스팅은 설정으로 분리할 수 있다. |
