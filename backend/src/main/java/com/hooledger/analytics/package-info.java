/** FR-05. 실제 거래와 미래 일정을 읽어 달력, 지출 통계, 예상 잔액을 만든다. */
@org.springframework.modulith.ApplicationModule(allowedDependencies = {"ledger", "recurring"})
package com.hooledger.analytics;
