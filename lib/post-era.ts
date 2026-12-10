import type { BayPost } from "./bay-space-types";
import { getActivityYear, getRecordYear } from "./activity-year";

export type PostScope = "all" | "active" | `archive-${number}`;

// Midnight on January 1, 2027 in America/Los_Angeles. Classification only:
// original records, categories, IDs and engagement history remain unchanged.
export const archive2026Cutoff = "2027-01-01T08:00:00.000Z";
const cutoffTimestamp = Date.parse(archive2026Cutoff);

type EraPost = Pick<BayPost, "category" | "createdAt" | "meta">;

export function isArchived2026Post(post: EraPost) {
  if (post.meta?.cryptiPost === "true") return false;
  if (!["theory", "daily-food", "top-story"].includes(post.category)) return false;

  const createdAt = Date.parse(post.createdAt);
  return Number.isFinite(createdAt) && createdAt < cutoffTimestamp;
}

export function matchesPostScope(post: EraPost, scope: PostScope) {
  if (scope.startsWith("archive-")) return isArchivedBayPost(post) && getRecordYear(post.createdAt) === Number(scope.slice(8));
  if (scope === "active") return !isArchivedBayPost(post);
  return true;
}

export function isPostScope(value: string): value is PostScope {
  return value === "all" || value === "active" || /^archive-20\d\d$/.test(value);
}

export function isArchivedBayPost(post: EraPost, now = new Date()) {
  if (post.meta?.cryptiPost === "true" || !["theory", "daily-food", "top-story"].includes(post.category)) return false;
  const year = getRecordYear(post.createdAt);
  return year > 0 && year < Math.max(2027, getActivityYear(now));
}

export function getArchivedPostHref(postId: string, createdAt: string) {
  return `/library?year=${getRecordYear(createdAt)}#library-${encodeURIComponent(postId)}`;
}

export function getArchive2026PostHref(postId: string) {
  return `/library?year=2026#library-${encodeURIComponent(postId)}`;
}
