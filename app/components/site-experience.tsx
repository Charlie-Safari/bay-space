"use client";

import { usePathname } from "next/navigation";
import { type ReactNode, useEffect, useRef } from "react";
import styles from "./site-experience.module.css";
import GuestVotePrompt from "./guest-vote-prompt";

/** Keep +Crypti's original theme completely outside the new visual scope. */
export default function SiteExperience({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const fieldRef = useRef<HTMLDivElement>(null);
  const isCrypti = pathname === "/crypti" || pathname.startsWith("/crypti/");

  useEffect(() => {
    if (isCrypti) return;
    const field = fieldRef.current;
    if (!field) return;

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let pointerX = 0;
    let pointerY = 0;

    function draw() {
      frame = 0;
      if (motion.matches || !field) return;
      const scrollDepth = Math.min(window.scrollY, 1200) * 0.025;
      field.style.setProperty("--depth-x", `${pointerX.toFixed(2)}px`);
      field.style.setProperty("--depth-y", `${(pointerY - scrollDepth).toFixed(2)}px`);
    }

    function schedule() {
      if (!frame) frame = window.requestAnimationFrame(draw);
    }

    function move(event: PointerEvent) {
      if (event.pointerType === "touch") return;
      pointerX = (event.clientX / window.innerWidth - 0.5) * 24;
      pointerY = (event.clientY / window.innerHeight - 0.5) * 18;
      schedule();
    }

    function reset() {
      pointerX = 0;
      pointerY = 0;
      if (field) {
        field.style.setProperty("--depth-x", "0px");
        field.style.setProperty("--depth-y", "0px");
      }
    }

    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("scroll", schedule, { passive: true });
    motion.addEventListener("change", reset);
    schedule();

    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("scroll", schedule);
      motion.removeEventListener("change", reset);
    };
  }, [isCrypti]);

  if (isCrypti) return children;

  return (
    <div className={`bay-future ${styles.experience}`}>
      <div ref={fieldRef} className={styles.depthField} aria-hidden="true">
        <div className={styles.halo} />
        <div className={styles.aperture} />
        <div className={styles.orbit} />
        <div className={styles.stars} />
        <div className={styles.horizon} />
      </div>
      <div className={styles.content}>{children}</div>
      <GuestVotePrompt key={pathname} />
    </div>
  );
}
