"use client";

import { useEffect, useState } from "react";
import { weeklyMaximum, yearlyPasses, type KnowledgeHistory, type QuizWeekResult } from "../../lib/quiz-knowledge";
import styles from "./quiz-stats.module.css";

const weekLabel = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

function weekBadge(week: QuizWeekResult) {
  if (week.status === "open") return ["📖", "Open"];
  if (week.status === "passed") return ["🛟", "Pass used"];
  if (week.status === "missed") return ["❌", "Missed"];
  const score = week.score ?? 0;
  if (score === weeklyMaximum) return ["🏆", "Perfect"];
  if (score >= weeklyMaximum * 0.8) return ["🟢", "Strong"];
  if (score >= weeklyMaximum * 0.5) return ["🟡", "Building"];
  return ["🔴", "Review"];
}

function History({ history }: { history: KnowledgeHistory }) {
  const [year, setYear] = useState(history.currentYear);
  const { lifetime, years } = history;
  const selected = years.find(item => item.year === year) ?? years[0];
  const { stats, weeks, remaining } = selected;
  return <section aria-label="Quiz Stats" className={styles.dashboard}>
    <div className={styles.scoreboard}>
      <div className={styles.gauge}>
        <svg viewBox="0 0 120 120" aria-hidden="true">
          <circle cx="60" cy="60" r="54" />
          <circle cx="60" cy="60" r="54" pathLength="100" strokeDasharray={`${lifetime.score ?? 0} 100`} />
        </svg>
        <strong>{lifetime.score === null ? "—" : `${lifetime.score.toFixed(2)}%`}</strong>
        <span>{lifetime.possible ? `${lifetime.earned} / ${lifetime.possible}` : "No score yet"}</span>
      </div>
      <div>
        <span className={styles.caption}>All time</span>
        <h3>Knowledge Score</h3>
        <dl className={styles.streaks}>
          <div><dt>Current streak</dt><dd>{lifetime.streak}</dd></div>
          <div><dt>Best streak</dt><dd>{lifetime.longestStreak}</dd></div>
          <div><dt>Completed</dt><dd>{lifetime.completed}</dd></div>
          <div><dt>Perfect scores</dt><dd>{lifetime.perfect}</dd></div>
        </dl>
      </div>
    </div>
    <div className={styles.year}>
      <h4>Quiz history</h4>
      <select aria-label="Quiz history year" value={selected.year} onChange={event => setYear(Number(event.target.value))}>
        {years.map(item => <option key={item.year} value={item.year}>{item.year}</option>)}
      </select>
    </div>
    <dl className={styles.annual}>
      <div><dt>Year score</dt><dd>{stats.score === null ? "—" : `${stats.score.toFixed(2)}%`}</dd></div>
      <div><dt>Participation</dt><dd>{stats.participation === null ? "—" : `${stats.participation}%`}</dd></div>
      <div><dt>Passes left</dt><dd>{remaining} / {yearlyPasses}</dd></div>
    </dl>
    {weeks.length ? <ol className={styles.history} aria-label={`${selected.year} weekly results`}>
      {weeks.map(week => {
        const [icon, label] = weekBadge(week);
        const score = week.status === "missed" ? 0 : week.score;
        return <li key={week.week}>
          <time dateTime={week.week}>{weekLabel.format(new Date(week.week))}</time>
          <span><span aria-hidden="true">{icon}</span> {label}</span>
          <strong>{score === null ? "—" : `${score}/${weeklyMaximum}`}</strong>
          <span>{score === null ? "" : `${Math.round(100 * score / weeklyMaximum)}%`}</span>
        </li>;
      })}
    </ol> : <p>No eligible quizzes yet for {selected.year}.</p>}
    <details className={styles.rules}>
      <summary>How scoring and passes work</summary>
      <p>Your first submission counts. A correct bonus can recover one mark, up to 36/36. Practice leaves your score and rewards unchanged.</p>
      <p>Each year, your first 26 missed quizzes get automatic passes. These weeks add nothing to either side of your average. Later misses count as 0/36. Your all-time score carries forward each January.</p>
      <p>Only quizzes open to you at publication or submitted by you count. The quiz week starts Sunday at 11:59 PM Pacific and belongs to the year of its Monday date.</p>
      <p>Participation and streaks track quizzes taken. Any missed week breaks a streak, even with a pass. An open quiz waits until you submit or it closes.</p>
      <p>🏆 Perfect 100% · 🟢 Strong 80–99% · 🟡 Building 50–79% · 🔴 Review below 50%</p>
    </details>
  </section>;
}

export default function QuizStats() {
  const [history, setHistory] = useState<KnowledgeHistory | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/quiz/stats", { cache: "no-store", signal: controller.signal });
        const body = await response.json();
        if (!response.ok) throw new Error(body.message);
        if (!controller.signal.aborted) setHistory(body);
      } catch (cause) {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Unable to load Quiz Stats.");
      }
    }
    void load();
    return () => controller.abort();
  }, [retry]);
  if (error) return <div role="alert">{error} <button onClick={() => { setError(""); setRetry(retry + 1); }}>Try again</button></div>;
  return history ? <History history={history} /> : <p role="status">Loading Quiz Stats…</p>;
}
