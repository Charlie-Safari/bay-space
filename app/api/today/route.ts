import { countSavedPosts, listPosts, getStorageErrorMessage } from "../../../lib/bay-space-db";
import { supabaseRequest } from "../../../lib/supabase/server";
import { getActivityYear, getRecordYear } from "../../../lib/activity-year";
import { isCryptiPost, getTruthVotePointValue, postFavoritePointTenths, postVisitPointTenths } from "../../../lib/bay-space-scoring";
import { getTodayDateKey } from "../../../lib/today-stories";
import { isArchivedBayPost } from "../../../lib/post-era";
import { getFeaturedWeekStart } from "../../../lib/today-featured";

// Timestamped records let yesterday's story win when it receives likes today.
// Anonymous aggregate views cannot be assigned a day, so they affect the
// weekly post score only; no lifetime count is presented as daily activity.
export async function GET() {
  try {
    const now = new Date();
    const date = getFeaturedWeekStart(now);
    const midnight = Date.parse(`${date}T08:00:00Z`);
    const localHour = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", hour: "2-digit", hourCycle: "h23" }).format(midnight));
    const start = new Date(midnight - localHour * 3600000).toISOString();
    const posts = (await listPosts()).filter(post => !post.incognito && !isCryptiPost(post) && !isArchivedBayPost(post, now) && ["theory", "daily-food", "top-story"].includes(post.category) && getRecordYear(post.createdAt) === getActivityYear(now) && Date.parse(post.createdAt) <= now.getTime());
    const ids = new Set(posts.map(post => post.id));
    const favorites = await countSavedPosts([...ids]);
    const dailyPoints: Record<string, number> = {};
    const weeklyPoints: Record<string, number> = {};
    if (!posts.length) return Response.json({ posts, favorites, dailyPoints, weeklyPoints, now: now.toISOString() });
    for (const [table, select] of [["saved_posts", "post_id,created_at"], ["member_article_reads", "post_id,created_at"], ["post_truth_votes", "post_id,score,created_at"]]) {
      for (let offset = 0; ; offset += 1000) {
        const rows = await supabaseRequest<{ post_id: string; score?: number; created_at: string }[]>(table, { query: { select, and: `(created_at.gte.${start},created_at.lte.${now.toISOString()})`, order: "created_at.asc,post_id.asc", limit: 1000, offset } });
        for (const row of rows) {
          if (!ids.has(row.post_id)) continue;
          const points = table === "saved_posts" ? postFavoritePointTenths : table === "member_article_reads" ? postVisitPointTenths : getTruthVotePointValue(row.score ?? 0) * 10;
          weeklyPoints[row.post_id] = (weeklyPoints[row.post_id] ?? 0) + points;
          if (getTodayDateKey(row.created_at) === getTodayDateKey(now)) dailyPoints[row.post_id] = (dailyPoints[row.post_id] ?? 0) + points;
        }
        if (rows.length < 1000) break;
      }
    }
    return Response.json({ posts, favorites, dailyPoints, weeklyPoints, now: now.toISOString() });
  } catch (error) {
    console.error(error);
    return Response.json({ message: getStorageErrorMessage(error) ?? "Today's stories are unavailable." }, { status: 503 });
  }
}
