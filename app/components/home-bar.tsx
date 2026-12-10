"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type MouseEvent, useEffect, useRef, useState } from "react";
import { canAccessCrypti } from "../../lib/bay-space-roles";
import type { BayMember } from "../../lib/bay-space-types";
import LegacyHomeBar from "./home-bar-legacy";
import MemberLookup from "./member-lookup";
import { openLoginEvent } from "./guest-vote-prompt";
import styles from "./future-home-bar.module.css";

type HomeBarProps = { guestMode?: boolean; mobileOnly?: boolean };
type IconName = "crypti" | "theory" | "today" | "events" | "polls";
const tabs: { href: string; label: string; icon: IconName; related?: string[] }[] = [
  { href: "/facts-on-news", label: "Current Events", icon: "events", related: ["/daily-food", "/news"] },
  { href: "/today", label: "Now", icon: "today" },
  { href: "/theories", label: "Conspiracy", icon: "theory" },
  { href: "/polls", label: "Polls", icon: "polls" },
];

function isInSection(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function NavIcon({ name }: { name: IconName }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
      {name === "crypti" ? <><path d="m16 3 11 13-11 13L5 16 16 3Z" /><path d="M11 16h10m-5-5v10" /></> : null}
      {name === "theory" ? <><path d="M3 16s5-8 13-8 13 8 13 8-5 8-13 8S3 16 3 16Z" /><circle cx="16" cy="16" r="4" /><path d="m23 5 2-2M7 5 5 3" /></> : null}
      {name === "today" ? <><ellipse cx="16" cy="17" rx="13" ry="4" /><path d="M9 15a7 7 0 0 1 14 0M10 24l-3 4m9-3v4m6-5 3 4" /><path d="M11 17h.01M16 18h.01M21 17h.01" strokeWidth="2.5" /></> : null}
      {name === "events" ? <><circle cx="16" cy="16" r="10" /><ellipse cx="16" cy="16" rx="5" ry="10" /><path d="M6 16h20M9 9c4 3 10 3 14 0M9 23c4-3 10-3 14 0" /></> : null}
      {name === "polls" ? <><path d="M7 27V15h4v12m3 0V6h4v21m3 0V11h4v16M4 27h24" /><path d="m7 8 4-4" /></> : null}
    </svg>
  );
}

