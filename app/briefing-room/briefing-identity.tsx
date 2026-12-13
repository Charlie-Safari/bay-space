import type { Ref } from "react";
import { getParticipationChecklist, type RankParticipation } from "../../lib/bay-space-promotion";
import {
  getBayRankConfig,
  getCryptiRankConfig,
  getNextBayPointRank,
  graduationTokenCost,
  type PromotionProgress,
} from "../../lib/bay-space-ranks";
import type { BayMember } from "../../lib/bay-space-types";
import styles from "./briefing-room.module.css";

type IdentityMember = Pick<BayMember, "name" | "member"> &
  Partial<Pick<BayMember, "rank" | "cryptiRank" | "lifetimePoints" | "bayoTokens">> & {
    rankParticipation?: RankParticipation;
  };

const count = new Intl.NumberFormat("en-US");

export default function BriefingIdentity({ member, promotion, oracleEligible, onRank, ref }: {
  member: IdentityMember;
  promotion: Pick<PromotionProgress, "label" | "pointsUntil"> | null;
  oracleEligible: boolean;
  onRank: () => void;
  ref: Ref<HTMLDetailsElement>;
}) {
  const rank = getCryptiRankConfig(member.cryptiRank) ?? getBayRankConfig(member.rank);
  const next = getNextBayPointRank(member.rank);
  const checklist = next && member.rankParticipation
    ? getParticipationChecklist(next.id, member.rankParticipation)
    : null;

  return (
    <details className={styles.identityBar} ref={ref}>
      <summary className={styles.identitySummary}>
        <span className={styles.identityRank}>
          <small>Level {rank.level}</small>
          {rank.label}
        </span>
        <span className={styles.identityName}>
          <strong>{member.name}</strong>
          <small>Explorer #{member.member}</small>
        </span>
        <span className={styles.progressToggle}>Progress</span>
      </summary>
      <div className={styles.progressBody}>
        <div className={styles.progressOverview}>
          <p><strong>{count.format(member.lifetimePoints ?? 0)}</strong> lifetime points</p>
          {oracleEligible ? (
            <p>Oracle Badge required for the final promotion</p>
          ) : promotion ? (
            <p><strong>{count.format(promotion.pointsUntil)}</strong> points until {promotion.label}</p>
          ) : member.rank === "poster-iii" ? (
            <p><strong>{count.format(Math.max(0, graduationTokenCost - (member.bayoTokens ?? 0)))}</strong> tokens until Graduation</p>
          ) : (
            <p>{member.cryptiRank === "oracle" ? "Highest rank achieved" : "Bay Space track complete"}</p>
          )}
        </div>
        {next ? (
          <>
            <p className={styles.progressHeading}>{next.label} participation</p>
            {checklist ? (
              <ul className={styles.progressList}>
                {checklist.map(({ activity, label, current, required }) => (
                  <li key={activity}>
                    <span>{label}</span>
                    <strong data-met={current >= required}>
                      {current >= required && <span aria-label="Complete">✓ </span>}
                      {count.format(Math.min(current, required))} / {count.format(required)}
                    </strong>
                  </li>
                ))}
              </ul>
            ) : (
              <p>Participation progress is unavailable right now.</p>
            )}
          </>
        ) : null}
        <button className={styles.progressAction} type="button" onClick={onRank}>View rank details</button>
      </div>
    </details>
  );
}
