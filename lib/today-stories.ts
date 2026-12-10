import type { BayPost } from "./bay-space-types";
import { dailyFoodCategories } from "./daily-food-categories";
import { doesTheoryCategoryMatch, theoryIcebergCategories } from "./theory-categories";
import { getPositiveInteger, isCryptiPost } from "./bay-space-scoring";
import { isArchivedBayPost } from "./post-era";

export const todayTimeZone = "America/Los_Angeles";
export type TodayCategory = {
  id: string; label: string; channel: "Current Events" | "Conspiracy" | "News";
  href: string; matches: (post: BayPost) => boolean;
};
export const todayCategories: TodayCategory[] = [
  ...dailyFoodCategories.map((label, index) => ({
    id: `events-${index}`, label, channel: "Current Events" as const, href: "/facts-on-news",
    matches: (post: BayPost) => post.category === "daily-food" &&
      (typeof post.meta?.dailyFoodCategory === "string" ? post.meta.dailyFoodCategory : "Misc").toLowerCase() === label.toLowerCase(),
  })),
  ...theoryIcebergCategories.map((category, index) => ({
    id: `conspiracy-${index}`, label: category.label === "KNOW SOMETHING" ? "Know Something" : category.label,
    channel: "Conspiracy" as const,
    href: category.label === "KNOW SOMETHING" ? "/theories?section=know-something" : "/theories",
    matches: (post: BayPost) => post.category === "theory" && doesTheoryCategoryMatch(
      typeof post.meta?.theoryCategory === "string" ? post.meta.theoryCategory : "Rare Signals", category.label,
    ),
  })),
  { id: "news", label: "Top Story", channel: "News", href: "/news", matches: (post) => post.category === "top-story" },
];
const dayFormatter = new Intl.DateTimeFormat("en-US", { timeZone: todayTimeZone, year: "numeric", month: "2-digit", day: "2-digit" });
export function getTodayDateKey(value: Date | string = new Date()) {
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  const parts = dayFormatter.formatToParts(date);
  return ["year", "month", "day"].map((type) => parts.find((part) => part.type === type)?.value).join("-");
}
export function getNextTodayMidnight(now: Date) {
  const [year, month, day] = getTodayDateKey(now).split("-").map(Number);
  // Pacific midnight is UTC+7 or UTC+8. At UTC+8, the local hour is 0 or 1.
  const candidate = Date.UTC(year, month - 1, day + 1, 8);
  const localHour = Number(new Intl.DateTimeFormat("en-US", { timeZone: todayTimeZone, hour: "2-digit", hourCycle: "h23" }).format(candidate));
  return candidate - localHour * 60 * 60 * 1000;
}
export function isTodayPost(post: BayPost, now: Date) {
  const timestamp = Date.parse(post.createdAt);
  return !post.incognito && !isCryptiPost(post) && !isArchivedBayPost(post, now) && post.category !== "library-submission" &&
    Number.isFinite(timestamp) && timestamp <= now.getTime() && getTodayDateKey(post.createdAt) === getTodayDateKey(now);
}
export function getTodayInteractionCount(post: BayPost, favoriteCounts: Record<string, number> = {}) {
  return [post.meta?.postVisits, post.meta?.shareLinkClicks, post.meta?.commentCount, post.meta?.ticketVotes, post.meta?.truthVoteCount, favoriteCounts[post.id]]
    .reduce<number>((total, value) => total + getPositiveInteger(value), 0);
}
export function getTodayPostHref(post: BayPost) {
  if (post.category === "top-story") return `/news/post?id=${encodeURIComponent(post.id)}`;
  return `${post.category === "daily-food" ? "/facts-on-news" : "/theories"}#post-${encodeURIComponent(post.id)}`;
}
export function selectTodayStories(posts: BayPost[], now: Date, favoriteCounts: Record<string, number> = {}) {
  const candidates = posts.filter((post) => isTodayPost(post, now));
  return todayCategories.map((category) => {
    const ranked = candidates.filter(category.matches).sort((left, right) =>
      getTodayInteractionCount(right, favoriteCounts) - getTodayInteractionCount(left, favoriteCounts) ||
      Date.parse(right.createdAt) - Date.parse(left.createdAt) || left.id.localeCompare(right.id),
    );
    const post = ranked[0] ?? null;
    return { category, post, interactions: post ? getTodayInteractionCount(post, favoriteCounts) : 0 };
  });
}
