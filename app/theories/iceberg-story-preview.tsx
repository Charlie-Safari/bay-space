"use client";

import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import type { MonthlyIcebergSignal } from "./monthly-iceberg-layout";
import styles from "./iceberg-story-preview.module.css";

const openDuration = 1850;
const returnDuration = 760;

export default function IcebergStoryPreview({ story, onContinue, onDismiss }: {
  story: MonthlyIcebergSignal;
  onContinue: (id: string) => void;
  onDismiss: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const timer = useRef<number>(null);
  const exiting = useRef(false);
  const [exit, setExit] = useState<"open" | "return" | null>(null);
  const titleId = useId();
  const letters = Array.from(story.title);
  const letterDelay = Math.min(38, 840 / Math.max(1, letters.length));

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
      dialog?.close();
    };
  }, []);

  function chiselAway(action: "open" | "return") {
    if (exiting.current) return;
    exiting.current = true;

    function complete() {
      dialogRef.current?.close();
      if (action === "open") onContinue(story.id);
      else onDismiss();
    }

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      complete();
      return;
    }
    setExit(action);
    timer.current = window.setTimeout(complete, action === "open" ? openDuration : returnDuration);
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className={styles.dialog}
      data-exit={exit ?? undefined}
      style={{ "--chisel-duration": `${exit === "return" ? returnDuration : openDuration}ms` } as CSSProperties}
      onCancel={(event) => { event.preventDefault(); chiselAway("return"); }}
      onClick={(event) => { if (event.target === event.currentTarget) chiselAway("return"); }}
    >
      <div className={styles.scene}>
        <div className={styles.ice} aria-hidden="true" />
        <div className={styles.dust} aria-hidden="true" />
        <div className={styles.content}>
          <p className={styles.category}>{story.category}</p>
          <h2 id={titleId} className={styles.title} aria-label={story.title}>
            <span aria-hidden="true">
              {letters.map((letter, index) => (
                <span key={index} className={styles.glyph} style={{ "--etch-delay": `${Math.round(index * letterDelay)}ms` } as CSSProperties}>{letter}</span>
              ))}
            </span>
          </h2>
          <div className={styles.actions}>
            <button type="button" className={styles.back} aria-disabled={Boolean(exit)} onClick={() => chiselAway("return")}>
              Back to iceberg
            </button>
            <button type="button" className={styles.continue} aria-disabled={Boolean(exit)} onClick={() => chiselAway("open")}>
              Continue to story? <span aria-hidden="true">→</span>
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
