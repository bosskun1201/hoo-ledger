# Hoo Ledger 아키텍처

제가 HW3에서 그린 구조를 실제 구현에 맞춰 정리했습니다. 처음에는 전체 모듈을 보고, 거래를 저장하거나 검색할 때 각 모듈이 어떤 일을 하는지 따라가면 됩니다.

## 1. 계정, 거래, 태그와 정기 일정

커피값 4,500원에 ‘공부’와 ‘카페’를 붙이면 거래 한 건에 연결만 두 개 생깁니다. 그래서 어느 태그로 찾아도 나오고, 전체 지출에는 4,500원만 들어갑니다. 계정과 수입·지출 유형이 맞는 데이터끼리 연결하도록 DB에 제약을 두었습니다.

[그림 1 크게 보기](figures/diagram-1.svg)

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

## 2. 한 서버 안의 여섯 모듈

분석 모듈은 Ledger에서 실제 거래를, Recurring에서 예정 내역을 읽습니다. CSV에서 가져온 내역은 Ledger의 거래 등록 기능을 그대로 사용합니다. 로그인한 사용자 ID는 세션을 통해 전달하므로 다른 모듈이 회원 테이블을 열어 볼 필요가 없습니다.

[그림 2 크게 보기](figures/diagram-2.svg)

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

## 3. 저장, CSV 입력과 추천을 나눈 이유

거래를 어떻게 저장하는지, 파일을 어떻게 읽는지, 어떤 태그를 추천하는지는 각각 바뀌는 이유가 다릅니다. 저장은 JDBC 어댑터에, CSV 해석은 입력 어댑터에, 태그 선택은 추천 전략에 맡겼습니다.

[그림 3 크게 보기](figures/diagram-3.svg)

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

## 4. 거래 한 건을 저장하는 순서

저장 요청을 받으면 서버는 세션에서 계정 ID를 꺼내고 금액·날짜와 태그를 확인합니다. 거래와 태그 연결은 같은 트랜잭션 안에서 저장하므로 태그 연결이 실패하면 거래도 함께 취소됩니다. [거래 저장 코드](../backend/src/main/java/com/hooledger/ledger/LedgerService.java#L39-L46)

[그림 4 크게 보기](figures/diagram-4.svg)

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

## 5. 상위 태그로 검색하는 순서

식비를 고르면 카페 같은 하위 태그도 검색 범위에 들어갑니다. 각 거래에 조건과 맞는 태그가 있는지만 확인하므로 여러 태그가 일치해도 결과에는 거래가 한 번 나옵니다. 삭제할 때는 거래에 연결된 행을 함께 정리합니다. [검색 조건 코드](../backend/src/main/java/com/hooledger/ledger/internal/TransactionFilter.java#L25-L36)

[그림 5 크게 보기](figures/diagram-5.svg)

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

## 6. 프로젝트 코드와 프레임워크

녹색은 제가 작성한 부분이고 회색은 사용한 기술입니다. 브라우저에서 REST 요청을 보내면 Spring Boot가 화면 요청을 받아 업무 로직을 호출합니다. 서비스에서 정한 작업 단위를 따라 JDBC로 PostgreSQL에 저장합니다.

[그림 6 크게 보기](figures/diagram-6.svg)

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
    classDef custom fill:#e1f5ed,stroke:#19745c,color:#113f33
    classDef framework fill:#edf1f6,stroke:#6c7b90,color:#23374e
    class UI,Controllers,Services,Domain,Storage custom
    class Lib,HTTP,JDBC,PG framework
```

## 7. 화면, 서버와 데이터베이스 배치

로컬에서는 JAR 하나가 브라우저에 화면과 API를 제공합니다. Windows 실행에서는 PostgreSQL이 같은 PC에서 동작하고, Compose 설정에서는 별도 컨테이너와 볼륨을 사용합니다. [공개 데모](https://bosskun1201.github.io/hoo-ledger/)는 브라우저 메모리에 예시 데이터를 담아 두며 새로고침하면 초기화됩니다.

[그림 7 크게 보기](figures/diagram-7.svg)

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

HW3 이후 달라진 점은 [구현하면서 내린 결정](design-trace.md)에 정리했습니다.
