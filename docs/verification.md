# 검증 기록 및 보고서용 증거

2026년 12월 13일 · Windows x64 · Java 25로 Java 21 대상 컴파일 · Node.js 24 · 로컬 PostgreSQL 17.10 · Chrome headless. Spring 통합 테스트는 별도의 임시 PostgreSQL 14.15를 사용했다.

**최종 검증에서 백엔드 47개, 브라우저 7개가 모두 통과했다.** [실행 로그 발췌](test-results.txt) · [재현 명령](../README.md)

### 정기 수입과 유형별 태그

- [브라우저 테스트](../frontend/tests/income.spec.ts)는 [영어 기본 화면](screens/11-english.png)에서 수입 전용 태그를 만들고 내일부터 매월 123,456원을 받을 일정을 추가한다. 내일의 예상 잔액만 그만큼 오른다. 거래 기록을 누르면 수입 유형, 태그와 금액이 자동으로 채워진다. 저장한 뒤에는 현재 잔액과 월 수입도 123,456원씩 증가한다. 한국어로 바꿨다가 영어로 돌아와도 입력한 거래가 유지된다.
- 같은 시나리오를 로컬 Spring Boot 및 PostgreSQL과 Pages용 정적 빌드에서 각각 검증했다. [마이그레이션 테스트](../backend/src/test/java/com/hooledger/tagging/TagMigrationTest.java)는 기존 수입과 지출이 같은 태그를 사용할 때 연결과 부모 관계가 보존되는지 확인한다.
- [급여 테스트](../backend/src/test/java/com/hooledger/analytics/AnalyticsModuleTest.java#L36-L59)는 급여와 지출이 같은 날인 경우의 예상 잔액과 일정을 중지한 뒤의 잔액을 비교한다.

## 구조 검사

[ArchitectureTest](../backend/src/test/java/com/hooledger/ArchitectureTest.java)는 컴파일된 애플리케이션에서 아래 목록을 계산한다. 화살표는 호출 가능한 대상에 대한 실제 직접 의존이다. Identity의 세션 값 전달과 DB 외래 키는 이 Java 그래프 밖의 관계다.

```text
HW3   analytics      -> [ledger, recurring]
HW3   identity       -> []
HW3   importexport   -> [ledger]
HW3   ledger         -> [tagging]
HW3   recurring      -> []
HW3   tagging        -> []
```

**위반 실험.** `Review-Architecture.cmd demo`를 실행하면 [boundary-demo.mjs](../scripts/boundary-demo.mjs)가 tmp 아래에 소스를 복사하고 Analytics에 테스트용 필드 하나를 추가한다. 필드 타입은 Ledger의 내부 인터페이스인 TransactionRepositoryPort다. javac에서 public 타입으로 접근할 수 있어도 Modulith는 모듈이 노출하지 않은 타입으로 판정해 거부했다. 실험 스크립트는 해당 위반 메시지를 확인해야 성공한다. 정상 코드와 47개 테스트에는 실험용 필드가 포함되지 않는다.

**계층 검사.** [LayerRulesTest](../backend/src/test/java/com/hooledger/LayerRulesTest.java)의 3개 규칙은 HTTP 계층, 응용 서비스, 주요 도메인 클래스의 의존을 점검한다. 클래스 이름과 지정한 패키지에 기반한 검사다. 새 기술이나 새로운 이름의 도메인 클래스를 추가하면 검사 범위도 검토해야 한다.

## 품질 속성별 결과

| ID | 재현 조건과 관찰 결과 | 코드 |
|---|---|---|
| NFR-01 보안 | 미인증 조회 401, CSRF 누락·오래된 토큰 403. B가 A의 거래를 읽고 수정·삭제하면 404. A 일정 연결은 409, B의 거래 수 0건. CSV는 각 계정 데이터만 표시 | [SessionApiTest](../backend/src/test/java/com/hooledger/SessionApiTest.java) |
| NFR-02 사용성 | 390×844 브라우저에서 가입, 금액과 상호 입력, 기본 유형과 오늘 날짜로 저장, 로그아웃·재로그인 후 거래 확인. 필수값 4개. 다섯 탭의 가로 넘침 없음. 실제 기기·사용자 조사는 미실시 | [demo.spec.ts](../frontend/tests/demo.spec.ts) · [모바일 입력](screens/07-mobile.png) |
| NFR-03 무결성 | 잘못된 FK로 연결 INSERT 실패 후 거래와 연결이 모두 0건. 두 태그를 서로의 부모로 동시에 설정하면 1개 요청만 성공. 필터와 여러 태그가 일치해도 한 번만 합산 | [롤백](../backend/src/test/java/com/hooledger/ledger/LedgerRollbackTest.java) · [동시성](../backend/src/test/java/com/hooledger/tagging/TaggingIntegrationTest.java) · [합계](../backend/src/test/java/com/hooledger/ledger/LedgerIntegrationTest.java) |
| NFR-04 신뢰성 | 31일→2월 말일→31일과 윤년 복원. 10만 원 수입과 내일 1만 원 예정에서 조회 반복 후 실제 거래 1건. 중지하면 내일 예상 잔액 9만→10만 원. 같은 파일 재처리 추가 0건 | [일정](../backend/src/test/java/com/hooledger/recurring/RecurringPaymentTest.java) · [예측 화면 테스트](../frontend/tests/projection.spec.ts) · [중복 방지](../backend/src/test/java/com/hooledger/importexport/ImportExportIntegrationTest.java) |
| NFR-05 성능·설명 | 5,000건에서 분석 화면 전환 107 ms. 서비스 호출 최종 실행 8 ms. 화면에는 조회 종료일과 계산 근거 표시 | [화면 측정](../frontend/tests/performance.spec.ts) · [서버 측정](../backend/src/test/java/com/hooledger/analytics/AnalyticsModuleTest.java) |
| NFR-06 변경 용이성 | 테스트에서 다른 입력 어댑터와 이름 일치 추천 전략을 각각 생성자에 주입했다. 기존 LedgerService를 그대로 사용해 다른 동작을 확인했다 | [입력 포트 교체](../backend/src/test/java/com/hooledger/importexport/ImportExportIntegrationTest.java#L76) · [전략 교체](../backend/src/test/java/com/hooledger/tagging/TaggingIntegrationTest.java#L102) |

### 5,000건 측정 범위

브라우저 측정은 인증된 한 계정에 거래 5,000건과 정기결제 1건을 준비하고 가계부를 먼저 연 상태다. 분석 탭 클릭 시점부터 API 응답, React 반영, 차트 3개 및 예측표 준비 후 브라우저 프레임 두 번까지 측정했다. 로그인, 파일 입력, 초기 JS 다운로드 및 서버 기동은 제외했다. 이번 로컬 실행은 3초 목표 이내였다. 실제 모바일망이나 동시 사용 환경의 보장값으로 해석할 수 없다.

서버 측정은 별도의 5,000건으로 365일 조회와 30일 예측을 포함한 Java 서비스 호출만 측정했다. 두 측정은 데이터와 범위가 다르므로 두 값을 더하거나 빼서 다른 시간을 추정하지 않는다.

## 기능별 코드와 실행 결과

실행 결과는 자동화된 Chrome에서 실제 로컬 API와 PostgreSQL을 사용해 캡처했다. 예시 계정마다 기록이 다르므로 같은 행의 설명에 맞춰 짝지어 사용한다.

| 기능 | 관련 소스 | 결과 캡처 | 설명 포인트 |
|---|---|---|---|
| 회원 인증 | [세션 교체](../backend/src/main/java/com/hooledger/identity/internal/IdentityController.java#L42-L54) | [로그인](screens/01-login.png) | 소유자 UUID를 세션에 저장하고 새 토큰을 얻는다. 접근 차단은 별도 HTTP 테스트로 검증한다. |
| 거래 | [LedgerService.create](../backend/src/main/java/com/hooledger/ledger/LedgerService.java#L39-L46) | [모바일 입력](screens/07-mobile.png) · [거래 내역](screens/02-ledger.png) | 서로 다른 두 계정의 화면이다. 입력은 네 항목, 서버 저장은 단일 트랜잭션이다. |
| 태그 | [조상 경로 검사](../backend/src/main/java/com/hooledger/tagging/internal/TagHierarchy.java#L29-L46) · [EXISTS](../backend/src/main/java/com/hooledger/ledger/internal/TransactionFilter.java#L25-L36) | [순환 거부](screens/04-cycle.png) · [상위 검색](screens/08-filtered.png) | 식비 밑 카페를 다시 식비의 부모로 바꾸면 거부한다. 카페·공부를 붙인 거래 한 건을 식비로 찾는다. |
| 정기 거래 | [기준일 유지](../backend/src/main/java/com/hooledger/recurring/internal/RecurringPayment.java#L63-L77) | [일정 목록](screens/09-schedules.png) | 다음 날짜와 활성 상태를 표시하고 실제 입출금이 발생한 경우에만 거래 기록을 누른다. |
| 분석 | [공개 API 조합](../backend/src/main/java/com/hooledger/analytics/AnalyticsService.java#L65-L82) | [달력](screens/02-ledger.png) · [그래프와 예측](screens/05-analytics.png) | 필터를 적용한 통계와 전체 계정 잔액의 기준을 분리한다. |
| CSV | [키와 거래 동시 저장](../backend/src/main/java/com/hooledger/importexport/ImportExportService.java#L74-L82) | [재처리 화면](screens/06-csv.png) | 정상 두 행은 중복, 음수 한 행은 오류, 추가 가능 0건이다. |
| 추천 | [일치 근거 생성](../backend/src/main/java/com/hooledger/tagging/internal/MerchantKeywordStrategy.java#L32-L45) | [추천 표시](screens/03-suggestion.png) | 상호명에 스타벅스가 포함되면 기존 카페 태그를 제안한다. |
| 구조 검증 | [모듈 그래프 검사](../backend/src/test/java/com/hooledger/ArchitectureTest.java#L12-L30) · [롤백 테스트](../backend/src/test/java/com/hooledger/ledger/LedgerRollbackTest.java#L24-L44) | [실행 로그](test-results.txt) | 의존성 위반 실험과 DB 롤백 실험은 서로 다른 실패를 검증한다. |
| HW3 11쪽 재현 | [모듈 테스트](../backend/src/test/java/com/hooledger/analytics/AnalyticsModuleTest.java#L71-L95) | [내일 90,000원](screens/10-hw3.png) | 새 계정에서 수입 10만 원과 월 1만 원 일정을 등록했다. 첫 결제일은 내일이다. |

## 범위와 제한

- 상대 날짜로 만든 샘플 금액·그래프는 실행 날짜에 따라 달라진다.
- CSV는 기본 거래 5개 열만 옮긴다. 행 키는 원본 UTF-8 내용과 논리 레코드 번호에 의존한다. 편집·재정렬한 파일의 의미상 중복은 판별하지 않는다.
- 위 수치는 전체 프로젝트를 로컬에서 실행해 측정했다. 별도 GitHub Pages 데모의 성능은 포함하지 않았다. Docker Compose, 원격 API 배포, 은행 연동은 검증 범위 밖이다.