function FutureHomeBar() {
  const pathname = usePathname();
  const [member, setMember] = useState<BayMember | null>(null);
  const [showUnlock, setShowUnlock] = useState(false);
  const [showLogin, setShowLogin] = useState(false);
  const unlockRef = useRef<HTMLDivElement>(null);
  const loginRef = useRef<HTMLDivElement>(null);
  const loginButtonRef = useRef<HTMLButtonElement>(null);
  const lockButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    function openLogin() { setShowUnlock(false); setShowLogin(true); }
    window.addEventListener(openLoginEvent, openLogin);
    return () => window.removeEventListener(openLoginEvent, openLogin);
  }, []);

  useEffect(() => {
    let mounted = true;
    async function syncMember() {
      try {
        const response = await fetch("/api/me", { cache: "no-store" });
        const data = response.ok ? await response.json() as { member?: BayMember | null } : null;
        if (mounted) setMember(data?.member ?? null);
      } catch {
        if (mounted) setMember(null);
      }
    }
    void syncMember();
    window.addEventListener("bay-space-auth", syncMember);
    window.addEventListener("storage", syncMember);
    return () => {
      mounted = false;
      window.removeEventListener("bay-space-auth", syncMember);
      window.removeEventListener("storage", syncMember);
    };
  }, []);

  useEffect(() => {
    if (!showUnlock && !showLogin) return;
    function dismiss(event: PointerEvent) {
      if (!unlockRef.current?.contains(event.target as Node)) setShowUnlock(false);
      if (!loginRef.current?.contains(event.target as Node)) setShowLogin(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setShowUnlock(false);
        setShowLogin(false);
        if (showUnlock) lockButtonRef.current?.focus();
        if (showLogin) loginButtonRef.current?.focus();
      }
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, [showUnlock, showLogin]);

  useEffect(() => {
    if (showLogin) loginRef.current?.querySelector<HTMLInputElement>("input")?.focus();
    if (showUnlock) unlockRef.current?.querySelector<HTMLButtonElement>('button[aria-label="Close +Crypti message"]')?.focus();
  }, [showLogin, showUnlock]);

  const briefingHref = member ? `/briefing-room?member=${encodeURIComponent(member.member)}` : "/briefing-room";
  const cryptiAccess = canAccessCrypti(member);
  const inBriefingRoom = isInSection(pathname, "/briefing-room");

  function navigate(event: MouseEvent<HTMLAnchorElement>, href: string) {
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    window.dispatchEvent(new Event("bay-space-minimize-posts"));
    if (pathname === href && (href === "/theories" || href === "/facts-on-news")) {
      event.preventDefault();
      window.dispatchEvent(new Event("bay-space-return-to-feed-home"));
    }
  }

  return (
    <header className={styles.header}>
      <div className={styles.masthead}>
        <div className={styles.cryptiSlot} ref={unlockRef}>
          {cryptiAccess ? (
            <Link href="/crypti" className={`${styles.tab} ${styles.crypti} ${styles.cornerCrypti}`} aria-label="+Crypti">
              <NavIcon name="crypti" /><span>+Crypti</span>
            </Link>
          ) : (
            <button ref={lockButtonRef} type="button" className={`${styles.tab} ${styles.crypti} ${styles.cornerCrypti}`} aria-label="+Crypti — learn how to unlock" aria-haspopup="dialog" aria-expanded={showUnlock} onClick={() => { setShowLogin(false); setShowUnlock(open => !open); }}>
              <NavIcon name="crypti" /><span>+Crypti <svg className={styles.lock} viewBox="0 0 12 12" aria-hidden="true" fill="none" stroke="currentColor"><rect x="3" y="5" width="6" height="5" rx="1" /><path d="M4 5V3a2 2 0 0 1 4 0v2" /></svg></span>
            </button>
          )}
          {showUnlock && !cryptiAccess ? (
            <div role="dialog" aria-label="Unlock +Crypti" className={styles.unlockBubble}>
              <button type="button" aria-label="Close +Crypti message" className={styles.close} onClick={() => { setShowUnlock(false); lockButtonRef.current?.focus(); }}>×</button>
              <span className={styles.bubbleEyebrow}>A little further out</span>
              <h2>Unlock +Crypti</h2>
              <p>Read posts, comment, and interact to level up and unlock this.</p>
              <Link href={member ? `${briefingHref}&panel=rank` : "/join-the-circle"} onClick={() => setShowUnlock(false)}>{member ? "See your progress" : "Join the circle"}<span aria-hidden="true">↗</span></Link>
            </div>
          ) : null}
        </div>
        <div className={styles.headerLinks}>
          <Link href="/library" aria-current={pathname.startsWith("/library") ? "page" : undefined}>Library</Link>
          <Link href={briefingHref} aria-current={inBriefingRoom ? "page" : undefined}>Briefing Room</Link>
          {member ? (
            <Link href={`/profile/${member.member}`} className={styles.account}>My profile<span aria-hidden="true">↗</span></Link>
          ) : (
            <div className={styles.loginSlot} ref={loginRef}>
              <button ref={loginButtonRef} type="button" className={styles.account} aria-haspopup="dialog" aria-expanded={showLogin} onClick={() => { setShowUnlock(false); setShowLogin(open => !open); }}>Log in<span aria-hidden="true">↗</span></button>
              {showLogin ? (
                <div className={`${styles.unlockBubble} ${styles.loginBubble}`} role="dialog" aria-label="Log in">
                  <button className={styles.close} type="button" aria-label="Close login" onClick={() => { setShowLogin(false); loginButtonRef.current?.focus(); }}>×</button>
                  <h2>Welcome back</h2>
                  <MemberLookup variant="welcome" />
                  <Link href="/join-the-circle">Create an account<span aria-hidden="true">↗</span></Link>
                </div>
              ) : null}
            </div>
          )}
        </div>
      </div>
      <nav aria-label="Main navigation" className={`${styles.navigation} bay-mobile-navigation`}>
        <div className={styles.slot}>
          <Link href={briefingHref} aria-label="Bay Space — Briefing Room" aria-current={inBriefingRoom ? "page" : undefined} className={`${styles.tab} ${styles.baySpaceTab}`} onClick={(event) => {
            if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
            window.dispatchEvent(new Event("bay-space-minimize-posts"));
            if (inBriefingRoom) {
              event.preventDefault();
              window.dispatchEvent(new Event("bay-space-return-to-briefing-room"));
            }
          }}>
            <span className={styles.brand} aria-hidden="true"><Image src="/brand/bay-space-logo.png" alt="" width={1148} height={736} priority /></span>
            <span>Bay Space</span>
          </Link>
        </div>
        {tabs.map(tab => {
          const active = isInSection(pathname, tab.href) ||
            tab.related?.some(href => isInSection(pathname, href));
          return (
            <div className={styles.slot} key={tab.href}>
              <Link href={tab.href} onClick={event => navigate(event, tab.href)} aria-current={active ? "page" : undefined} className={styles.tab}>
                <NavIcon name={tab.icon} /><span>{tab.label}</span>
              </Link>
            </div>
          );
        })}
      </nav>
    </header>
  );
}

export default function HomeBar(props: HomeBarProps) {
  const pathname = usePathname();
  // +Crypti intentionally keeps its original theme and navigation behavior.
  if (pathname === "/crypti" || pathname.startsWith("/crypti/")) return <LegacyHomeBar {...props} />;
  return <FutureHomeBar />;
}
