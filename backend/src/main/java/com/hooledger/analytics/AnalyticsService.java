package com.hooledger.analytics;

import com.hooledger.ledger.DailyTotal;
import com.hooledger.ledger.LedgerService;
import com.hooledger.ledger.SearchCriteria;
import com.hooledger.ledger.TagTotal;
import com.hooledger.recurring.Occurrence;
import com.hooledger.recurring.RecurringService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

import static java.math.BigDecimal.ZERO;

@Service
public class AnalyticsService {
    private final LedgerService ledger;
    private final RecurringService recurring;
    private final Clock clock;

    public AnalyticsService(LedgerService ledger, RecurringService recurring, Clock clock) {
        this.ledger = ledger;
        this.recurring = recurring;
        this.clock = clock;
    }

    public record MonthlyTotal(YearMonth month, BigDecimal income, BigDecimal expense) {}

    public record Dashboard(LocalDate today, LocalDate from, LocalDate to, LocalDate projectUntil,
                            BigDecimal income, BigDecimal expense, List<DailyTotal> daily,
                            List<MonthlyTotal> monthly, List<TagTotal> byTag,
                            BigDecimal currentBalance, BigDecimal projectedBalance,
                            BigDecimal scheduledIncome, BigDecimal scheduledExpense, BigDecimal irregularExpense,
                            int historyMonths, BigDecimal monthlyAverage, List<BalanceProjection.Point> forecast,
                            List<Occurrence> upcoming, String explanation) {}

    // 조회 중 거래가 추가되어도 달력, 현재 잔액, 예측은 하나의 DB 스냅샷을 사용한다.
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Dashboard dashboard(UUID owner, SearchCriteria criteria, LocalDate projectUntil) {
        LocalDate today = LocalDate.now(clock);
        LocalDate until = projectUntil == null ? today.plusDays(30) : projectUntil;
        if (until.isBefore(today) || until.isAfter(today.plusYears(1))) {
            throw new IllegalArgumentException("예상 잔액 기준일은 오늘부터 1년 이내로 선택해 주세요.");
        }
        LocalDate from = criteria.from();
        LocalDate to = criteria.to();
        if (from == null) from = (to == null ? today : to).withDayOfMonth(1);
        if (to == null) to = YearMonth.from(from).atEndOfMonth();
        if (from.isAfter(to) || from.getYear() < 1 || to.getYear() > 9999) {
            throw new IllegalArgumentException("조회 기간의 시작일과 종료일을 확인해 주세요.");
        }

        // 상호명·태그 필터는 소비 분석에만 적용한다. 다중 태그의 합산으로 총액을 구하지 않는다.
        var filter = new SearchCriteria(from, to, criteria.merchant(), criteria.tagIds());
        List<DailyTotal> daily = ledger.totals(owner, filter);
        List<TagTotal> byTag = ledger.tagTotals(owner, filter);
        List<MonthlyTotal> monthly = groupByMonth(from, to, daily);
        BigDecimal income = daily.stream().map(DailyTotal::income).reduce(ZERO, BigDecimal::add);
        BigDecimal expense = daily.stream().map(DailyTotal::expense).reduce(ZERO, BigDecimal::add);

        // 잔액과 예측은 동일한 소유자의 전체 가계부를 기준으로 계산한다.
        BigDecimal current = ledger.balance(owner);
        List<Occurrence> upcoming = recurring.upcoming(owner, today.plusDays(1), until);
        BalanceProjection projection = projectBalance(owner, today, until, current, upcoming);
        return new Dashboard(today, from, to, until, income, expense, daily, monthly, byTag,
                current, projection.projectedBalance(), projection.scheduledIncome(), projection.scheduledExpense(),
                projection.irregularExpense(),
                projection.historyMonths(), projection.monthlyAverage(), projection.forecast(), upcoming,
                explain(projection, today, until));
    }

    private BalanceProjection projectBalance(UUID owner, LocalDate today, LocalDate until,
                                             BigDecimal current, List<Occurrence> upcoming) {
        LocalDate thisMonth = today.withDayOfMonth(1);
        Map<YearMonth, BigDecimal> history = ledger.irregularExpenses(owner,
                thisMonth.minusMonths(BalanceProjection.HISTORY_LIMIT), thisMonth.minusDays(1));
        // Keep both totals even when a payday and a bill fall on the same date.
        Map<LocalDate, BigDecimal> incomeByDay = new HashMap<>();
        Map<LocalDate, BigDecimal> expenseByDay = new HashMap<>();
        for (Occurrence entry : upcoming) {
            var amounts = entry.type().equals("INCOME") ? incomeByDay : expenseByDay;
            amounts.merge(entry.date(), entry.amount(), BigDecimal::add);
        }
        return BalanceProjection.calculate(today, until, current, history, incomeByDay, expenseByDay);
    }

    private static List<MonthlyTotal> groupByMonth(LocalDate from, LocalDate to, List<DailyTotal> daily) {
        Map<YearMonth, List<DailyTotal>> groups = daily.stream().collect(
                Collectors.groupingBy(day -> YearMonth.from(day.date())));
        List<MonthlyTotal> result = new ArrayList<>();
        YearMonth end = YearMonth.from(to);
        for (YearMonth month = YearMonth.from(from); !month.isAfter(end); month = month.plusMonths(1)) {
            List<DailyTotal> days = groups.getOrDefault(month, List.of());
            BigDecimal income = days.stream().map(DailyTotal::income).reduce(ZERO, BigDecimal::add);
            BigDecimal expense = days.stream().map(DailyTotal::expense).reduce(ZERO, BigDecimal::add);
            result.add(new MonthlyTotal(month, income, expense));
        }
        return result;
    }

    private static String explain(BalanceProjection projection, LocalDate today, LocalDate until) {
        if (until.equals(today)) return "오늘까지 등록한 전체 수입에서 전체 지출을 뺀 잔액입니다.";
        String basis = projection.historyMonths() == 0
                ? "지난 3개월간 거래 이력이 없어 예상 비정기 지출은 0원입니다."
                : String.format(Locale.KOREA,
                        "지난 %d개월의 비정기 지출 월평균 %,d원을 각 달의 일수로 나눠 적용합니다.",
                        projection.historyMonths(), projection.monthlyAverage().toBigIntegerExact());
        return "현재 잔액에 내일부터 " + until + "까지의 정기 수입을 더하고 정기 지출과 예상 비정기 지출을 뺍니다. " + basis;
    }
}
