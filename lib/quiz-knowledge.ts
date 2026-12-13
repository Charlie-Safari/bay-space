// Keep quiz performance separate from spendable rewards and rank multipliers.
export const weeklyMaximum = 36;
export const yearlyPasses = 26;

export type QuizHistoryRow = { week: string; score: number | null };
export type QuizWeekResult = QuizHistoryRow & { status: "completed" | "open" | "passed" | "missed" };

function percent(numerator: number, denominator: number) {
  return denominator ? Math.round(numerator * 10000 / denominator) / 100 : null;
}

function summarize(weeks: QuizWeekResult[]) {
  let earned = 0, completed = 0, perfect = 0, passed = 0, missed = 0;
  let streak = 0, longestStreak = 0;
  for (const week of weeks) {
    if (week.status === "open") continue;
    if (week.status === "completed") {
      completed++;
      earned += week.score ?? 0;
      if (week.score === weeklyMaximum) perfect++;
      longestStreak = Math.max(longestStreak, ++streak);
    } else {
      // A pass protects the average. Participation measures actual attendance.
      streak = 0;
      if (week.status === "passed") passed++;
      else missed++;
    }
  }
  const possible = (completed + missed) * weeklyMaximum;
  return {
    earned, possible, score: percent(earned, possible), completed, perfect, passed, missed,
    participation: percent(completed, completed + passed + missed), streak, longestStreak,
  };
}

// The database returns one row per eligible publication, with only the first
// submitted score. Replaying this sequence makes a missed week count once even
// when a member never visits during that week or opens Stats on several devices.
export function buildKnowledgeHistory(rows: QuizHistoryRow[], activeWeek: string, currentYear: number) {
  const byYear = new Map<number, QuizWeekResult[]>([[currentYear, []]]);
  const weeks: QuizWeekResult[] = [];
  let passYear = 0, passesUsed = 0;
  for (const row of [...rows].sort((a, b) => a.week.localeCompare(b.week))) {
    if (row.week > activeWeek) continue;
    const year = Number(row.week.slice(0, 4));
    if (year !== passYear) {
      passesUsed = 0;
      passYear = year;
    }
    let status: QuizWeekResult["status"] = "completed";
    if (row.score === null) {
      if (row.week === activeWeek) status = "open";
      else if (passesUsed < yearlyPasses) {
        status = "passed";
        passesUsed++;
      } else status = "missed";
    }
    const week = { ...row, status };
    weeks.push(week);
    if (!byYear.has(year)) byYear.set(year, []);
    byYear.get(year)!.push(week);
  }
  return {
    currentYear,
    lifetime: summarize(weeks),
    years: Array.from(byYear, ([year, history]) => {
      const stats = summarize(history);
      return { year, stats, remaining: yearlyPasses - stats.passed, weeks: history.reverse() };
    }).sort((a, b) => b.year - a.year),
  };
}

export type KnowledgeHistory = ReturnType<typeof buildKnowledgeHistory>;
