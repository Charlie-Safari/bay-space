import { supabaseRequest } from "./supabase/server";
import { getActivityYear, getYearDateFilter } from "./activity-year";
import type { BayMember } from "./bay-space-types";
import { getQuizWeek, quizDateStart, validateQuizQuestion, type SharedQuizQuestion, type PublishedQuizQuestion } from "./bay-space-quiz-format";
import { buildKnowledgeHistory, weeklyMaximum, type QuizHistoryRow } from "./quiz-knowledge";

export type QuizRow = { id: string; title: string; week_start: string; questions: PublishedQuizQuestion[]; bonus_question?: PublishedQuizQuestion };
export type QuizAttempt = { correct_count: number; knowledge_score?: number | null; question_count: number; points_awarded: number; promotion_bonus: number; answers: number[] };
export type QuizStats = { completed: number; correctPercent: number; incorrectPercent: number; confidence: number; points: number };

export function canAuthorQuizzes(member: BayMember | null) {
  return Boolean(member?.gateKeys.includes("impossible-badge"));
}

export async function getWeeklyQuiz() {
  await supabaseRequest<string>("rpc/publish_due_weekly_quiz", { method: "POST", body: {} });
  const rows = await supabaseRequest<QuizRow[]>("weekly_quizzes", { query: { week_start: `eq.${getQuizWeek().weekStart}`, limit: 1 } });
  return rows[0]?.questions.some(Boolean) ? rows[0] : null;
}

export async function getQuizAttempt(quizId: string, member: string) {
  const rows = await supabaseRequest<QuizAttempt[]>("weekly_quiz_attempts", { query: { quiz_id: `eq.${quizId}`, member_number: `eq.${Number(member)}`, limit: 1 } });
  if (!rows[0]) return null;
  const { correct_count, knowledge_score, question_count, points_awarded, promotion_bonus, answers } = rows[0];
  return { correct_count, knowledge_score, question_count, points_awarded, promotion_bonus, answers };
}

export async function getQuizSources() {
  const { weekStart, draftWeekStart } = getQuizWeek();
  return supabaseRequest<{ id: string; title: string; created_at: string }[]>("posts", { query: { select: "id,title,created_at", category: "eq.daily-food", incognito: "eq.false", moderation_status: "eq.active", deleted_at: "is.null", and: `(created_at.gte.${quizDateStart(weekStart)},created_at.lt.${quizDateStart(draftWeekStart)})`, order: "created_at.desc" } });
}

export async function getQuizDraft() {
  const weekStart = getQuizWeek().draftWeekStart;
  const rows = await supabaseRequest<{ questions: SharedQuizQuestion[]; bonus_question?: SharedQuizQuestion | null }[]>("weekly_quiz_drafts", { query: { week_start: `eq.${weekStart}`, limit: 1 } });
  return { weekStart, questions: rows[0]?.questions ?? [], bonusQuestion: rows[0]?.bonus_question ?? null };
}

export async function editQuizDraft(member: BayMember, action: "append" | "save" | "delete", questionId: string | null, question?: unknown, expectedWeek?: string, bonus = false) {
  const validated = action === "delete" ? null : validateQuizQuestion(question);
  return supabaseRequest<{ weekStart: string; questions: SharedQuizQuestion[]; bonusQuestion?: SharedQuizQuestion | null; position: number | null }>("rpc/edit_owned_weekly_quiz_draft", {
    method: "POST",
    body: { p_member_number: Number(member.member), p_action: bonus ? `${action}-bonus` : action, p_question_id: questionId, p_question: validated, p_expected_week: expectedWeek ?? null },
  });
}

export function gradeQuiz(questions: PublishedQuizQuestion[], answers: unknown): number {
  if (!Array.isArray(answers) || answers.length !== questions.length || answers.some((answer, index) => questions[index] === null ? answer !== -1 : !Number.isInteger(answer) || answer < 0 || answer >= questions[index].options.length)) throw new Error("Answer every filled question before submitting.");
  return answers.reduce<number>((total, answer, index) => total + Number(questions[index] === null || answer === questions[index].correctIndex), 0);
}

export function gradeSubmission(quiz: QuizRow, answers: unknown, bonusAnswer: unknown) {
  const regular = gradeQuiz(quiz.questions, answers);
  const bonus = quiz.bonus_question;
  const answer = bonusAnswer ?? -1;
  if (typeof answer !== "number" || !Number.isInteger(answer) || answer < -1 || answer >= (bonus?.options.length ?? 0)) {
    throw new Error("Select an available bonus answer or skip the bonus.");
  }
  return {
    regular,
    score: Math.min(weeklyMaximum, regular + Number(bonus?.correctIndex === answer)),
    answers: bonus ? [...answers as number[], answer] : answers as number[],
  };
}

export async function getKnowledgeHistory(member: string) {
  const rows = await supabaseRequest<QuizHistoryRow[]>("rpc/weekly_quiz_history", {
    method: "POST", body: { p_member_number: Number(member) },
  });
  const now = new Date();
  return buildKnowledgeHistory(rows, getQuizWeek(now).weekStart, getActivityYear(now));
}

export async function getQuizStats(member: string, year = getActivityYear()): Promise<QuizStats | null> {
  try {
    const rows = await supabaseRequest<QuizAttempt[]>("weekly_quiz_attempts", { query: { member_number: `eq.${Number(member)}`, and: getYearDateFilter(year), select: "correct_count,question_count,points_awarded" } });
    const correct = rows.reduce((sum, row) => sum + row.correct_count, 0);
    const total = rows.reduce((sum, row) => sum + row.question_count, 0);
    const proportion = total ? correct / total : 0;
    // Wilson lower bound: confidence grows with both accuracy and completed questions.
    const z = 1.96;
    const confidence = total ? Math.max(0, (proportion + z*z/(2*total) - z*Math.sqrt((proportion*(1-proportion)+z*z/(4*total))/total))/(1+z*z/total)) : 0;
    const correctPercent = Math.round(proportion * 1000) / 10;
    return { completed: rows.length, correctPercent, incorrectPercent: total ? Math.round((100-correctPercent)*10)/10 : 0, confidence: Math.round(confidence*1000)/10, points: rows.reduce((sum, row) => sum + row.points_awarded, 0) };
  } catch (error) {
    if (error instanceof Error && /weekly_quiz_attempts.*(schema cache|does not exist)/i.test(error.message)) return null;
    throw error;
  }
}
