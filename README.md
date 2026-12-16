# Hoo Ledger

대학생이 생활비를 기록하고 다음 수입일까지의 잔액을 계획할 수 있는 웹 가계부입니다. 수입과 지출을 달력과 월별 그래프로 살펴보고, 태그별로 분류하거나 정기 수입·지출을 예상 잔액에 반영할 수 있습니다.

[체험 데모](https://bosskun1201.github.io/hoo-ledger/) · [아키텍처](docs/architecture.md) · [설계 근거표](docs/design-trace.md) · [테스트 안내](docs/testing.md)

![Hoo Ledger의 월별 달력과 거래 내역](docs/screens/02-ledger.png)

상단에서 **한국어**를 선택할 수 있습니다. 정기 거래에 아르바이트 급여를 추가하면 예상 잔액에 반영됩니다. 실제 입금일에 **거래 기록**을 눌러 저장하면 현재 잔액과 월 수입에 포함됩니다.

| 실행 방식 | 계정 및 저장 |
|---|---|
| GitHub Pages 데모 | 가입 없이 가상 데이터로 체험할 수 있습니다. 브라우저에서만 동작하며 새로고침하면 초기화됩니다. |
| 전체 프로젝트 | Spring Boot가 로그인과 API를 처리하고 PostgreSQL이 계정별 기록을 보관합니다. |

## Windows에서 실행

1. ZIP을 받았다면 압축을 풉니다. Windows x64, JDK 21 이상, Node.js 22.12 이상과 npm이 필요합니다.
2. [Start-HooLedger.cmd](Start-HooLedger.cmd)를 실행합니다. 첫 빌드에는 인터넷 연결이 필요합니다. 스크립트는 Maven Wrapper와 포터블 PostgreSQL 17을 사용합니다.
3. [가계부 열기](http://localhost:8080). 연습하려면 **샘플 가계부 열기**를, 기록을 보관하려면 **회원가입**을 선택합니다.
4. 종료하려면 실행 창에서 Ctrl+C를 누르거나 [Stop-HooLedger.cmd](Stop-HooLedger.cmd)를 실행합니다.

기록은 실행 폴더의 `.local/data17`에 저장됩니다. 기존 자료를 이어 쓰려면 같은 폴더에서 실행하고, 공유할 때는 `.local`을 제외합니다. 소스를 바꾼 뒤에는 앱을 종료하고 다시 빌드합니다.

```powershell
.\Start-HooLedger.cmd -Build
```

## 아키텍처

React가 입력과 시각화를 담당하고, Spring Boot가 계정 권한과 업무 규칙을 처리합니다. 서버는 여섯 모듈을 한 애플리케이션으로 배포합니다. 각 모듈 사이의 호출은 공개 API를 사용합니다.

```text
Analytics    ──→ Ledger ──→ Tagging
             └─→ Recurring
ImportExport ──→ Ledger
Identity         세션에 계정 ID를 저장
```

거래를 등록할 때 컨트롤러는 세션의 계정 ID를 서비스에 전달합니다. 서비스는 태그의 소유자와 유형을 확인하고, 저장 어댑터를 통해 거래와 태그 연결을 한 트랜잭션으로 저장합니다. [거래 등록 코드](backend/src/main/java/com/hooledger/ledger/LedgerService.java#L39-L46)

| 폴더 | 내용 |
|---|---|
| [backend](backend) | Spring Boot 모듈, 데이터베이스 마이그레이션, Java 테스트 |
| [frontend](frontend) | React 화면, 브라우저용 데모 어댑터, 화면 테스트 |
| [scripts](scripts) | Windows 실행과 로컬 PostgreSQL 관리 |
| [docs](docs) | [설계도](docs/architecture.md), [설계 근거표](docs/design-trace.md), [테스트 안내](docs/testing.md) |

## 다른 실행 방식

- **Docker Compose**를 사용하려면 프로젝트 루트에서 `docker compose up --build`를 실행합니다. Windows 실행과 데이터 저장소가 다릅니다. 종료 명령은 `docker compose down`입니다.
- **GitHub Pages**용 정적 파일은 `npm.cmd ci --prefix frontend` 실행 후 `npm.cmd run build:pages --prefix frontend`로 생성합니다. 배포 경로는 `frontend/pages-dist`입니다.

영문에는 Nico Verbruggen의 [Libron](https://github.com/nicoverbruggen/libron)을 사용하고, 한글에는 Pretendard를 사용합니다. [Libron 라이선스](frontend/public/fonts/libron/LICENSE.txt) · [Pretendard 라이선스](frontend/public/Pretendard-LICENSE.txt)
