# Hoo Ledger

거래 한 건을 여러 태그로 분류하고, 달력과 그래프에서 지출과 예상 잔액을 확인하는 개인용 웹 가계부입니다. 제안서의 SA Ledger와 HW3의 Hoo Ledger를 바탕으로 구현했습니다.

**[GitHub Pages 데모 열기](https://bosskun1201.github.io/hoo-ledger/)** · 가입 없이 가상 데이터로 거래를 추가하고 태그로 검색하거나, 정기결제를 중지해 예상 잔액의 변화를 확인할 수 있습니다.

| 실행 환경 | 데이터와 계정 | 사용 목적 |
|---|---|---|
| GitHub Pages | 브라우저 메모리에서만 동작하며 새로고침하면 초기화됩니다. 로그인과 서버 저장은 없습니다. | 입력, 검색, 달력, 분석, 태그, 정기결제, CSV 체험 |
| 전체 프로젝트 | Spring Boot REST API, 세션 인증, PostgreSQL 저장 | 실제 모듈 경계, 소유권, 트랜잭션, 통합 테스트 확인 |

![Hoo Ledger의 월별 달력과 거래 내역](docs/screens/02-ledger.png)

| 목적 | 자료 |
|---|---|
| 모듈·도메인·호출 순서·배치·HW3 대비 변경 | [Mermaid 설계도 7개](docs/architecture.md) · [벡터 그림 폴더](docs/figures) |
| HW4의 Use Case, 아키텍처 스타일, 클래스별 FR·NFR·QA | [설계 근거표](docs/design-trace.md) |
| 품질 속성별 결과, 기능별 소스와 실행 화면 | [검증 기록](docs/verification.md) |

## Windows에서 실행

1. ZIP을 받은 경우 먼저 압축을 풉니다. Windows x64, JDK 21 이상, Node.js 22.12 이상과 npm이 필요합니다. 확인한 환경은 JDK 25와 Node.js 24입니다.
2. [Start-HooLedger.cmd](Start-HooLedger.cmd)를 실행하고 창에 `Started HooLedgerApplication`이 나올 때까지 기다립니다. 첫 빌드에는 인터넷이 필요합니다. Maven Wrapper, npm, 포터블 PostgreSQL 17을 사용합니다. 별도 DB 설치가 필요하지 않습니다.
3. [http://localhost:8080](http://localhost:8080)을 열고 **샘플 가계부 열기**를 누릅니다. 샘플은 매번 새 계정에서 실제 API로 생성됩니다. 로그아웃하면 샘플 계정으로 다시 로그인할 수 없습니다. 보관하려는 기록은 회원가입을 통해 본인 계정에 입력하세요.
4. 종료할 때는 실행 창에서 Ctrl+C를 누릅니다. 창이 보이지 않으면 [Stop-HooLedger.cmd](Stop-HooLedger.cmd)를 사용합니다. 현재 경로의 서버만 종료합니다.

가계부는 `.local/data17`에 남습니다. 로컬 PostgreSQL은 127.0.0.1의 55432 포트에서 실행됩니다. 비밀번호는 첫 실행 때 생성해 `.local/db-password`에 저장합니다. **.local 폴더는 제출하거나 공유하지 마세요.** 테스트·시연용 가상 데이터를 사용하세요.

이미 빌드된 JAR가 있으면 다음 시작 때 재사용합니다. 소스를 수정한 경우에는 서버를 종료한 뒤 프로젝트 루트에서 다시 빌드합니다.

```powershell
.\Start-HooLedger.cmd -Build
```

## 아키텍처부터 읽기

모듈 간 직접 Java 의존은 다음 네 개입니다. 패키지 루트의 공개 타입이 모듈 API이고, `internal`은 해당 모듈 안에서만 사용합니다.

```text
Analytics    ──→ Ledger ──→ Tagging
             └─→ Recurring
ImportExport ──→ Ledger
Identity         세션에 owner를 저장
```

대표 흐름은 [LedgerController.create](backend/src/main/java/com/hooledger/ledger/internal/LedgerController.java#L26) → [LedgerService.create](backend/src/main/java/com/hooledger/ledger/LedgerService.java#L41) → [LedgerTransaction.validate](backend/src/main/java/com/hooledger/ledger/LedgerTransaction.java#L36) → [TaggingService.verifyTags](backend/src/main/java/com/hooledger/tagging/TaggingService.java#L68) → [TransactionRepositoryPort](backend/src/main/java/com/hooledger/ledger/internal/TransactionRepositoryPort.java) → [JdbcTransactionAdapter](backend/src/main/java/com/hooledger/ledger/internal/JdbcTransactionAdapter.java)입니다. 응용 서비스가 거래와 연결 행의 커밋 범위를 정합니다.

- [ArchitectureTest](backend/src/test/java/com/hooledger/ArchitectureTest.java)는 Spring Modulith로 순환·내부 접근·허용되지 않은 의존을 확인하고 실제 그래프를 HW3와 비교합니다.
- [LayerRulesTest](backend/src/test/java/com/hooledger/LayerRulesTest.java)는 ArchUnit으로 컨트롤러의 저장소 직접 호출, 서비스의 기술 구현 의존, 도메인의 프레임워크 의존을 확인합니다.
- [LedgerRollbackTest](backend/src/test/java/com/hooledger/ledger/LedgerRollbackTest.java)는 잘못된 태그 연결을 DB에서 실패시켜 먼저 저장한 거래도 사라졌는지 확인합니다.

```powershell
# 정상 구조 확인. 첫 인자는 창 대기를 생략합니다.
.\Review-Architecture.cmd run

# 임시 복사본에 잘못된 의존을 만든 뒤 Modulith가 거부하는지 확인합니다.
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File scripts/boundary-demo.ps1
```

## 개발과 검증

[backend](backend)에는 Java 21, Spring Boot, Spring Modulith, Spring Security, Spring JDBC, Flyway를 사용합니다. [frontend](frontend)는 React, TypeScript, Chart.js, Vite입니다. 화면은 REST만 사용합니다. API는 [마이그레이션](backend/src/main/resources/db/migration/V1__ledger.sql)으로 DB를 초기화합니다.

```powershell
# 백엔드 전체 테스트. 별도 임시 PostgreSQL을 사용합니다.
Set-Location backend
.\mvnw.cmd test
Set-Location ..

# 브라우저 테스트. 먼저 앱을 실행합니다. 기본 브라우저는 Chrome입니다.
$env:HOO_PERF='1'
npm.cmd run test:e2e --prefix frontend
```

성능 테스트는 새 계정에 실제로 5,000건을 생성합니다. 생략하려면 HOO_PERF를 설정하지 않습니다. 화면 캡처를 갱신하려면 HOO_CAPTURE를 1로 설정합니다. 프런트엔드만 수정할 때는 API 실행 중에 `npm.cmd run dev --prefix frontend`로 개발 서버를 시작할 수 있습니다.

## Docker Compose 대안

Docker가 있는 환경에서는 Windows 앱을 종료하고 루트에서 `docker compose up --build`로 실행합니다. 웹 번들·API JAR는 app 컨테이너에 배포되고 PostgreSQL은 db 컨테이너와 전용 볼륨을 사용합니다. Windows 실행과 데이터 저장소가 다릅니다. `docker compose down`으로 중지합니다. 이 환경에서는 Docker 실행을 검증하지 못했습니다.

기본 구성은 로컬 HTTP 시연용입니다. 정적 화면을 따로 빌드할 때는 VITE_API_ORIGIN에 API 출처를, 서버에는 HOO_WEB_ORIGIN으로 허용할 화면 출처 한 곳을 지정할 수 있습니다. HW3의 별도 호스트 계획은 동일 사이트의 HTTPS 및 HOO_SECURE_COOKIE=true를 전제합니다. 서버와 DB는 외부에 배포하지 않았고 실제 은행과 연결하지 않습니다.

## GitHub Pages 빌드

일반 빌드는 Spring Boot를 호출합니다. Pages 빌드는 같은 React 화면에 [브라우저용 어댑터](frontend/src/pages/adapter.ts)를 연결합니다. 데모의 계산과 CSV 처리는 TypeScript에서 실행됩니다. 실제 가계부 정보는 입력하지 마세요.

```powershell
npm.cmd ci --prefix frontend
npm.cmd run build:pages --prefix frontend
npm.cmd run test:e2e --prefix frontend -- pages.spec
```

배포 대상은 `frontend/pages-dist`입니다. [브라우저 테스트](frontend/tests/pages.spec.ts)는 새로고침 후 초기화 여부와 서버 API 요청이 없는지 확인합니다.
