import type { BayPost } from "./bay-space-types";

export type PostScope = "all" | "active" | "archive-2026";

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
  if (scope === "archive-2026") return isArchived2026Post(post);
  if (scope === "active") return !isArchived2026Post(post);
  return true;
}

export function isPostScope(value: string): value is PostScope {
  return value === "all" || value === "active" || value === "archive-2026";
}

export function getArchive2026PostHref(postId: string) {
  return `/library?year=2026#library-${encodeURIComponent(postId)}`;
}
