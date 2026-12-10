"use client";

import { type ButtonHTMLAttributes, useEffect, useId, useRef, useState } from "react";
import styles from "./coming-soon-button.module.css";

type ComingSoonButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type" | "onClick">;

/** An unavailable action: no destination, clipboard operation, or network request. */
export default function ComingSoonButton({ children, ...props }: ComingSoonButtonProps) {
  const [notice, setNotice] = useState(0);
  const [placement, setPlacement] = useState({ below: false, right: false });
  const messageId = useId();
  const dismissRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const soundStopRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const audioRef = useRef<AudioContext | null>(null);

  useEffect(() => () => {
    if (dismissRef.current) clearTimeout(dismissRef.current);
    if (soundStopRef.current) clearTimeout(soundStopRef.current);
    void audioRef.current?.close().catch(() => undefined);
  }, []);

  function respond(button: HTMLButtonElement) {
    const rect = button.getBoundingClientRect();
    setPlacement({ below: rect.top < 70, right: rect.left > window.innerWidth - 180 });
    if (dismissRef.current) clearTimeout(dismissRef.current);
    setNotice(current => current + 1);
    dismissRef.current = setTimeout(() => setNotice(0), 2000);

    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      button.animate([0, -2, 2, -2, 2, 0].map(x => ({ transform: `translateX(${x}px)` })), { duration: 180 });
      try { navigator.vibrate?.([25, 15, 25]); } catch { /* Haptics are optional. */ }
    }

    if (soundStopRef.current) clearTimeout(soundStopRef.current);
    void audioRef.current?.close().catch(() => undefined);
    audioRef.current = null;
    try {
      if (!window.AudioContext) return;
      const context = new AudioContext();
      audioRef.current = context;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(110, context.currentTime);
      oscillator.frequency.exponentialRampToValueAtTime(85, context.currentTime + .18);
      gain.gain.setValueAtTime(0, context.currentTime);
      gain.gain.linearRampToValueAtTime(.025, context.currentTime + .025);
      gain.gain.exponentialRampToValueAtTime(.001, context.currentTime + .18);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start();
      oscillator.stop(context.currentTime + .2);
      void context.resume().catch(() => undefined);
      soundStopRef.current = setTimeout(() => {
        void context.close().catch(() => undefined);
        if (audioRef.current === context) audioRef.current = null;
      }, 250);
    } catch { /* The message still works when browser audio is unavailable. */ }
  }

  return (
    <span className={styles.anchor}>
      <button {...props} type="button" aria-describedby={notice ? messageId : undefined} onClick={event => respond(event.currentTarget)}>{children}</button>
      {notice ? <span key={notice} id={messageId} role="status" data-below={placement.below || undefined} data-right={placement.right || undefined} className={styles.bubble}>Coming soon</span> : null}
    </span>
  );
}
