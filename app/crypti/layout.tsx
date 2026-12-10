import type { ReactNode } from "react";
import HomeBar from "../components/home-bar";
import styles from "./crypti.module.css";

export default function CryptiLayout({ children }: { children: ReactNode }) {
  return (
    <main className={styles.page}>
      <HomeBar mobileOnly />
      <div className={styles.shell}>{children}</div>
    </main>
  );
}
