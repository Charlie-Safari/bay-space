"use client";

import { useEffect, useRef } from "react";
import styles from "./iceberg-reflections.module.css";

export default function IcebergReflections({ banner = false }: { banner?: boolean }) {
  const layer = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = layer.current;
    const surface = element?.parentElement;
    if (!element || !surface) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let x = 0;
    let y = 0;

    const paint = () => {
      frame = 0;
      element.style.setProperty("--reflection-x", `${x}px`);
      element.style.setProperty("--reflection-y", `${y}px`);
      element.dataset.tracing = "true";
    };

    const follow = (event: PointerEvent) => {
      if (event.pointerType === "touch" || reducedMotion.matches) return;
      const rect = surface.getBoundingClientRect();
      x = event.clientX - rect.left;
      y = event.clientY - rect.top;
      if (!frame) frame = window.requestAnimationFrame(paint);
    };

    const clear = () => {
      window.cancelAnimationFrame(frame);
      frame = 0;
      delete element.dataset.tracing;
    };

    surface.addEventListener("pointermove", follow, { passive: true });
    surface.addEventListener("pointerleave", clear);
    reducedMotion.addEventListener("change", clear);
    return () => {
      clear();
      surface.removeEventListener("pointermove", follow);
      surface.removeEventListener("pointerleave", clear);
      reducedMotion.removeEventListener("change", clear);
    };
  }, []);

  return (
    <div ref={layer} className={styles.reflections} data-banner={banner || undefined} aria-hidden="true">
      <span className={styles.waterGlint} />
      <span className={styles.trace} />
    </div>
  );
}
