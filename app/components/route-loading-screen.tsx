"use client";

import { usePathname } from "next/navigation";
import MatrixLoadingScreen from "./matrix-loading-screen";
import styles from "./route-loading-screen.module.css";

export default function RouteLoadingScreen() {
  const pathname = usePathname();
  if (pathname === "/crypti" || pathname.startsWith("/crypti/")) return <MatrixLoadingScreen />;

  return (
    <div className={styles.screen} role="status" aria-live="polite" aria-busy="true">
      <div className={styles.orbit} aria-hidden="true"><span /></div>
      <p>Bay Space</p>
      <span className={styles.caption}>Opening your next perspective</span>
    </div>
  );
}
