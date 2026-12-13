"use client";

import { useEffect, useState } from "react";
import type { QuizQuestion } from "../../lib/bay-space-quiz-format";
import type { QuizAttempt } from "../../lib/bay-space-quizzes";
import QuizStats from "./quiz-stats";
import styles from "./quiz.module.css";

type ViewQuestion = (Omit<QuizQuestion, "correctIndex" | "explanation"> & Partial<Pick<QuizQuestion, "correctIndex" | "explanation">>) | null;
type QuizData = { canAuthor: boolean; canTake: boolean; pointsPerAnswer: number; attempt: QuizAttempt | null; quiz: { id: string; title: string; questions: ViewQuestion[]; bonusQuestion: ViewQuestion } | null };
type Result = { correct: number; total: number; points: number; promotionBonus: number; claimed: boolean; questions: (QuizQuestion | null)[]; bonusQuestion: QuizQuestion | null };

async function fetchQuiz(signal?: AbortSignal): Promise<QuizData> {
  const response = await fetch("/api/quiz", { cache: "no-store", signal });
  const body = await response.json();
  if (!response.ok) throw new Error(body.message);
  return body;
}

export default function QuizPanel() {
  const [data, setData] = useState<QuizData | null>(null);
  const [error, setError] = useState("");
  const [screen, setScreen] = useState<"start" | "quiz" | "stats">("start");
  const open = screen === "quiz";
  const [busy, setBusy] = useState(false);
  const [answers, setAnswers] = useState<number[]>(Array(37).fill(-1));
  const [index, setIndex] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const [practice, setPractice] = useState(false);

  async function load() {
    try {
      setData(await fetchQuiz()); setError("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to load quiz."); }
  }
  useEffect(() => {
    const controller = new AbortController();
    fetchQuiz(controller.signal).then(setData).catch((cause) => {
      if (!controller.signal.aborted) {
        setError(cause instanceof Error ? cause.message : "Unable to load quiz.");
      }
    });
    return () => controller.abort();
  }, []);

  async function submit() {
    if (!data?.quiz || busy) return;
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/quiz/submit", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ quizId: data.quiz.id, answers: answers.slice(0, 36), bonusAnswer: answers[36] }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.message);
      setResult(body);
      window.dispatchEvent(new Event("bay-space-auth"));
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to submit quiz."); }
    finally { setBusy(false); }
  }

  const quiz = data?.quiz;
  const recorded = data?.attempt;
  const finished = Boolean(result || (recorded && !practice));
  const bonus = index === 36;
  const question = bonus ? quiz?.bonusQuestion : quiz?.questions[index];
  const isLast = bonus || (index === 35 && !quiz?.bonusQuestion);
  const missing = quiz?.questions.findIndex((item, at) => item !== null && answers[at] < 0) ?? -1;
  const answered = quiz?.questions.filter((item, at) => item === null || answers[at] >= 0).length ?? 0;
  const review = [...(result?.questions ?? quiz?.questions ?? [])];
  const reviewBonus = result?.bonusQuestion ?? quiz?.bonusQuestion;
  if (reviewBonus) review.push(reviewBonus);
  const chosen = result ? answers : recorded?.answers ?? answers;
  const score = result?.correct ?? recorded?.knowledge_score ?? recorded?.correct_count;
  const recovered = reviewBonus && chosen[36] === reviewBonus.correctIndex &&
    review.slice(0, 36).some((item, at) => item && item.correctIndex !== chosen[at]);

  return <div className={styles.quiz}>
    <header><p className={styles.eyebrow}>Current Events · Weekly Quiz</p><h2>QUIZ</h2></header>
    {error ? <div className={styles.notice} role="alert">{error} {!data ? <button onClick={load}>Try again</button> : null}</div> : null}
    {!data && !error ? <p role="status">Loading quiz…</p> : null}
    {data ? <div className={styles.actions}>
      {data.canTake ? <button type="button" aria-pressed={open} disabled={busy} onClick={() => setScreen("quiz")}>
        {finished ? "View results" : index || answers.some(answer => answer >= 0) ? "Resume quiz" : "Take Quiz"}
      </button> : <p>The weekly quiz unlocks at Poster I. Locked weeks use no passes.</p>}
      <button type="button" aria-pressed={screen === "stats"} disabled={busy} onClick={() => setScreen(screen === "stats" ? "start" : "stats")}>Quiz Stats</button>
      {data.canAuthor ? <a className={styles.buttonLink} href="/briefing-room/quiz-author" target="_blank" rel="noopener noreferrer">Quiz Author Form</a> : null}
    </div> : null}
    {screen === "stats" ? <QuizStats /> : null}
    {open && data && !quiz ? <section className={styles.card}><h3>This week’s quiz is on its way</h3><p>Explore <a href="/facts-on-news">Current Events</a> while the next quiz is prepared.</p></section> : null}
    {open && quiz && !finished ? <section className={styles.card}>
      <h3>{quiz.title}</h3><p>{practice ? "Practice only. Your first result stays on record." : `36 slots · ${data?.pointsPerAnswer ?? 50} points per correct answer · Blank slots count as correct.`}</p>
      <p className={styles.eyebrow}>{bonus ? "Optional bonus" : `Question ${index + 1} / 36`} · {answered} complete</p><progress aria-label="Questions complete" value={answered} max={36} />
      {bonus ? <p>Recover one missed mark, up to 36/36. This question adds no wallet points. You can leave it unanswered.</p> : null}
      {question === null ? <div className={styles.bonus}><h4>Blank slot</h4><p>This slot was left blank and counts as correct.</p></div> : question ? <fieldset disabled={busy}>
        <legend>{question.question}</legend>{question.options.map((option, optionIndex) => <label className={styles.answer} key={optionIndex}>
          <input type="radio" name={`quiz-answer-${index}`} checked={answers[index] === optionIndex} onChange={() => setAnswers(current => current.map((value, at) => at === index ? optionIndex : value))} /><span>{option}</span>
        </label>)}
      </fieldset> : null}
      <div className={styles.actions}><button disabled={index === 0 || busy} onClick={() => setIndex(index - 1)}>Back</button>
        {!isLast ? <button disabled={busy} onClick={() => setIndex(index + 1)}>{index === 35 ? "Bonus question" : "Next"}</button> : <button disabled={busy || missing >= 0} onClick={submit}>{busy ? "Submitting…" : "Submit quiz"}</button>}
      </div>{isLast && missing >= 0 ? <button onClick={() => setIndex(missing)}>Go to unanswered question</button> : null}
    </section> : null}
    {open && finished ? <section className={styles.card}>
      <h3>{result && !result.claimed ? "Practice" : "Weekly score"} · {score} / 36</h3>
      {recovered ? <p>The bonus recovered one missed mark.</p> : null}
      <p role="status">{result ? (result.claimed ? `${result.points.toLocaleString()} points earned${result.promotionBonus ? ` + ${result.promotionBonus.toLocaleString()} promotion bonus` : ""}.` : "Practice complete. Your recorded score stays the same.") : `${recorded?.points_awarded.toLocaleString()} quiz points earned.`}</p>
      <button onClick={() => { setResult(null); setPractice(true); setAnswers(Array(37).fill(-1)); setIndex(0); }}>Practice again</button>
      <details><summary>Review answers</summary>{review.map((item, at) => <div className={styles.review} key={at}>
        {item === null ? <p>{at + 1}. Blank slot · counted correct</p> : <><h4>{at === 36 ? "Bonus" : at + 1}. {item.question}</h4><p>Your answer: {item.options[chosen[at]] ?? "Unanswered"}</p><p>Correct answer: {item.options[item.correctIndex ?? 0]}</p>{item.explanation && <p>{item.explanation}</p>}<a href={`/facts-on-news#post-${encodeURIComponent(item.postId)}`}>Read the article ↗</a></>}
      </div>)}</details>
    </section> : null}
  </div>;
}
