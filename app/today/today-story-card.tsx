import Image from "next/image";
import Link from "next/link";
import { getPostTopicTags } from "../../lib/bay-space-tags";
import type { FeaturedStory } from "../../lib/today-featured";
import { getTodayPostHref } from "../../lib/today-stories";
import aboveWaterline from "../../public/brand/current-events-mountain.png";
import belowSurface from "../../public/brand/conspiracy-below-surface.webp";
import styles from "./today-story-card.module.css";

export default function TodayStoryCard({ post, category, interactions, selection }: FeaturedStory) {
  const isConspiracy = category.channel === "Conspiracy";
  const tags = post ? getPostTopicTags(post).slice(0, 3) : [];
  const points = Number.isFinite(interactions) ? Math.max(0, interactions) : 0;
  const selectionLabel = selection === "week" ? " · This week’s leader" :
    selection === "month" ? " · December standout" : "";

  return (
    <Link
      href={post ? getTodayPostHref(post) : category.href}
      className={styles.card}
      data-channel={category.channel}
    >
      <div className={styles.artwork}>
        <Image
          src={isConspiracy ? belowSurface : aboveWaterline}
          alt=""
          fill
          sizes="(max-width: 380px) 88px, (max-width: 700px) 124px, 210px"
        />
      </div>
      <div className={styles.body}>
        <p className={styles.featureBadge}>Featured today</p>
        <p className={styles.category}>
          <strong>{category.channel}</strong>
          <span>{isConspiracy ? "Below the surface" : "Above the waterline"}</span>
        </p>
        <h3>{post?.title ?? "(STAY TUNED)"}</h3>
        {tags.length ? <ul className={styles.tags} aria-label="Story topics">{tags.map((tag, index) => <li key={`${tag}-${index}`}>{tag}</li>)}</ul> : null}
        <div className={styles.footer}>
          <span>{post ? `${points.toLocaleString("en-US")} points${selectionLabel}` : "Awaiting a story"}</span>
          <span className={styles.readStory}>{post ? "Read story" : "Explore category"} <span aria-hidden="true">↗</span></span>
        </div>
      </div>
    </Link>
  );
}
