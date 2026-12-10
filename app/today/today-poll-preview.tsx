"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PollCard, type PollResponse } from "../polls/poll-board";
import styles from "./today-poll-preview.module.css";

/** The live poll uses the same voting, guest prompt, and rank rules as /polls. */
export default function TodayPollPreview() {
  const [data, setData] = useState<PollResponse | null>(null);
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(Date.now);
  const mountedRef = useRef(false);
  const requestRef = useRef<AbortController | null>(null);

  const refresh = useCallback(async () => {
    if (!mountedRef.current) return;
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;

    try {
      const response = await fetch("/api/polls", {
        cache: "no-store",
        signal: controller.signal,
      });
      if (!response.ok) throw new Error("Polls unavailable");
      const result = await response.json() as PollResponse;
      if (!Array.isArray(result.polls)) throw new Error("Polls unavailable");
      if (!mountedRef.current || controller.signal.aborted) return;
      setData(result);
      setFailed(false);
      setNow(Date.now());
    } catch {
      if (mountedRef.current && !controller.signal.aborted) { setData(null); setFailed(true); }
    } finally {
      if (requestRef.current === controller) requestRef.current = null;
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    const initialFrame = window.requestAnimationFrame(() => void refresh());
    const clock = window.setInterval(() => setNow(Date.now()), 1000);
    const pollRefresh = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 60_000);

    function syncVisible() {
      if (document.visibilityState === "visible") {
        setNow(Date.now());
        void refresh();
      }
    }

    document.addEventListener("visibilitychange", syncVisible);
    window.addEventListener("focus", syncVisible);
    window.addEventListener("bay-space-auth", syncVisible);

    return () => {
      mountedRef.current = false;
      window.cancelAnimationFrame(initialFrame);
      requestRef.current?.abort();
      window.clearInterval(clock);
      window.clearInterval(pollRefresh);
      document.removeEventListener("visibilitychange", syncVisible);
      window.removeEventListener("focus", syncVisible);
      window.removeEventListener("bay-space-auth", syncVisible);
    };
  }, [refresh]);

  const poll = useMemo(() => data?.polls.filter((candidate) => {
    const opensAt = Date.parse(candidate.opensAt);
    const closesAt = Date.parse(candidate.closesAt);
    return candidate.status === "open" &&
      Number.isFinite(opensAt) && Number.isFinite(closesAt) &&
      opensAt <= now && now < closesAt;
  }).sort((left, right) =>
    right.totalVotes - left.totalVotes ||
    Date.parse(right.createdAt) - Date.parse(left.createdAt) ||
    left.id.localeCompare(right.id),
  )[0] ?? null, [data, now]);

  // Remove the card at its exact closing boundary, including between clock ticks.
  useEffect(() => {
    if (!poll) return;
    const closesAt = Date.parse(poll.closesAt);
    const timer = window.setTimeout(() => setNow(Date.now()), Math.max(0, closesAt - Date.now() + 1));
    return () => window.clearTimeout(timer);
  }, [poll]);

  if (!data && !failed) return null;

  return (
    <section className={styles.preview} aria-labelledby="today-live-poll-title">
      <div className={styles.heading}>
        <div>
          <p><span aria-hidden="true" />The conversation continues</p>
          <h2 id="today-live-poll-title">Live poll</h2>
        </div>
        <Link href="/polls">View all polls <span aria-hidden="true">↗</span></Link>
      </div>
      {data && poll ? <PollCard key={poll.id} poll={poll} data={data} now={now} refresh={refresh} /> : (
        <div className={styles.placeholder}>
          <div className={styles.placeholderArt} aria-hidden="true"><span>?</span></div>
          <div><p>Community poll</p><h3>{failed ? "Polls are temporarily unavailable." : "(STAY TUNED)"}</h3><p>{failed ? "Please try again in a moment." : "New polls will appear here."}</p><Link href="/polls">Open polls <span aria-hidden="true">↗</span></Link></div>
        </div>
      )}
    </section>
  );
}
