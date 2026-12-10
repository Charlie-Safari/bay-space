"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import styles from "./guest-vote-prompt.module.css";

export const guestVotePromptEvent = "bay-space-guest-vote";
export const openLoginEvent = "bay-space-open-login";

export function requestGuestVoteLogin() {
  window.dispatchEvent(new Event(guestVotePromptEvent));
}

export default function GuestVotePrompt() {
  const pathname = usePathname();
  const [openOnPath, setOpenOnPath] = useState<string | null>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const visible = openOnPath === pathname;

  useEffect(() => {
    function show() {
      triggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setOpenOnPath(pathname);
    }
    function hide() { setOpenOnPath(null); }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape" && visible) {
        hide();
        triggerRef.current?.focus();
      }
    }
    window.addEventListener(guestVotePromptEvent, show);
    window.addEventListener("bay-space-auth", hide);
    window.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener(guestVotePromptEvent, show);
      window.removeEventListener("bay-space-auth", hide);
      window.removeEventListener("keydown", escape);
    };
  }, [pathname, visible]);

  if (!visible) return null;
  return (
    <aside className={styles.bubble} aria-label="Log in to vote" role="status">
      <button type="button" className={styles.close} aria-label="Dismiss voting login message" onClick={() => { setOpenOnPath(null); triggerRef.current?.focus(); }}>×</button>
      <span className={styles.icon} aria-hidden="true">✦</span>
      <div>
        <p>Trying to vote?</p>
        <button type="button" className={styles.login} onClick={() => { setOpenOnPath(null); window.dispatchEvent(new Event(openLoginEvent)); }}>Log in, it’s free! <span aria-hidden="true">↗</span></button>
        <Link href="/join-the-circle" className={styles.join} onClick={() => setOpenOnPath(null)}>New here? Create an account</Link>
      </div>
    </aside>
  );
}
