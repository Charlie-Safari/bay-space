"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { BayPost } from "../../lib/bay-space-types";
import { isDecember2026 } from "../../lib/post-era";
import { getNextTodayMidnight, getTodayDateKey, todayTimeZone } from "../../lib/today-stories";
import { selectFeaturedStories } from "../../lib/today-featured";
import { postStoreEvent } from "../components/post-store";
import { favoriteStoreEvent } from "../components/favorite-store";
import styles from "./today.module.css";
import TodayStoryCard from "./today-story-card";
import TodayPollPreview from "./today-poll-preview";

export default function TodayBoard() {
  const [posts, setPosts] = useState<BayPost[]>([]);
  const [favoriteCounts, setFavoriteCounts] = useState<Record<string, number>>({});
  const [now, setNow] = useState<Date | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [dailyPoints, setDailyPoints] = useState<Record<string, number>>({});
  const [weeklyPoints, setWeeklyPoints] = useState<Record<string, number>>({});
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
        const response = await fetch("/api/today", { cache: "no-store", signal: abortController.signal });
        if (!response.ok) throw new Error("Stories unavailable");
        const data = await response.json() as { posts: BayPost[]; favorites: Record<string, number>; dailyPoints: Record<string, number>; weeklyPoints: Record<string, number> };
        if (!Array.isArray(data.posts)) throw new Error("Stories unavailable");
        if (!mounted) return;
        setPosts(data.posts); setFavoriteCounts(data.favorites); setDailyPoints(data.dailyPoints); setWeeklyPoints(data.weeklyPoints); setState("ready");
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
  return <TodayView posts={posts} favoriteCounts={favoriteCounts} now={now} state={state} dailyPoints={dailyPoints} weeklyPoints={weeklyPoints} onRetry={() => { setState("loading"); setRefreshVersion(version => version + 1); }} />;
}

type TodayViewProps = {
  posts: BayPost[];
  favoriteCounts: Record<string, number>;
  now: Date | null;
  state: "loading" | "ready" | "error";
  dailyPoints?: Record<string, number>;
  weeklyPoints?: Record<string, number>;
  favoritesUnavailable?: boolean;
  onRetry: () => void;
};

export function TodayView({ posts, favoriteCounts, dailyPoints = {}, weeklyPoints = {}, now, state, onRetry }: TodayViewProps) {
  const stories = useMemo(() => now ? selectFeaturedStories(posts, now, favoriteCounts, dailyPoints, weeklyPoints) : [], [posts, now, favoriteCounts, dailyPoints, weeklyPoints]);
  const dateLabel = now ? new Intl.DateTimeFormat("en-US", {
    timeZone: todayTimeZone, month: "long", day: "numeric", weekday: "long",
  }).format(now) : "Your daily view";

  return (
    <section className={styles.page} aria-labelledby="today-title">
      <header className={styles.hero}>
        <div className={styles.heroCopy}>
          <p className={styles.eyebrow}><span aria-hidden="true" />{dateLabel}</p>
          <h1 id="today-title">Today.</h1>
          <p className={styles.intro}>Three signals. Current Events, Conspiracy, and the community poll.</p>
          <div className={styles.heroLinks}>
            <a href="#today-categories" className={styles.primaryLink}>Explore today <span aria-hidden="true">↗</span></a>
            <Link href="/library?year=2026">Open the 2026 archive <span aria-hidden="true">↗</span></Link>
          </div>
        </div>
      </header>
      <div className={styles.sectionHeading} id="today-categories">
        <div><p className={styles.eyebrow}>The daily view</p><h2>Across Bay Space.</h2></div>
        {state === "ready" ? <span className={styles.liveStatus}>3 featured picks</span> : null}
      </div>
      <p className={styles.method}>
        Today’s new stories and recorded engagement come first. On quiet days, the week’s highest-scoring story holds the spot.
        {now && isDecember2026(now) ? " If the week is quiet too, a December standout fills in." : ""} Pacific time.
      </p>
      {state === "loading" ? <div className={styles.status} role="status"><span className={styles.loadingOrb} aria-hidden="true" />Finding today’s stories…</div> : null}
      {state === "error" ? <div className={styles.status} role="alert"><h3>Today’s stories couldn’t load.</h3><p>Please try again in a moment.</p><button type="button" onClick={onRetry}>Try again</button></div> : null}
      {state === "ready" ? (
        <div className={styles.populatedFeed}>
          {stories.map(story => <TodayStoryCard key={story.category.id} {...story} />)}
        </div>
      ) : null}
      <TodayPollPreview />
      <p className={styles.archiveNote}>A new day brings a new selection. Previous stories remain in their channel’s All posts view. <Link href="/library?year=2026">2026 lives in the Library.</Link></p>
      <span className={styles.srOnly}>{now ? `Showing ${getTodayDateKey(now)} in ${todayTimeZone}` : "Loading today"}</span>
    </section>
  );
}
