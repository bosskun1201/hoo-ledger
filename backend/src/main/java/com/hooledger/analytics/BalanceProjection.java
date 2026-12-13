package com.hooledger.analytics;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import static java.math.BigDecimal.ZERO;
import static java.math.BigDecimal.valueOf;
import static java.math.RoundingMode.HALF_UP;

/** FR-05. 날짜와 금액만으로 계산하므로 DB나 시스템 시계 없이 검증할 수 있다. */
public record BalanceProjection(int historyMonths, BigDecimal monthlyAverage, BigDecimal scheduledIncome,
                                BigDecimal scheduledExpense, BigDecimal irregularExpense, List<Point> forecast) {

    public record Point(LocalDate date, BigDecimal balance) {}

    // 28~31일의 공배수로 한 달을 나누면 일별 배분량이 항상 정수다.
    // 하루마다 원 단위로 반올림할 때 생기는 누적 오차를 피한다.
    private static final long UNITS_PER_MONTH = 28L * 29 * 30 * 31;
    static final int HISTORY_LIMIT = 3;

    static BalanceProjection calculate(LocalDate today, LocalDate until, BigDecimal currentBalance,
                                       Map<YearMonth, BigDecimal> history,
                                       Map<LocalDate, BigDecimal> incomeByDay,
                                       Map<LocalDate, BigDecimal> expenseByDay) {
        YearMonth current = YearMonth.from(today);
        YearMonth first = history.keySet().stream()
                .filter(month -> !month.isBefore(current.minusMonths(HISTORY_LIMIT)) && month.isBefore(current))
                .min(YearMonth::compareTo).orElse(current);
        int months = (int) ChronoUnit.MONTHS.between(first, current);
        BigDecimal total = ZERO;
        for (YearMonth month = first; month.isBefore(current); month = month.plusMonths(1)) {
            total = total.add(history.getOrDefault(month, ZERO));
        }
        BigDecimal average = months == 0 ? ZERO : total.divide(valueOf(months), 0, HALF_UP);

        List<Point> points = new ArrayList<>();
        points.add(new Point(today, currentBalance));
        BigDecimal income = ZERO;
        BigDecimal expense = ZERO;
        BigDecimal irregular = ZERO;
        long units = 0;
        for (LocalDate date = today.plusDays(1); !date.isAfter(until); date = date.plusDays(1)) {
            income = income.add(incomeByDay.getOrDefault(date, ZERO));
            expense = expense.add(expenseByDay.getOrDefault(date, ZERO));
            units += UNITS_PER_MONTH / date.lengthOfMonth();
            if (months > 0) {
                // 반올림한 표시용 평균 대신 원래 합계로 누적 예상 지출을 한 번만 반올림한다.
                irregular = total.multiply(valueOf(units)).divide(valueOf(months * UNITS_PER_MONTH), 0, HALF_UP);
            }
            points.add(new Point(date, currentBalance.add(income).subtract(expense).subtract(irregular)));
        }
        return new BalanceProjection(months, average, income, expense, irregular, List.copyOf(points));
    }

    BigDecimal projectedBalance() {
        return forecast.getLast().balance();
    }
}
