import type { BayPost } from "./bay-space-types";
import { getBaySpacePostPointTenths, getBaySpaceProfilePostBasePoints, isCryptiPost } from "./bay-space-scoring";
import { getTodayDateKey, type TodayCategory } from "./today-stories";
import { getRecordYear, getActivityYear } from "./activity-year";
import type { BayPoll } from "./bay-space-polls";
import { isArchivedBayPost, isDecember2026 } from "./post-era";

export type FeaturedStory = {
  category: TodayCategory;
  post: BayPost | null;
  interactions: number;
  selection: "today" | "week" | "month";
};

export function getFeaturedWeekStart(now: Date) {
  const day = new Date(`${getTodayDateKey(now)}T12:00:00Z`);
  day.setUTCDate(day.getUTCDate() - (day.getUTCDay() + 6) % 7);
  return day.toISOString().slice(0, 10);
}
export const featuredChannels: TodayCategory[] = [
  { id: "featured-events", label: "Current Events", channel: "Current Events", href: "/facts-on-news", matches: post => post.category === "daily-food" || post.category === "top-story" },
  { id: "featured-conspiracy", label: "Conspiracy", channel: "Conspiracy", href: "/theories", matches: post => post.category === "theory" },
];

export function isEligibleFeaturedStory(post: BayPost, now: Date) {
  return !post.incognito && !isCryptiPost(post) && !isArchivedBayPost(post, now) &&
    getRecordYear(post.createdAt) === getActivityYear(now) && Date.parse(post.createdAt) <= now.getTime() &&
    featuredChannels.some(category => category.matches(post));
}

export function selectFeaturedStories(posts: BayPost[], now: Date, favorites: Record<string, number> = {}, dailyPoints: Record<string, number> = {}, weeklyPoints: Record<string, number> = {}): FeaturedStory[] {
  const today = getTodayDateKey(now);
  const weekStart = getFeaturedWeekStart(now);
  const december = isDecember2026(now);
  const eligible = posts.filter(post => isEligibleFeaturedStory(post, now));
  const total = (post: BayPost) => getBaySpaceProfilePostBasePoints(post) * 10 + getBaySpacePostPointTenths(post, favorites);
  const weeklyScore = (post: BayPost) => getTodayDateKey(post.createdAt) >= weekStart ? total(post) : weeklyPoints[post.id] ?? 0;
  return featuredChannels.map(category => {
    const candidates = eligible.filter(category.matches);
    const daily = candidates.filter(post => (dailyPoints[post.id] ?? 0) > 0 || getTodayDateKey(post.createdAt) === today);
    const weekly = candidates.filter(post => getTodayDateKey(post.createdAt) >= weekStart || (weeklyPoints[post.id] ?? 0) > 0);
    const selection = daily.length ? "today" : weekly.length || !december ? "week" : "month";
    const pool = selection === "today" ? daily : selection === "week" ? weekly : candidates;
    const score = selection === "today" ? (post: BayPost) => dailyPoints[post.id] ?? 0 :
      selection === "week" ? weeklyScore : total;
    const [post = null] = pool.sort((left, right) =>
      score(right) - score(left) ||
      (selection === "today" ? weeklyScore(right) - weeklyScore(left) : 0) ||
      Date.parse(right.createdAt) - Date.parse(left.createdAt) ||
      left.id.localeCompare(right.id),
    );
    return { category, post, interactions: post ? score(post) / 10 : 0, selection };
  });
}

export function selectFeaturedPoll(polls: BayPoll[], now: Date) {
  const today = getTodayDateKey(now);
  const week = getFeaturedWeekStart(now);
  const eligible = polls.filter(poll => poll.status !== "cancelled" && getRecordYear(poll.createdAt) === getActivityYear(now) && Date.parse(poll.opensAt) <= now.getTime());
  const daily = eligible.filter(poll => (poll.todayVotes ?? 0) > 0 || getTodayDateKey(poll.createdAt) === today);
  const pool = daily.length ? daily : eligible.filter(poll => getTodayDateKey(poll.createdAt) >= week || (poll.weekVotes ?? 0) > 0);
  return pool.sort((left, right) => (daily.length ? (right.todayVotes ?? 0) - (left.todayVotes ?? 0) : (right.weekVotes ?? 0) - (left.weekVotes ?? 0)) || right.totalVotes - left.totalVotes || Date.parse(right.createdAt) - Date.parse(left.createdAt) || left.id.localeCompare(right.id))[0] ?? null;
}
