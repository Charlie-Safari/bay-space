import type { BayPost } from "./bay-space-types";
import { getActivityYear, getRecordYear } from "./activity-year";

export type PostScope = "all" | "active" | `archive-${number}`;

// Midnight on January 1, 2027 in America/Los_Angeles. Classification only:
// original records, categories, IDs and engagement history remain unchanged.
export const archive2026Cutoff = "2027-01-01T08:00:00.000Z";
const cutoffTimestamp = Date.parse(archive2026Cutoff);
const december2026Start = Date.parse("2026-12-01T08:00:00.000Z");

type EraPost = Pick<BayPost, "category" | "createdAt" | "meta">;

export function isArchived2026Post(post: EraPost) {
  if (post.meta?.cryptiPost === "true") return false;
  if (!["theory", "daily-food", "top-story"].includes(post.category)) return false;

  const createdAt = Date.parse(post.createdAt);
  return Number.isFinite(createdAt) && createdAt < cutoffTimestamp;
}

export function matchesPostArchiveYear(post: EraPost, year: number, now = new Date()) {
  return getRecordYear(post.createdAt) === year &&
    (year === 2026 ? isArchived2026Post(post) : isArchivedBayPost(post, now));
}

export function matchesPostScope(post: EraPost, scope: PostScope, now = new Date()) {
  if (scope.startsWith("archive-")) return matchesPostArchiveYear(post, Number(scope.slice(8)), now);
  if (scope === "active") return !isArchivedBayPost(post, now);
  return true;
}

export function isPostScope(value: string): value is PostScope {
  return value === "all" || value === "active" || /^archive-20\d\d$/.test(value);
}

export function isDecember2026(date = new Date()) {
  const timestamp = date.getTime();
  return timestamp >= december2026Start && timestamp < cutoffTimestamp;
}

export function isArchivedBayPost(post: EraPost, now = new Date()) {
  if (post.meta?.cryptiPost === "true" || !["theory", "daily-food", "top-story"].includes(post.category)) return false;
  // December stories stay active through the last day of the 2026 season.
  if (isDecember2026(now) && isDecember2026(new Date(post.createdAt))) return false;
  const year = getRecordYear(post.createdAt);
  return year > 0 && year < Math.max(2027, getActivityYear(now));
}

export function getArchivedPostHref(postId: string, createdAt: string) {
  return `/library?year=${getRecordYear(createdAt)}#library-${encodeURIComponent(postId)}`;
}

export function getArchive2026PostHref(postId: string) {
  return `/library?year=2026#library-${encodeURIComponent(postId)}`;
}
