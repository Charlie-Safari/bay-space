"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { BayPost } from "../../lib/bay-space-types";
import { getNextTodayMidnight, getTodayDateKey, isTodayPost, selectTodayStories, todayTimeZone } from "../../lib/today-stories";
import { postStoreEvent } from "../components/post-store";
import { favoriteStoreEvent } from "../components/favorite-store";
import styles from "./today.module.css";
import TodayStoryCard from "./today-story-card";
import TodayPollPreview from "./today-poll-preview";

type Channel = "All" | "Current Events" | "Conspiracy" | "News";
const channels: Channel[] = ["All", "Current Events", "Conspiracy", "News"];
export default function TodayBoard() {
  const [posts, setPosts] = useState<BayPost[]>([]);
  const [favoriteCounts, setFavoriteCounts] = useState<Record<string, number>>({});
  const [now, setNow] = useState<Date | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [favoritesUnavailable, setFavoritesUnavailable] = useState(false);
  const [refreshVersion, setRefreshVersion] = useState(0);
  useEffect(() => {
    let mounted = true;
    let pending = false;
    let midnightTimer: ReturnType<typeof setTimeout>;
    const abortController = new AbortController();
    async function refresh() {
      if (pending || document.visibilityState === "hidden") return;
      pending = true;
      const snapshotTime = new Date();
      setNow(snapshotTime);
      try {
        const responses = await Promise.all(["daily-food", "theory", "top-story"].map(async (category) => {
          const response = await fetch(`/api/posts?category=${category}&scope=active&include=engagement`, { cache: "no-store", signal: abortController.signal });
          if (!response.ok) throw new Error("Stories unavailable");
          const data = (await response.json()) as { posts?: BayPost[] };
          if (!Array.isArray(data.posts)) throw new Error("Stories unavailable");
          return data.posts;
        }));
        const nextPosts = responses.flat().filter((post) => isTodayPost(post, snapshotTime));
        const counts: Record<string, number> = {};
        let countsUnavailable = false;
        for (let index = 0; index < nextPosts.length; index += 75) {
          const ids = nextPosts.slice(index, index + 75).map((post) => post.id).join(",");
          try {
            const response = await fetch(`/api/saved-posts?counts=true&ids=${encodeURIComponent(ids)}`, { cache: "no-store", signal: abortController.signal });
            if (!response.ok) throw new Error("Favorites unavailable");
            const data = (await response.json()) as { counts?: Record<string, number> };
            if (!data.counts) throw new Error("Favorites unavailable");
            Object.assign(counts, data.counts);
          } catch (error) {
            if (abortController.signal.aborted) throw error;
            countsUnavailable = true;
          }
        }
        if (!mounted) return;
        setPosts(nextPosts); setFavoriteCounts(counts); setFavoritesUnavailable(countsUnavailable); setState("ready");
      } catch { if (mounted) setState("error"); }
      finally { pending = false; }
    }
    function scheduleMidnight() {
      midnightTimer = setTimeout(() => { setNow(new Date()); void refresh(); scheduleMidnight(); }, Math.max(1000, getNextTodayMidnight(new Date()) - Date.now() + 50));
    }
    function handleVisibility() { if (document.visibilityState === "visible") void refresh(); }
    void refresh(); scheduleMidnight();
    const interval = setInterval(() => void refresh(), 60_000);
    document.addEventListener("visibilitychange", handleVisibility);
    for (const event of ["focus", postStoreEvent, favoriteStoreEvent, "bay-space-auth"]) window.addEventListener(event, handleVisibility);
    return () => {
      mounted = false; abortController.abort(); clearTimeout(midnightTimer); clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibility);
      for (const event of ["focus", postStoreEvent, favoriteStoreEvent, "bay-space-auth"]) window.removeEventListener(event, handleVisibility);
    };
  }, [refreshVersion]);
  return <TodayView posts={posts} favoriteCounts={favoriteCounts} now={now} state={state} favoritesUnavailable={favoritesUnavailable} onRetry={() => { setState("loading"); setRefreshVersion(version => version + 1); }} />;
}

