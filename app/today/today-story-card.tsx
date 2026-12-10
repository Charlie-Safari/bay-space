"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import type { BayPost } from "../../lib/bay-space-types";
import { getPostTopicTags } from "../../lib/bay-space-tags";
import { getTodayPostHref, type TodayCategory } from "../../lib/today-stories";
import styles from "./today-story-card.module.css";

type TodayStoryCardProps = {
  post: BayPost | null;
  category: TodayCategory;
  interactions: number;
  featured?: boolean;
  selection?: "today" | "week";
};

function getStoryImage(post: BayPost) {
  for (const key of ["imageUrl", "thumbnailUrl", "coverImage"]) {
    const value = post.meta?.[key];
    if (typeof value !== "string") continue;
    const source = value.trim();
    if (!source || source.includes("\\")) continue;
    if (source.startsWith("/") && !source.startsWith("//")) return source;
    try {
      const url = new URL(source);
      if (url.protocol === "https:" && !url.username && !url.password) return url.href;
    } catch {
      // Unsupported metadata falls back to a category illustration.
    }
  }
  return "";
}

function CategoryArtwork({ category }: { category: TodayCategory }) {
  return (
    <div className={styles.artwork} data-channel={category.channel} aria-hidden="true">
      <span className={styles.artHalo} />
      <svg className={styles.artDrawing} viewBox="0 0 200 200" fill="none">
        {category.channel === "Conspiracy" ? (
          <>
            <path d="M18 100c25-36 52-54 82-54s57 18 82 54c-25 36-52 54-82 54s-57-18-82-54Z" />
            <circle cx="100" cy="100" r="34" />
            <circle cx="100" cy="100" r="17" className={styles.artCore} />
            <path d="M100 22v13m0 130v13M22 48l12 9m132 86 12 9M22 152l12-9m132-86 12-9" />
          </>
        ) : category.channel === "News" ? (
          <>
            <path d="m100 24 67 38v76l-67 38-67-38V62l67-38Z" />
            <path d="m33 62 67 38 67-38M100 100v76m0-152v76m-67 38 67-38 67 38" />
            <circle cx="100" cy="100" r="27" className={styles.artCore} />
            <ellipse cx="100" cy="100" rx="88" ry="29" transform="rotate(-24 100 100)" />
          </>
        ) : (
          <>
            <circle cx="100" cy="100" r="52" />
            <ellipse cx="100" cy="100" rx="80" ry="24" transform="rotate(-28 100 100)" />
            <ellipse cx="100" cy="100" rx="28" ry="52" transform="rotate(24 100 100)" />
            <path d="M52 81c24 10 51 15 96 7m-94 28c28 14 55 14 92 4" />
            <circle cx="164" cy="65" r="6" className={styles.artCore} />
          </>
        )}
      </svg>
      <span className={styles.artLabel}>{category.label}</span>
    </div>
  );
}

export default function TodayStoryCard({ post, category, interactions, featured = false, selection }: TodayStoryCardProps) {
  const imageSource = post ? getStoryImage(post) : "";
  const [failedSource, setFailedSource] = useState("");
  const tags = post ? getPostTopicTags(post).slice(0, 3) : [];
  const interactionCount = Number.isFinite(interactions) ? Math.max(0, interactions) : 0;

  return (
    <Link
      href={post ? getTodayPostHref(post) : category.href}
      className={`${styles.card} ${featured ? styles.featured : styles.compact}`}
      data-channel={category.channel}
    >
      <div className={styles.visual}>
        {imageSource && failedSource !== imageSource ? (
          <Image
            src={imageSource}
            alt=""
            width={960}
            height={640}
            sizes={featured ? "(max-width: 700px) 100vw, 50vw" : "(max-width: 700px) 96px, 120px"}
            unoptimized
            className={styles.image}
            onError={() => setFailedSource(imageSource)}
          />
        ) : <CategoryArtwork category={category} />}
        {featured ? <span className={styles.featureBadge}>Featured today</span> : null}
      </div>
      <div className={styles.body}>
        <p className={styles.category}><span>{category.channel}</span>{category.label !== category.channel ? <><span aria-hidden="true">/</span>{category.label}</> : null}</p>
        <h3>{post?.title ?? "(STAY TUNED)"}</h3>
        {tags.length ? <ul className={styles.tags} aria-label="Story topics">{tags.map((tag, index) => <li key={`${tag}-${index}`}>{tag}</li>)}</ul> : null}
        <div className={styles.footer}>
          <span className={styles.interactions}>{post ? `${interactionCount.toLocaleString("en-US")} ${selection ? "points" : interactionCount === 1 ? "interaction" : "interactions"}${selection === "week" ? " · This week’s leader" : ""}` : "Awaiting a story"}</span>
          {featured ? <span className={styles.readStory}>{post ? "Read story" : "Explore category"} <span aria-hidden="true">↗</span></span> : null}
        </div>
      </div>
      {!featured ? <span className={styles.arrow} aria-hidden="true">↗</span> : null}
    </Link>
  );
}
