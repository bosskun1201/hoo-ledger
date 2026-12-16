# Hoo Ledger

이번 소프트웨어 아키텍처 수업에서 만든 웹 가계부입니다. 대학생 입장에서 한 달 동안 어디에 돈을 썼는지, 다음 급여일까지 얼마가 남을지를 같이 보고 싶어서 만들었습니다.

[체험 데모](https://bosskun1201.github.io/hoo-ledger/) · [아키텍처 설계도](docs/architecture.md) · [구현하면서 내린 결정](docs/design-trace.md)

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
| [backend](backend) | Spring Boot 업무 모듈과 PostgreSQL 테이블 정의 |
| [frontend](frontend) | React 화면과 브라우저에서 돌아가는 데모 |
| [scripts](scripts) | Windows 실행과 로컬 PostgreSQL 관리 |
| [docs](docs) | 설계도, 구현 결정, 앱 화면 캡처 |

영문에는 Nico Verbruggen의 [Libron](https://github.com/nicoverbruggen/libron)을 사용하고, 한글에는 Pretendard를 사용합니다. [Libron 라이선스](frontend/public/fonts/libron/LICENSE.txt) · [Pretendard 라이선스](frontend/public/Pretendard-LICENSE.txt)