type TodayViewProps = {
  posts: BayPost[];
  favoriteCounts: Record<string, number>;
  now: Date | null;
  state: "loading" | "ready" | "error";
  favoritesUnavailable: boolean;
  onRetry: () => void;
};

export function TodayView({ posts, favoriteCounts, now, state, favoritesUnavailable, onRetry }: TodayViewProps) {
  const [channel, setChannel] = useState<Channel>("All");
  const stories = useMemo(() => now ? selectTodayStories(posts, now, favoriteCounts) : [], [posts, now, favoriteCounts]);
  const filteredStories = stories.filter(({ category }) => channel === "All" || category.channel === channel);
  const leaders = filteredStories.filter((story): story is typeof story & { post: BayPost } => story.post !== null)
    .sort((left, right) => right.interactions - left.interactions ||
      Date.parse(right.post.createdAt) - Date.parse(left.post.createdAt) || left.post.id.localeCompare(right.post.id));
  const featured = leaders[0] ?? filteredStories.find(({ category }) => category.channel === "News") ?? filteredStories[0];
  const remainingStories = [...leaders, ...filteredStories.filter(({ post }) => post === null)]
    .filter(({ category }) => category.id !== featured?.category.id);
  const dateLabel = now ? new Intl.DateTimeFormat("en-US", {
    timeZone: todayTimeZone, month: "long", day: "numeric", weekday: "long",
  }).format(now) : "Your daily view";

  return (
    <section className={styles.page} aria-labelledby="today-title">
      <header className={styles.hero}>
        <div className={styles.heroCopy}>
          <p className={styles.eyebrow}><span aria-hidden="true" />{dateLabel}</p>
          <h1 id="today-title">Today.</h1>
          <p className={styles.intro}>The day’s leading stories, one from every category.</p>
          <div className={styles.heroLinks}>
            <a href="#today-categories" className={styles.primaryLink}>Explore today <span aria-hidden="true">↗</span></a>
            <Link href="/library?year=2026">Open the 2026 archive <span aria-hidden="true">↗</span></Link>
          </div>
        </div>
      </header>
      <div className={styles.sectionHeading} id="today-categories">
        <div><p className={styles.eyebrow}>The daily view</p><h2>Across Bay Space.</h2></div>
        {state === "ready" ? <span className={styles.liveStatus}>{stories.length} categories</span> : null}
      </div>
      <div className={styles.filters} aria-label="Filter today by channel">
        {channels.map(item => <button type="button" key={item} aria-pressed={channel === item} onClick={() => setChannel(item)}>{item}</button>)}
      </div>
      <p className={styles.method}>Leading stories by recorded views, comments, votes, saves, and shares. Published today only · Pacific time.</p>
      {favoritesUnavailable && state === "ready" ? <p className={styles.notice}>Save counts are temporarily unavailable. Other recorded interactions are included.</p> : null}
      {state === "loading" ? <div className={styles.status} role="status"><span className={styles.loadingOrb} aria-hidden="true" />Finding today’s stories…</div> : null}
      {state === "error" ? <div className={styles.status} role="alert"><h3>Today’s stories couldn’t load.</h3><p>Please try again in a moment.</p><button type="button" onClick={onRetry}>Try again</button></div> : null}
      {state === "ready" && featured ? (
        <div className={styles.populatedFeed}>
          <TodayStoryCard {...featured} featured />
          <div className={styles.storyRows}>
            {remainingStories.map(story => <TodayStoryCard key={story.category.id} {...story} />)}
          </div>
          {channel === "All" ? <TodayPollPreview /> : null}
        </div>
      ) : null}
      <p className={styles.archiveNote}>A new day brings a new selection. Previous stories remain in their channel’s All posts view. <Link href="/library?year=2026">2026 lives in the Library.</Link></p>
      <span className={styles.srOnly}>{now ? `Showing ${getTodayDateKey(now)} in ${todayTimeZone}` : "Loading today"}</span>
    </section>
  );
}
