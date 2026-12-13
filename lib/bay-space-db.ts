import { createHash, randomBytes, randomInt } from "crypto";
import { getPacificDateKey, isBirthdayOn } from "./pacific-date";
import { getActivityYear, getRecordYear, firstActivityYear } from "./activity-year";
import { isKnowSomethingCategory, knowSomethingCategory, knowSomethingDeleteWindowMs } from "./theory-categories";
import {
  SupabaseServerError,
  supabaseRequest,
} from "./supabase/server";
import {
  BayDirectConversation,
  BayDirectMessage,
  BayDirectMessageMember,
  BayMemberStats,
  BayMember,
  BayPost,
  BayPostComment,
  BayStatsMiscRow,
  BayStatsParticipationRow,
  BayStatsPostRow,
  BayPostTruthVoteSummary,
  PublicLink,
} from "./bay-space-types";
import {
  bayoCoinExchangeRate,
  bayoCards,
  bayoTokenExchangeRate,
  bayoStamps,
  defaultMemberRole,
  defaultMemberTitle,
  defaultStampPointReward,
  doublayCardId,
  gateKeys,
  getBayoCardActiveSlotCount,
  getBayPointMultiplier,
  getBayRankConfig,
  getBayRankLevel,
  getCryptiRankForLifetimePoints,
  getPromotionBonusPoints,
  getNextBayPointRank,
  hasCryptiPromotionBranch,
  graduationTokenCost,
  graduationMilestonePoints,
  impossibleBadgePointCost,
  isBayoCardId,
  isBayoStampId,
  moneyPrinterICardId,
  moneyPrinterIICardId,
  moneyPrinterIIICardId,
  moneyPrinterIIntervalMs,
  moneyPrinterIIIntervalMs,
  moneyPrinterIIIIntervalMs,
  moneyPrinterIPointValue,
  moneyPrinterIIPointValue,
  moneyPrinterIIIPointValue,
  normalizeBayRank,
  posterIICoinBonus,
  type BayoCardId,
  type BayoStampId,
  type BayoTitleId,
  type CryptiRank,
  type GateKey,
} from "./bay-space-ranks";
import { getEligibleBayRank, type RankParticipation } from "./bay-space-promotion";
import {
  articleReadPointValue,
  dailySpinLifetimePointsPerCoin,
  dailySpinMaxCoins,
  formatPointTenths,
  getBaySpacePostPointTenths,
  getBaySpacePostTicketCount,
  getBaySpaceProfilePostBasePoints,
  getCryptiPostSourceMode,
  getCryptiProfilePostBasePoints,
  getPositiveInteger,
  getPostFavoriteCount,
  getPostPointTenths,
  getPostShareLinkClickCount as getBayPostShareLinkClickCount,
  getPostTicketCount,
  getPostVisitCount as getBayPostVisitCount,
  getTruthVotePointValue,
  isCryptiPost,
  participationCommentPointValue,
  participationFavoritePointValue,
  participationSharePointValue,
  participationTicketPointValue,
  participationTruthVotePointValue,
  currentEventTruthVotePointValue,
  profileVisitPointValue,
} from "./bay-space-scoring";
import {
  isValidUsername,
  normalizeUsername,
} from "./bay-space-username";
import { cryptiAgreementVersion } from "./bay-space-agreement";
export { baySpaceAgreementVersion } from "./bay-space-agreement";

type BayPostCategory =
  | "top-story"
  | "daily-food"
  | "theory"
  | "library-submission";

type NewMemberInput = {
  name: string;
};

type UpdateMemberInput = {
  agreementAcceptedAt: string;
  agreementVersion: string;
  name: string;
  pin: string;
  refName: string;
  roles: string;
  title: string;
};

type NewPostInput = Omit<BayPost, "id" | "createdAt" | "dateKey">;

type MemberSettingsInput = {
  email?: string;
  birthdayDay?: string;
  birthdayMonth?: string;
  birthdayYear?: string;
  cryptiAgreementAccepted?: boolean;
  links?: {
    x?: PublicLink;
    linkedin?: PublicLink;
    github?: PublicLink;
    youtube?: PublicLink;
  };
};

const baySpaceWildCardAccessKey = "Welcome*";
const impossibleBadgeAccessKey = "infinitesafari";
const wildCardGateKeyReserve: GateKey[] = ["safari-nation", "crypti-plus"];
const wildCardGateKeyReservePoints =
  wildCardGateKeyReserve.reduce((totalTokens, gateKeyId) => {
    const gateKey = gateKeys.find((candidate) => candidate.id === gateKeyId);

    return totalTokens + (gateKey?.tokenCost ?? 0);
  }, 0) * bayoTokenExchangeRate * bayoCoinExchangeRate;
export const baySpaceWildCardPointAward = Math.max(
  100000,
  getBayRankConfig("graduation").minLifetimePoints +
    wildCardGateKeyReservePoints,
);
export const baySpaceWildCardPointFloor = baySpaceWildCardPointAward;
const instantRankPromotionGateKeyId: GateKey = "instant-rank-promotion";
const instantRankPromotionIIGateKeyId: GateKey = "instant-rank-promotion-ii";

type MemberStats = {
  profileVisits?: number;
};

type MemberCryptiStats = {
  profileVisits?: number;
};

type MemberMoneyPrinter = {
  activeIAt?: number;
  passiveIIAt?: number;
  passiveIIIAt?: number;
};

type MemberTicketVote = {
  nextAt?: number;
  postIds?: string[];
};

type MemberLinks = Partial<NonNullable<BayMember["links"]>> & {
  _activityYear?: number;
  _birthdayDay?: string;
  _activeBayoCards?: string[];
  _bayoCards?: string[];
  _bayoStamps?: string[];
  _bayoTokens?: number;
  _dailySpinDate?: string;
  _dailySpinCoins?: number;
  _lifetimeBayoTokens?: number;
  _impossibleBadgeAuthorizedAt?: string;
  _impossibleBadgeReserve?: number;
  _onboardingCompletedAt?: string;
  _baseCampPasswordOffer?: "pending" | "shown";
  _participationRewardKeys?: string[];
  _cryptiStats?: MemberCryptiStats;
  _moneyPrinter?: MemberMoneyPrinter;
  _stats?: MemberStats;
  _cryptiTicketVote?: MemberTicketVote;
  _ticketVote?: MemberTicketVote;
};

type MemberRow = {
  agreement_accepted_at: string | null;
  agreement_version: string;
  available_points?: number | null;
  bayo_coins?: number | null;
  birthday_month: string;
  birthday_year: string;
  created_at: string;
  crypti_agreement_accepted_at?: string | null;
  crypti_agreement_version?: string | null;
  crypti_rank?: string | null;
  deleted_at: string | null;
  email: string;
  gate_keys?: unknown;
  graduation_milestone_at?: string | null;
  id: string;
  links: MemberLinks;
  lifetime_points?: number | null;
  member_number: number;
  name: string;
  namaste_redeemed_at?: string | null;
  purchased_titles?: unknown;
  rank?: string | null;
  ref_name: string;
  title: string;
  updated_at: string;
};

type AuthCredentialRow = {
  member_id: string;
  pin_hash: string;
  pin_salt: string;
};

type MemberRoleRow = {
  member_id: string;
  role: string;
};

type MemberArticleReadRow = {
  created_at: string;
  member_id: string;
  point_value: number;
  post_id: string;
};

type MemberPostShareRow = {
  created_at: string;
  member_id: string;
  post_id: string;
  share_count: number;
  updated_at: string;
};

type MemberSessionRow = {
  expires_at: string;
  id: string;
  member_id: string;
  revoked_at: string | null;
  token_hash: string;
};

type PostRow = {
  anonymous: boolean;
  author_member_id: string | null;
  author_member_number: number | null;
  body: string;
  category: BayPostCategory;
  created_at: string;
  date_key: string;
  deleted_at: string | null;
  id: string;
  incognito: boolean;
  meta: Record<string, string | string[]>;
  moderation_reason: string | null;
  moderation_status: string;
  shelf_code: string | null;
  shelf_label: string | null;
  title: string;
  updated_at: string;
};

type PostCommentRow = {
  author_member_id: string | null;
  author_member_number: number | null;
  body: string;
  created_at: string;
  deleted_at: string | null;
  id: string;
  moderation_status: string;
  post_id: string;
  updated_at: string;
};

type PostTruthVoteRow = {
  created_at: string;
  member_id: string;
  point_value: number;
  post_id: string;
  score: number;
  relevance_score?: number;
  rating_version?: number;
  updated_at: string;
};

type DirectMessageRow = {
  body: string;
  created_at: string;
  expires_at: string;
  id: string;
  read_at: string | null;
  recipient_member_id: string;
  sender_member_id: string;
};

type DirectMessageBlockRow = {
  blocked_member_id: string;
  blocker_member_id: string;
  created_at: string;
};

type SavedPostRow = {
  member_id: string;
  post_id: string;
};

export class BaySpaceStorageError extends Error {
  status: number;

  constructor(message: string, status = 503) {
    super(message);
    this.name = "BaySpaceStorageError";
    this.status = status;
  }
}

export class UsernameUnavailableError extends Error {
  constructor() {
    super("username unavailable");
    this.name = "UsernameUnavailableError";
  }
}

export function getStorageErrorMessage(error: unknown) {
  if (error instanceof BaySpaceStorageError) {
    return error.message;
  }

  if (error instanceof SupabaseServerError) {
    return error.message;
  }

  return null;
}

export function getStorageErrorStatus(error: unknown) {
  if (error instanceof BaySpaceStorageError) {
    return error.status;
  }

  if (error instanceof SupabaseServerError) {
    return error.status;
  }

  return null;
}

const firstMemberNumber = 33332;
const memberIdWidth = 5;
const sessionCookieName = "bay-space-session";
const sessionDays = 30;
export const namastePointAward = 5_000_000;
export const namasteTokenAward = 5_000_000;
const namasteAccessKey = "namaste";

export const baySpaceSessionCookieName = sessionCookieName;

function formatMemberId(value: number) {
  return value.toString().padStart(memberIdWidth, "0");
}

function normalizeMember(value: string) {
  return value
    .replace(/\D/g, "")
    .slice(0, memberIdWidth)
    .padStart(memberIdWidth, "0");
}

function getMemberNumber(value: string) {
  const memberNumber = Number(normalizeMember(value));

  return Number.isFinite(memberNumber) ? memberNumber : firstMemberNumber;
}

function normalizeName(name: string) {
  return name.trim().slice(0, 24) || "explorer";
}

function normalizeRefName(refName: string) {
  return normalizeUsername(refName);
}

function normalizeTitle(title: string) {
  return title.trim().slice(0, 80) || defaultMemberTitle;
}

function hashPin(pin: string, salt: string) {
  return createHash("sha256").update(`${salt}:${pin}`).digest("hex");
}

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function getSessionExpiry() {
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + sessionDays);

  return expiresAt.toISOString();
}

function publicMember(member: MemberRow, roles: string[] = []): BayMember {
  return {
    activeBayoCards: getMemberActiveBayoCards(member),
    availablePoints: normalizePointBalance(member.available_points),
    bayoCards: getMemberBayoCards(member),
    bayoCoins: normalizePointBalance(member.bayo_coins),
    bayoStamps: getMemberBayoStamps(member),
    bayoTokens: getMemberBayoTokens(member),
    cryptiAgreementAcceptedAt:
      member.crypti_agreement_accepted_at ?? undefined,
    cryptiAgreementVersion: member.crypti_agreement_version ?? undefined,
    cryptiRank: normalizeCryptiRank(member.crypti_rank),
    dailySpinClaimedOn: member.links?._dailySpinDate,
    gateKeys: getMemberGateKeysWithLegacyImpossible(member),
    graduationMilestoneAwarded: Boolean(member.graduation_milestone_at),
    impossibleBadgeReady:
      normalizePointBalance(member.links?._impossibleBadgeReserve) >=
      impossibleBadgePointCost,
    lifetimePoints: normalizePointBalance(member.lifetime_points),
    lifetimeTokens: getMemberLifetimeBayoTokens(member),
    member: formatMemberId(member.member_number),
    name: member.name,
    purchasedTitles: normalizeStringArray<BayoTitleId>(
      member.purchased_titles,
    ),
    rank: normalizeBayRank(member.rank),
    refName: member.ref_name,
    roles: roles.join(","),
    title: member.title,
    createdAt: member.created_at,
    email: member.email,
    birthdayDay: member.links?._birthdayDay,
    birthdayMonth: member.birthday_month,
    birthdayYear: member.birthday_year,
    links: {
      _cryptiOwnedTickers: normalizeCryptiOwnedTickerSymbols(
        member.links?._cryptiOwnedTickers,
      ),
      x: normalizePublicLink(member.links?.x),
      linkedin: normalizePublicLink(member.links?.linkedin),
      github: normalizePublicLink(member.links?.github),
      youtube: normalizePublicLink(member.links?.youtube),
    },
  };
}

function publicPost(post: PostRow): BayPost {
  const meta = { ...post.meta };
  delete meta._guestDeleteHash;
  return {
    id: post.id,
    category: post.category,
    title: post.title,
    body: post.body,
    createdAt: post.created_at,
    dateKey: post.date_key,
    anonymous: post.anonymous,
    incognito: post.incognito,
    author: post.author_member_number
      ? formatMemberId(post.author_member_number)
      : "unknown",
    shelfLabel: post.shelf_label ?? undefined,
    shelfCode: post.shelf_code ?? undefined,
    meta,
  };
}

function publicPostComment(
  comment: PostCommentRow,
  author?: MemberRow,
): BayPostComment {
  return {
    authorActiveCards: author ? getMemberActiveBayoCards(author) : [],
    authorRank: author ? normalizeBayRank(author.rank) : undefined,
    author: comment.author_member_number != null
      ? formatMemberId(comment.author_member_number)
      : "anonymous",
    authorName: author?.name ?? "",
    body: comment.body,
    createdAt: comment.created_at,
    id: comment.id,
  };
}

function publicDirectMessageMember(
  member: MemberRow,
): BayDirectMessageMember {
  return {
    member: formatMemberId(member.member_number),
    name: member.name,
    refName: member.ref_name,
    title: member.title,
  };
}

function getDirectMessageMemberNumber(
  memberId: string,
  membersById: Map<string, MemberRow>,
) {
  const member = membersById.get(memberId);

  return member ? formatMemberId(member.member_number) : "unknown";
}

function publicDirectMessage(
  message: DirectMessageRow,
  currentMemberId: string,
  membersById: Map<string, MemberRow>,
  readAtOverride?: string,
): BayDirectMessage {
  return {
    body: message.body,
    createdAt: message.created_at,
    expiresAt: message.expires_at,
    id: message.id,
    isMine: message.sender_member_id === currentMemberId,
    readAt: readAtOverride ?? message.read_at ?? undefined,
    recipientMember: getDirectMessageMemberNumber(
      message.recipient_member_id,
      membersById,
    ),
    senderMember: getDirectMessageMemberNumber(
      message.sender_member_id,
      membersById,
    ),
  };
}

function summarizeTruthVotes(
  votes: PostTruthVoteRow[],
  userMemberId?: string,
): BayPostTruthVoteSummary {
  const voteCount = votes.length;
  const scoreTotal = votes.reduce((total, vote) => total + vote.score, 0);
  const pointValue = votes.reduce(
    (total, vote) => total + getTruthVotePointValue(vote.score),
    0,
  );
  const userVote =
    userMemberId
      ? votes.find((vote) => vote.member_id === userMemberId)
      : undefined;

  return {
    averageScore: voteCount ? scoreTotal / voteCount : 0,
    pointValue,
    scoreTotal,
    userScore: userVote?.score ?? null,
    voteCount,
  };
}

function summarizeCurrentEventRatings(
  votes: PostTruthVoteRow[],
  userMemberId?: string,
): BayPostTruthVoteSummary {
  const currentVotes = votes.filter((vote) => vote.rating_version === 2);
  const truthVotes = currentVotes.filter((vote) => vote.score > 0);
  const relevanceVotes = currentVotes.filter((vote) => (vote.relevance_score ?? 0) > 0);
  const summary = summarizeTruthVotes(truthVotes, userMemberId);
  const relevanceTotal = relevanceVotes.reduce(
    (total, vote) => total + (vote.relevance_score ?? 0), 0,
  );
  const userVote = relevanceVotes.find((vote) => vote.member_id === userMemberId);

  function otherVoteCounts(dimension: "score" | "relevance_score") {
    const counts = Array<number>(11).fill(0);
    for (const vote of currentVotes) {
      const score = vote[dimension] ?? 0;
      if (vote.member_id !== userMemberId && score >= 1 && score <= 11) {
        counts[score - 1] += 1;
      }
    }
    return counts;
  }

  return {
    ...summary,
    pointValue: summary.scoreTotal + relevanceTotal,
    otherVoteCounts: summary.userScore !== null ? otherVoteCounts("score") : undefined,
    relevance: {
      averageScore: relevanceVotes.length ? relevanceTotal / relevanceVotes.length : 0,
      scoreTotal: relevanceTotal,
      userScore: userVote?.relevance_score ?? null,
      voteCount: relevanceVotes.length,
      otherVoteCounts: userVote ? otherVoteCounts("relevance_score") : undefined,
    },
  };
}

function isCurrentEventPost(post: PostRow) {
  return post.category === "daily-food" || post.category === "top-story";
}

function getPostTicketVoteCount(post: PostRow) {
  return getPositiveInteger(post.meta?.ticketVotes);
}

function getPostCryptiTicketVoteCount(post: PostRow) {
  return getPositiveInteger(post.meta?.cryptiTicketVotes);
}

function getPostVisitCount(post: PostRow) {
  return getPositiveInteger(post.meta?.postVisits);
}

function getPostShareLinkClickCount(post: PostRow) {
  return getPositiveInteger(post.meta?.shareLinkClicks);
}

function normalizePublicLink(link?: PublicLink) {
  return {
    url: link?.url.trim().slice(0, 240) ?? "",
    display: Boolean(link?.display),
  };
}

function normalizeCryptiOwnedTickerSymbols(symbols?: unknown) {
  return Array.isArray(symbols)
    ? Array.from(
        new Set(
          symbols
            .filter((symbol): symbol is string => typeof symbol === "string")
            .map((symbol) =>
              symbol
                .trim()
                .replace(/^\$/, "")
                .replace(/\s+/g, "")
                .toUpperCase()
                .slice(0, 12),
            )
            .filter(Boolean),
        ),
      )
    : [];
}

function normalizeStringArray<T extends string>(value: unknown) {
  return Array.isArray(value)
    ? Array.from(
        new Set(value.filter((item): item is T => typeof item === "string")),
      )
    : [];
}

function normalizePointBalance(value: unknown) {
  const points = Number(value);

  return Number.isFinite(points) && points > 0 ? Math.floor(points) : 0;
}

function normalizeCryptiRank(rank: string | null | undefined): CryptiRank {
  return rank === "reader-iii" ||
    rank === "poster-iv" ||
    rank === "poster-v" ||
    rank === "oracle"
    ? rank
    : "";
}

function getMemberGateKeys(member: Pick<MemberRow, "gate_keys">) {
  return normalizeStringArray<GateKey>(member.gate_keys);
}

function getMemberGateKeysWithLegacyImpossible(
  member: Pick<MemberRow, "gate_keys" | "links">,
) {
  const gateKeyIds = getMemberGateKeys(member);
  const legacyCards = member.links?._bayoCards;
  const hasLegacyImpossibleCard =
    Array.isArray(legacyCards) && legacyCards.includes("impossible-card");

  return hasLegacyImpossibleCard && !gateKeyIds.includes("impossible-badge")
    ? [...gateKeyIds, "impossible-badge" as const]
    : gateKeyIds;
}

function getMemberBayoTokens(member: Pick<MemberRow, "links">) {
  return normalizePointBalance(member.links?._bayoTokens);
}

function getMemberLifetimeBayoTokens(member: Pick<MemberRow, "links">) {
  return Math.max(
    normalizePointBalance(member.links?._lifetimeBayoTokens),
    getMemberBayoTokens(member),
  );
}

function normalizeBayoCardArray(value: unknown) {
  return Array.isArray(value)
    ? Array.from(
        new Set(
          value.filter(
            (cardId): cardId is BayoCardId =>
              typeof cardId === "string" && isBayoCardId(cardId),
          ),
        ),
      )
    : [];
}

function getMemberBayoCards(member: Pick<MemberRow, "links">) {
  return normalizeBayoCardArray(member.links?._bayoCards);
}

function getMemberActiveBayoCards(member: Pick<MemberRow, "links">) {
  const ownedCards = getMemberBayoCards(member);
  const activeCards = normalizeBayoCardArray(
    member.links?._activeBayoCards,
  ).filter((cardId) => ownedCards.includes(cardId));
  const slotCount = getBayoCardActiveSlotCount(activeCards);

  if (activeCards.includes(doublayCardId)) {
    return [
      doublayCardId,
      ...activeCards.filter((cardId) => cardId !== doublayCardId),
    ].slice(0, slotCount);
  }

  return activeCards.slice(0, slotCount);
}

function normalizeBayoStampArray(value: unknown) {
  return Array.isArray(value)
    ? Array.from(
        new Set(
          value.filter(
            (stampId): stampId is BayoStampId =>
              typeof stampId === "string" && isBayoStampId(stampId),
          ),
        ),
      )
    : [];
}

function getMemberBayoStamps(member: Pick<MemberRow, "links">) {
  return normalizeBayoStampArray(member.links?._bayoStamps);
}

function normalizeMoneyPrinterTimestamp(value: unknown) {
  const timestamp = Number(value);

  return Number.isFinite(timestamp) && timestamp > 0
    ? Math.floor(timestamp)
    : 0;
}

function getMemberMoneyPrinter(member: Pick<MemberRow, "links">) {
  return {
    activeIAt: normalizeMoneyPrinterTimestamp(
      member.links?._moneyPrinter?.activeIAt,
    ),
    passiveIIAt: normalizeMoneyPrinterTimestamp(
      member.links?._moneyPrinter?.passiveIIAt,
    ),
    passiveIIIAt: normalizeMoneyPrinterTimestamp(
      member.links?._moneyPrinter?.passiveIIIAt,
    ),
  };
}

function getPromotedMemberCryptiRank(member: MemberRow, lifetimePoints: number) {
  const currentCryptiRank = normalizeCryptiRank(member.crypti_rank);
  const subject = {
    cryptiRank: currentCryptiRank,
    gateKeys: getMemberGateKeys(member),
    rank: member.rank ?? "",
  };

  return hasCryptiPromotionBranch(subject)
    ? getCryptiRankForLifetimePoints(lifetimePoints, currentCryptiRank)
    : currentCryptiRank;
}

function hasCryptiBranchOwnership(
  member: Pick<MemberRow, "crypti_rank" | "gate_keys">,
) {
  return (
    getMemberGateKeys(member).includes("crypti-plus") ||
    Boolean(normalizeCryptiRank(member.crypti_rank))
  );
}

async function canAcceptCryptiAgreement(member: MemberRow) {
  const memberRoles = await getMemberRoles(member.id);

  return (
    hasCryptiBranchOwnership(member) ||
    memberRoles.some((role) =>
      ["admin", "crypti", "crypti-plus"].includes(role),
    )
  );
}

function canPurchaseGateKey(
  gateKeyId: GateKey,
  gateKeyIds: GateKey[],
  member: MemberRow,
) {
  if (gateKeyId === "impossible-badge") {
    return false;
  }

  if (gateKeyId === "oracle-badge") {
    return (
      gateKeyIds.includes("crypti-plus") &&
      normalizeCryptiRank(member.crypti_rank) === "poster-v"
    );
  }

  if (gateKeyId === instantRankPromotionGateKeyId) {
    return hasCryptiBranchOwnership(member);
  }

  if (gateKeyId === instantRankPromotionIIGateKeyId) {
    return (
      hasCryptiBranchOwnership(member) &&
      gateKeyIds.includes(instantRankPromotionGateKeyId)
    );
  }

  return true;
}

function getCryptiRankAfterGateKeyPurchase(
  gateKeyId: GateKey,
  member: MemberRow,
) {
  const lifetimePoints = normalizePointBalance(member.lifetime_points);
  const currentCryptiRank = normalizeCryptiRank(member.crypti_rank);

  if (gateKeyId === "crypti-plus") {
    return getCryptiRankForLifetimePoints(
      lifetimePoints,
      currentCryptiRank || "reader-iii",
    );
  }

  if (gateKeyId === "oracle-badge") {
    return "oracle";
  }

  if (gateKeyId === instantRankPromotionGateKeyId) {
    return getCryptiRankForLifetimePoints(lifetimePoints, "poster-iv");
  }

  if (gateKeyId === instantRankPromotionIIGateKeyId) {
    return "poster-v";
  }

  return currentCryptiRank;
}

export async function recordWeeklyQuizReward(memberNumber: string, quizId: string, answers: number[], points: number) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const member = await getMemberRowByNumber(memberNumber);
    if (!member) throw new Error("Member not found.");
    const award = getMemberPointAwardBody(member, points);
    const result = await supabaseRequest<{ claimed: boolean; retry?: boolean; points: number; promotionBonus: number }>("rpc/submit_weekly_quiz", {
      method: "POST",
      body: {
        p_member_number: Number(memberNumber), p_quiz_id: quizId, p_answers: answers,
        p_expected: { available_points: member.available_points, lifetime_points: member.lifetime_points, rank: member.rank, crypti_rank: member.crypti_rank, gate_keys: member.gate_keys },
        p_award: { ...award, rank: member.rank },
      },
    });
    if (!result.retry) return result;
  }
  throw new Error("Your balance changed. Please submit again.");
}

function getMemberPointAwardBody(
  member: MemberRow,
  points: number,
  { lifetimeOnly = false, doubleEligible = true } = {},
) {
  const awardedPoints = points * (doubleEligible ? getBayPointMultiplier(member.rank) : 1);
  const baseLifetimePoints =
    normalizePointBalance(member.lifetime_points) + awardedPoints;
  const nextCryptiRank = getPromotedMemberCryptiRank(
    member,
    baseLifetimePoints,
  );
  const promotionBonusPoints = getPromotionBonusPoints(
    { cryptiRank: member.crypti_rank ?? "", rank: member.rank ?? "reader" },
    { cryptiRank: nextCryptiRank, rank: member.rank ?? "reader" },
  );

  return {
    available_points:
      normalizePointBalance(member.available_points) +
      (lifetimeOnly ? 0 : awardedPoints) +
      promotionBonusPoints,
    crypti_rank: nextCryptiRank,
    lifetime_points: baseLifetimePoints + promotionBonusPoints,
  };
}

async function syncMemberRankProgress(
  initialMember: MemberRow,
  includeParticipation: boolean,
) {
  let member = initialMember;
  let rankParticipation: RankParticipation | undefined;

  // Check the recorded activity on authenticated requests. The timestamp guard
  // lets simultaneous requests recompute from the winning balance and rank.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const lifetimePoints = normalizePointBalance(member.lifetime_points);
    const currentRank = normalizeBayRank(member.rank);
    const nextRank = getNextBayPointRank(currentRank);
    const canQualify = nextRank && lifetimePoints >= nextRank.minLifetimePoints;
    const earnsMilestone =
      member.graduation_milestone_at === null &&
      lifetimePoints >= graduationMilestonePoints;

    rankParticipation = undefined;
    if (includeParticipation || canQualify) {
      try {
        const activity = await supabaseRequest<Omit<RankParticipation, "stamps">>(
          "rpc/get_bay_rank_participation",
          { body: { p_member_id: member.id }, method: "POST" },
        );
        rankParticipation = { ...activity, stamps: getMemberBayoStamps(member).length };
      } catch (error) {
        // The app can serve existing ranks while the Supabase migration is pending.
        if (!(error instanceof SupabaseServerError && error.status === 404 &&
          error.message.includes("get_bay_rank_participation"))) {
          throw error;
        }
      }
    }

    const earnedRank = canQualify && rankParticipation
      ? getEligibleBayRank(currentRank, lifetimePoints, rankParticipation)
      : null;
    if (!earnedRank && !earnsMilestone) break;

    const bonus = earnedRank
      ? getPromotionBonusPoints({ rank: currentRank }, { rank: earnedRank.id })
      : 0;
    const posterIILevel = getBayRankLevel("poster-ii");
    const earnsCoinBonus = earnedRank &&
      getBayRankLevel(currentRank) < posterIILevel && earnedRank.level >= posterIILevel;
    const updatedAt = new Date(
      Math.max(Date.now(), Date.parse(member.updated_at) + 1),
    ).toISOString();
    const rows = await supabaseRequest<MemberRow[]>("members", {
      body: {
        ...(earnedRank ? {
          available_points: normalizePointBalance(member.available_points) + bonus,
          lifetime_points: lifetimePoints + bonus,
          rank: earnedRank.id,
        } : {}),
        ...(earnsCoinBonus ? {
          bayo_coins: normalizePointBalance(member.bayo_coins) + posterIICoinBonus,
        } : {}),
        ...(earnsMilestone ? {
          graduation_milestone_at: updatedAt,
          links: {
            ...(member.links ?? {}),
            _bayoTokens: getMemberBayoTokens(member) + graduationTokenCost,
            _lifetimeBayoTokens: getMemberLifetimeBayoTokens(member) + graduationTokenCost,
          },
        } : {}),
        updated_at: updatedAt,
      },
      method: "PATCH",
      prefer: "return=representation",
      query: {
        deleted_at: "is.null",
        id: `eq.${member.id}`,
        select: "*",
        updated_at: `eq.${member.updated_at}`,
      },
    });

    if (rows[0]) {
      member = rows[0];
    } else {
      const latest = await getMemberRowById(member.id);
      if (!latest) return null;
      member = latest;
    }
  }

  return { member, rankParticipation };
}

function getMemberParticipationRewardKeys(member: MemberRow) {
  return normalizeStringArray<string>(member.links?._participationRewardKeys);
}

function getParticipationRewardChange(
  member: MemberRow,
  rewardKey: string,
  points: number,
  enabled: boolean,
) {
  const keys = getMemberParticipationRewardKeys(member);
  if (enabled === keys.includes(rewardKey)) return null;

  // Undo the amount credited at the time, even if the member has since ranked up.
  const doubleKey = `${rewardKey}:double`;
  if (enabled) {
    return {
      pointBody: getMemberPointAwardBody(member, points),
      keys: getBayPointMultiplier(member.rank) === 2
        ? [...keys, rewardKey, doubleKey]
        : [...keys, rewardKey],
    };
  }

  const remove = points * (keys.includes(doubleKey) ? 2 : 1);
  return {
    pointBody: {
      available_points: Math.max(0, normalizePointBalance(member.available_points) - remove),
      lifetime_points: Math.max(0, normalizePointBalance(member.lifetime_points) - remove),
    },
    keys: keys.filter((key) => key !== rewardKey && key !== doubleKey),
  };
}

async function applyMemberParticipationReward(
  member: MemberRow,
  rewardKey: string,
  points: number,
  enabled: boolean,
) {
  const change = getParticipationRewardChange(member, rewardKey, points, enabled);
  if (!change) return member;
  const rows = await supabaseRequest<MemberRow[]>("members", {
    body: {
      ...change.pointBody,
      links: {
        ...(member.links ?? {}),
        _participationRewardKeys: change.keys,
      },
      updated_at: new Date().toISOString(),
    },
    method: "PATCH",
    prefer: "return=representation",
    query: {
      id: `eq.${member.id}`,
      select: "*",
      updated_at: `eq.${member.updated_at}`,
    },
  });

  return rows[0] ?? member;
}

function getAccruedMoneyPrinterPoints(
  lastAt: number,
  now: number,
  intervalMs: number,
  pointsPerInterval: number,
) {
  if (!lastAt) {
    return {
      nextAt: now,
      points: 0,
    };
  }

  const intervals = Math.floor(Math.max(0, now - lastAt) / intervalMs);

  return {
    nextAt: intervals > 0 ? lastAt + intervals * intervalMs : lastAt,
    points: intervals * pointsPerInterval,
  };
}

async function syncMemberPassiveMoneyPrinter(member: MemberRow) {
  const activeCards = getMemberActiveBayoCards(member);
  const hasMoneyPrinterII = activeCards.includes(moneyPrinterIICardId);
  const hasMoneyPrinterIII = activeCards.includes(moneyPrinterIIICardId);

  if (!hasMoneyPrinterII && !hasMoneyPrinterIII) {
    return member;
  }

  const now = Date.now();
  const moneyPrinter = getMemberMoneyPrinter(member);
  const nextMoneyPrinter = { ...moneyPrinter };
  let points = 0;

  if (hasMoneyPrinterII) {
    const result = getAccruedMoneyPrinterPoints(
      moneyPrinter.passiveIIAt,
      now,
      moneyPrinterIIIntervalMs,
      moneyPrinterIIPointValue,
    );

    nextMoneyPrinter.passiveIIAt = result.nextAt;
    points += result.points;
  }

  if (hasMoneyPrinterIII) {
    const result = getAccruedMoneyPrinterPoints(
      moneyPrinter.passiveIIIAt,
      now,
      moneyPrinterIIIIntervalMs,
      moneyPrinterIIIPointValue,
    );

    nextMoneyPrinter.passiveIIIAt = result.nextAt;
    points += result.points;
  }

  if (!points &&
      nextMoneyPrinter.passiveIIAt === moneyPrinter.passiveIIAt &&
      nextMoneyPrinter.passiveIIIAt === moneyPrinter.passiveIIIAt) {
    return member;
  }

  const rows = await supabaseRequest<MemberRow[]>("members", {
    body: {
      ...(points > 0 ? getMemberPointAwardBody(member, points) : {}),
      links: {
        ...(member.links ?? {}),
        _moneyPrinter: nextMoneyPrinter,
      },
      updated_at: new Date().toISOString(),
    },
    method: "PATCH",
    prefer: "return=representation",
    query: {
      id: `eq.${member.id}`,
      select: "*",
      updated_at: `eq.${member.updated_at}`,
    },
  });

  return rows[0] ?? await getMemberRowByNumber(String(member.member_number)) ?? member;
}

function getTruthVoteCardMultiplier(member: MemberRow, post: PostRow) {
  const activeCards = getMemberActiveBayoCards(member);

  if (activeCards.includes("empath-card") && post.category === "theory") {
    return 2;
  }

  if (
    activeCards.includes("hero-card") &&
    (post.category === "daily-food" || post.category === "top-story")
  ) {
    return 2;
  }

  return 1;
}

function normalizeProfileVisitCount(value: unknown) {
  const count = Number(value);

  return Number.isFinite(count) && count > 0 ? Math.floor(count) : 0;
}

function getMemberProfileVisits(member: MemberRow) {
  return normalizeProfileVisitCount(member.links?._stats?.profileVisits);
}

function getMemberCryptiProfileVisits(member: MemberRow) {
  return normalizeProfileVisitCount(
    member.links?._cryptiStats?.profileVisits,
  );
}

function normalizeTicketVoteNextAt(value: unknown) {
  const nextAt = Number(value);

  return Number.isFinite(nextAt) && nextAt > 0 ? Math.floor(nextAt) : 0;
}

function getMemberTicketVoteNextAtFromRow(member: MemberRow) {
  return normalizeTicketVoteNextAt(member.links?._ticketVote?.nextAt);
}

function getMemberCryptiTicketVoteNextAtFromRow(member: MemberRow) {
  return normalizeTicketVoteNextAt(member.links?._cryptiTicketVote?.nextAt);
}

function getMemberTicketedPostIds(member: MemberRow) {
  const postIds = member.links?._ticketVote?.postIds;

  return Array.isArray(postIds)
    ? postIds.filter((postId): postId is string => typeof postId === "string")
    : [];
}

function getMemberCryptiTicketedPostIds(member: MemberRow) {
  const postIds = member.links?._cryptiTicketVote?.postIds;

  return Array.isArray(postIds)
    ? postIds.filter((postId): postId is string => typeof postId === "string")
    : [];
}

function splitRoles(roles: string) {
  return roles
    .split(",")
    .map((role) => role.trim())
    .filter(Boolean);
}

async function getMemberRoles(memberId: string) {
  const rows = await supabaseRequest<MemberRoleRow[]>("member_roles", {
    query: {
      member_id: `eq.${memberId}`,
      order: "created_at.asc",
      select: "role",
    },
  });

  return rows.map((row) => row.role);
}

async function setMemberRoles(memberId: string, roles: string) {
  await supabaseRequest<null>("member_roles", {
    method: "DELETE",
    query: { member_id: `eq.${memberId}` },
  });

  const nextRoles = splitRoles(roles);

  if (!nextRoles.length) {
    return;
  }

  await supabaseRequest<MemberRoleRow[]>("member_roles", {
    body: nextRoles.map((role) => ({ member_id: memberId, role })),
    method: "POST",
    prefer: "return=minimal",
  });
}

async function getMemberRowByNumber(memberId: string) {
  const rows = await supabaseRequest<MemberRow[]>("members", {
    query: {
      deleted_at: "is.null",
      member_number: `eq.${getMemberNumber(memberId)}`,
      select: "*",
    },
  });

  return rows[0] ?? null;
}

async function getMemberRowById(memberId: string) {
  const rows = await supabaseRequest<MemberRow[]>("members", {
    query: {
      deleted_at: "is.null",
      id: `eq.${memberId}`,
      select: "*",
    },
  });

  return rows[0] ?? null;
}

function isRefNameUniqueViolation(error: unknown) {
  return /members_ref_name_unique_idx/i.test(
    error instanceof Error ? error.message : String(error),
  );
}

function isMemberNumberUniqueViolation(error: unknown) {
  return /members_member_number/i.test(
    error instanceof Error ? error.message : String(error),
  );
}

function isMemberArticleReadUniqueViolation(error: unknown) {
  return (
    error instanceof SupabaseServerError &&
    (error.status === 409 ||
      /member_article_reads_pkey|duplicate key/i.test(error.message))
  );
}

function isMemberPostShareUniqueViolation(error: unknown) {
  return (
    error instanceof SupabaseServerError &&
    (error.status === 409 ||
      /member_post_shares_pkey|duplicate key/i.test(error.message))
  );
}

function isMemberPostShareTableMissing(error: unknown) {
  return (
    error instanceof SupabaseServerError &&
    /member_post_shares|relation .* does not exist/i.test(error.message)
  );
}

export async function isRefNameAvailable(refName: string) {
  const candidateRefName = refName.trim();

  if (!isValidUsername(candidateRefName)) {
    return false;
  }

  const normalizedRefName = normalizeRefName(candidateRefName);

  const rows = await supabaseRequest<Array<{ id: string }>>("members", {
    query: {
      deleted_at: "is.null",
      limit: 1,
      ref_name: `ilike.${normalizedRefName}`,
      select: "id",
    },
  });

  return rows.length === 0;
}

async function getCredential(memberId: string) {
  const rows = await supabaseRequest<AuthCredentialRow[]>("auth_credentials", {
    query: {
      member_id: `eq.${memberId}`,
      select: "*",
    },
  });

  return rows[0] ?? null;
}

async function getPublicMemberFromRow(member: MemberRow) {
  return publicMember(member, await getMemberRoles(member.id));
}

async function getMemberRowBySessionToken(token: string) {
  if (!token) {
    return null;
  }

  const sessions = await supabaseRequest<MemberSessionRow[]>("member_sessions", {
    query: {
      expires_at: `gt.${new Date().toISOString()}`,
      revoked_at: "is.null",
      select: "*",
      token_hash: `eq.${hashToken(token)}`,
    },
  });
  const session = sessions[0];

  if (!session) {
    return null;
  }

  return getMemberRowById(session.member_id);
}

export async function createMember(input: NewMemberInput) {
  const rows = await supabaseRequest<MemberRow[]>("members", {
    body: { name: normalizeName(input.name) },
    method: "POST",
    prefer: "return=representation",
    query: { select: "*" },
  });

  return getPublicMemberFromRow(rows[0]);
}

export async function getNextMemberId() {
  const rows = await supabaseRequest<Array<{ member_number: number }>>(
    "members",
    {
      query: {
        limit: 1,
        order: "member_number.desc",
        select: "member_number",
      },
    },
  );
  const highestMember = rows[0]?.member_number;

  return formatMemberId(
    highestMember === undefined
      ? firstMemberNumber
      : Math.max(highestMember + 1, firstMemberNumber),
  );
}

export async function getMember(memberId: string) {
  const member = await getMemberRowByNumber(memberId);

  return member
    ? getPublicMemberFromRow(await syncMemberPassiveMoneyPrinter(await syncMemberActivityYear(member)))
    : null;
}

export async function getMemberByUsername(username: string) {
  const candidateUsername = username.trim();

  if (!isValidUsername(candidateUsername)) {
    return null;
  }

  const normalizedUsername = normalizeRefName(candidateUsername);
  const rows = await supabaseRequest<MemberRow[]>("members", {
    query: {
      deleted_at: "is.null",
      limit: 1,
      or: `(ref_name.ilike.${normalizedUsername},name.ilike.${normalizedUsername})`,
      select: "*",
    },
  });

  return rows[0] ? getPublicMemberFromRow(rows[0]) : null;
}

export async function listMembers() {
  const members = await supabaseRequest<MemberRow[]>("members", {
    query: {
      deleted_at: "is.null",
      order: "member_number.asc",
      select: "*",
    },
  });

  return Promise.all(members.map(getPublicMemberFromRow));
}

export async function countMemberBayoStamps() {
  const members = await supabaseRequest<Array<{ links: MemberLinks }>>(
    "members",
    {
      query: {
        deleted_at: "is.null",
        select: "links",
      },
    },
  );
  const counts = bayoStamps.reduce<Record<BayoStampId, number>>(
    (stampCounts, stamp) => {
      stampCounts[stamp.id] = 0;
      return stampCounts;
    },
    {} as Record<BayoStampId, number>,
  );

  members.forEach((member) => {
    getMemberBayoStamps({ links: member.links }).forEach((stampId) => {
      counts[stampId] += 1;
    });
  });

  return counts;
}

export async function completeMember(
  memberId: string,
  input: UpdateMemberInput,
) {
  const candidateRefName = input.refName.trim();

  if (
    !isValidUsername(candidateRefName) ||
    !(await isRefNameAvailable(candidateRefName))
  ) {
    throw new UsernameUnavailableError();
  }

  const refName = normalizeRefName(candidateRefName);

  const pinSalt = randomBytes(16).toString("hex");
  let members: MemberRow[];

  async function insertMember(memberNumber?: number) {
    return supabaseRequest<MemberRow[]>("members", {
      body: {
        agreement_accepted_at: input.agreementAcceptedAt,
        agreement_version: input.agreementVersion,
        ...(memberNumber ? { member_number: memberNumber } : {}),
        links: { _baseCampPasswordOffer: "pending" },
        name: normalizeName(input.name),
        ref_name: refName,
        title: normalizeTitle(input.title || input.name),
      },
      method: "POST",
      prefer: "return=representation",
      query: { select: "*" },
    });
  }

  try {
    members = await insertMember(getMemberNumber(memberId));
  } catch (error) {
    if (isRefNameUniqueViolation(error)) {
      throw new UsernameUnavailableError();
    }

    if (!isMemberNumberUniqueViolation(error)) {
      throw error;
    }

    try {
      members = await insertMember(getMemberNumber(await getNextMemberId()));
    } catch (retryError) {
      if (isRefNameUniqueViolation(retryError)) {
        throw new UsernameUnavailableError();
      }

      throw retryError;
    }
  }
  const member = members[0];

  await supabaseRequest<AuthCredentialRow[]>("auth_credentials", {
    body: {
      member_id: member.id,
      pin_hash: hashPin(input.pin, pinSalt),
      pin_salt: pinSalt,
    },
    method: "POST",
    prefer: "return=minimal",
  });
  await setMemberRoles(member.id, defaultMemberRole);

  return getPublicMemberFromRow(member);
}

export async function changeMemberPin(memberId: string, pin: string) {
  const member = await getMemberRowByNumber(memberId);

  if (!member) {
    return null;
  }

  const pinSalt = randomBytes(16).toString("hex");
  const rows = await supabaseRequest<AuthCredentialRow[]>("auth_credentials", {
    body: {
      pin_hash: hashPin(pin, pinSalt),
      pin_salt: pinSalt,
      updated_at: new Date().toISOString(),
    },
    method: "PATCH",
    prefer: "return=representation",
    query: {
      member_id: `eq.${member.id}`,
      select: "*",
    },
  });

  return rows[0] ? getPublicMemberFromRow(member) : null;
}

export async function updateMemberTitle(memberId: string, title: string) {
  const member = await getMemberRowByNumber(memberId);

  if (!member) {
    return null;
  }

  const rows = await supabaseRequest<MemberRow[]>("members", {
    body: {
      title: normalizeTitle(title || member.name),
      updated_at: new Date().toISOString(),
    },
    method: "PATCH",
    prefer: "return=representation",
    query: {
      member_number: `eq.${member.member_number}`,
      select: "*",
    },
  });

  return rows[0] ? getPublicMemberFromRow(rows[0]) : null;
}

export async function updateMemberReferenceName(
  memberId: string,
  refName: string,
) {
  const member = await getMemberRowByNumber(memberId);

  if (!member) {
    return null;
  }

  const candidateRefName = refName.trim() || member.name;

  if (!isValidUsername(candidateRefName)) {
    throw new UsernameUnavailableError();
  }

  const normalizedRefName = normalizeRefName(candidateRefName);
  const existingRows = await supabaseRequest<Array<{ id: string }>>("members", {
    query: {
      deleted_at: "is.null",
      limit: 1,
      ref_name: `ilike.${normalizedRefName}`,
      select: "id",
    },
  });
  const existingMember = existingRows[0] ?? null;

  if (existingMember && existingMember.id !== member.id) {
    throw new UsernameUnavailableError();
  }

  try {
    const rows = await supabaseRequest<MemberRow[]>("members", {
      body: {
        ref_name: normalizedRefName,
        updated_at: new Date().toISOString(),
      },
      method: "PATCH",
      prefer: "return=representation",
      query: {
        member_number: `eq.${member.member_number}`,
        select: "*",
      },
    });

    return rows[0] ? getPublicMemberFromRow(rows[0]) : null;
  } catch (error) {
    if (isRefNameUniqueViolation(error)) {
      throw new UsernameUnavailableError();
    }

    throw error;
  }
}

export async function updateMemberSettings(
  memberId: string,
  input: MemberSettingsInput,
) {
  const member = await getMemberRowByNumber(memberId);

  if (!member) {
    return null;
  }

  const hasAcceptedCurrentCryptiAgreement =
    Boolean(member.crypti_agreement_accepted_at) &&
    member.crypti_agreement_version === cryptiAgreementVersion;
  const shouldAcceptCryptiAgreement =
    input.cryptiAgreementAccepted === true &&
    (await canAcceptCryptiAgreement(member)) &&
    !hasAcceptedCurrentCryptiAgreement;

  const rows = await supabaseRequest<MemberRow[]>("members", {
    body: {
      birthday_month: input.birthdayMonth?.trim().slice(0, 2) ?? member.birthday_month,
      birthday_year: input.birthdayYear?.trim().slice(0, 4) ?? member.birthday_year,
      ...(shouldAcceptCryptiAgreement
        ? {
            crypti_agreement_accepted_at: new Date().toISOString(),
            crypti_agreement_version: cryptiAgreementVersion,
          }
        : {}),
      email: input.email?.trim().slice(0, 120) ?? "",
      links: {
        ...(member.links ?? {}),
        ...(input.birthdayDay !== undefined ? { _birthdayDay: input.birthdayDay } : {}),
        _stats: member.links?._stats ?? {},
        _cryptiOwnedTickers: normalizeCryptiOwnedTickerSymbols(
          member.links?._cryptiOwnedTickers,
        ),
        _cryptiTicketVote: member.links?._cryptiTicketVote ?? {},
        _ticketVote: member.links?._ticketVote ?? {},
        x: normalizePublicLink(input.links?.x),
        linkedin: normalizePublicLink(input.links?.linkedin),
        github: normalizePublicLink(input.links?.github),
        youtube: normalizePublicLink(input.links?.youtube),
      },
      updated_at: new Date().toISOString(),
    },
    method: "PATCH",
    prefer: "return=representation",
    query: {
      member_number: `eq.${member.member_number}`,
      select: "*",
    },
  });

  return rows[0] ? getPublicMemberFromRow(rows[0]) : null;
}

export async function acceptMemberCryptiAgreement(memberId: string) {
  const member = await getMemberRowByNumber(memberId);

  if (!member) {
    return null;
  }

  const hasAcceptedCurrentCryptiAgreement =
    Boolean(member.crypti_agreement_accepted_at) &&
    member.crypti_agreement_version === cryptiAgreementVersion;

  if (hasAcceptedCurrentCryptiAgreement) {
    return getPublicMemberFromRow(member);
  }

  if (!(await canAcceptCryptiAgreement(member))) {
    return null;
  }

  const rows = await supabaseRequest<MemberRow[]>("members", {
    body: {
      crypti_agreement_accepted_at: new Date().toISOString(),
      crypti_agreement_version: cryptiAgreementVersion,
      updated_at: new Date().toISOString(),
    },
    method: "PATCH",
    prefer: "return=representation",
    query: {
      member_number: `eq.${member.member_number}`,
      select: "*",
    },
  });

  return rows[0] ? getPublicMemberFromRow(rows[0]) : null;
}

export function isBaySpaceWildCardAccessKey(accessKey: string) {
  return accessKey.trim() === baySpaceWildCardAccessKey;
}

export function isNamasteAccessKey(accessKey: string) {
  return accessKey.trim().toLowerCase() === namasteAccessKey;
}

function getWildCardTitle(member: MemberRow) {
  const currentTitle = member.title.trim();

  if (
    !currentTitle ||
    currentTitle === "Curious Reader" ||
    currentTitle === "Reader" ||
    currentTitle === defaultMemberTitle
  ) {
    return "Graduation";
  }

  return member.title;
}

export async function applyMemberWildCard(memberId: string) {
  const member = await getMemberRowByNumber(memberId);

  if (!member) {
    return null;
  }

  const rows = await supabaseRequest<MemberRow[]>("members", {
    body: {
      ...getMemberPointAwardBody(member, baySpaceWildCardPointAward),
      updated_at: new Date().toISOString(),
    },
    method: "PATCH",
    prefer: "return=representation",
    query: {
      member_number: `eq.${member.member_number}`,
      select: "*",
    },
  });

  return rows[0] ? getPublicMemberFromRow(rows[0]) : null;
}

export async function applyMemberNamasteReward(memberId: string) {
  const member = await getMemberRowByNumber(memberId);

  if (!member) {
    return null;
  }

  if (member.namaste_redeemed_at) {
    return {
      alreadyRedeemed: true,
      member: await getPublicMemberFromRow(member),
    };
  }

  const bayoTokens = getMemberBayoTokens(member) + namasteTokenAward;
  const lifetimeTokens =
    getMemberLifetimeBayoTokens(member) + namasteTokenAward;

  const rows = await supabaseRequest<MemberRow[]>("members", {
    body: {
      ...getMemberPointAwardBody(member, namastePointAward),
      links: {
        ...(member.links ?? {}),
        _bayoTokens: bayoTokens,
        _lifetimeBayoTokens: lifetimeTokens,
      },
      namaste_redeemed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    method: "PATCH",
    prefer: "return=representation",
    query: {
      member_number: `eq.${member.member_number}`,
      namaste_redeemed_at: "is.null",
      select: "*",
    },
  });

  if (rows[0]) {
    return {
      alreadyRedeemed: false,
      member: await getPublicMemberFromRow(rows[0]),
    };
  }

  const currentMember = await getMemberRowByNumber(memberId);

  return currentMember
    ? {
        alreadyRedeemed: true,
        member: await getPublicMemberFromRow(currentMember),
      }
    : null;
}

export async function claimMemberDailySpin(memberId: string) {
  const dateKey = getPacificDateKey();

  async function attemptClaim(attempt: number): Promise<{
    alreadyClaimed: boolean;
    coins: number | null;
    lifetimePoints: number;
    member: BayMember;
  } | null> {
    const member = await getMemberRowByNumber(memberId);

    if (!member) {
      return null;
    }

    if (member.links?._dailySpinDate === dateKey) {
      const coins = member.links._dailySpinCoins ?? null;

      return {
        alreadyClaimed: true,
        coins,
        lifetimePoints: (coins ?? 0) * dailySpinLifetimePointsPerCoin,
        member: await getPublicMemberFromRow(member),
      };
    }

    const coins = randomInt(0, dailySpinMaxCoins + 1);
    const lifetimePoints = coins * dailySpinLifetimePointsPerCoin;
    const updatedAt = new Date(
      Math.max(Date.now(), Date.parse(member.updated_at) + 1),
    ).toISOString();
    const rows = await supabaseRequest<MemberRow[]>("members", {
      body: {
        ...(coins > 0
          ? {
              ...getMemberPointAwardBody(member, lifetimePoints, {
                lifetimeOnly: true,
                doubleEligible: false,
              }),
              bayo_coins: normalizePointBalance(member.bayo_coins) + coins,
            }
          : {}),
        links: {
          ...(member.links ?? {}),
          _dailySpinDate: dateKey,
          _dailySpinCoins: coins,
        },
        updated_at: updatedAt,
      },
      method: "PATCH",
      prefer: "return=representation",
      query: {
        deleted_at: "is.null",
        member_number: `eq.${member.member_number}`,
        select: "*",
        updated_at: `eq.${member.updated_at}`,
      },
    });

    if (rows[0]) {
      return {
        alreadyClaimed: false,
        coins,
        lifetimePoints,
        member: await getPublicMemberFromRow(rows[0]),
      };
    }

    return attempt < 2 ? attemptClaim(attempt + 1) : null;
  }

  return attemptClaim(0);
}

export async function hasMemberCompletedOnboarding(memberId: string) {
  const member = await getMemberRowByNumber(memberId);

  return Boolean(member?.links?._onboardingCompletedAt);
}

export async function completeMemberOnboarding(memberId: string) {
  const member = await getMemberRowByNumber(memberId);

  if (!member) {
    return null;
  }

  if (member.links?._onboardingCompletedAt) {
    return getPublicMemberFromRow(member);
  }

  const rows = await supabaseRequest<MemberRow[]>("members", {
    body: {
      links: {
        ...(member.links ?? {}),
        _onboardingCompletedAt: new Date().toISOString(),
      },
      updated_at: new Date().toISOString(),
    },
    method: "PATCH",
    prefer: "return=representation",
    query: {
      member_number: `eq.${member.member_number}`,
      select: "*",
    },
  });

  return rows[0] ? getPublicMemberFromRow(rows[0]) : null;
}

export async function claimBaseCampPasswordOffer(memberId: string) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const member = await getMemberRowByNumber(memberId);
    if (!member?.links?._onboardingCompletedAt || member.links._baseCampPasswordOffer !== "pending") {
      return false;
    }

    // Claim before showing the dialog so a second tab cannot offer it again.
    const rows = await supabaseRequest<Pick<MemberRow, "id">[]>("members", {
      body: {
        links: { ...member.links, _baseCampPasswordOffer: "shown" },
        updated_at: new Date().toISOString(),
      },
      method: "PATCH",
      prefer: "return=representation",
      query: {
        id: `eq.${member.id}`,
        deleted_at: "is.null",
        updated_at: `eq.${member.updated_at}`,
        "links->>_baseCampPasswordOffer": "eq.pending",
        select: "id",
      },
    });
    if (rows.length > 0) return true;
  }

  return false;
}

export async function exchangeMemberPointsForCoins(
  memberId: string,
  points: number,
) {
  const member = await getMemberRowByNumber(memberId);
  const normalizedPoints = Math.floor(points);

  if (!member || normalizedPoints < bayoCoinExchangeRate) {
    return null;
  }

  const availablePoints = normalizePointBalance(member.available_points);
  const spendablePoints =
    Math.floor(normalizedPoints / bayoCoinExchangeRate) * bayoCoinExchangeRate;

  if (spendablePoints > availablePoints) {
    return null;
  }

  const rows = await supabaseRequest<MemberRow[]>("members", {
    body: {
      available_points: availablePoints - spendablePoints,
      bayo_coins:
        normalizePointBalance(member.bayo_coins) +
        spendablePoints / bayoCoinExchangeRate,
      updated_at: new Date().toISOString(),
    },
    method: "PATCH",
    prefer: "return=representation",
    query: {
      member_number: `eq.${member.member_number}`,
      select: "*",
    },
  });

  return rows[0] ? getPublicMemberFromRow(rows[0]) : null;
}

export async function exchangeMemberCoinsForTokens(
  memberId: string,
  coins: number,
) {
  const member = await getMemberRowByNumber(memberId);
  const normalizedCoins = Math.floor(coins);

  if (!member || normalizedCoins < bayoTokenExchangeRate) {
    return null;
  }

  const bayoCoins = normalizePointBalance(member.bayo_coins);
  const spendableCoins =
    Math.floor(normalizedCoins / bayoTokenExchangeRate) * bayoTokenExchangeRate;

  if (spendableCoins > bayoCoins) {
    return null;
  }

  const rows = await supabaseRequest<MemberRow[]>("members", {
    body: {
      bayo_coins: bayoCoins - spendableCoins,
      links: {
        ...(member.links ?? {}),
        _bayoTokens:
          getMemberBayoTokens(member) + spendableCoins / bayoTokenExchangeRate,
        _lifetimeBayoTokens:
          getMemberLifetimeBayoTokens(member) +
          spendableCoins / bayoTokenExchangeRate,
      },
      updated_at: new Date().toISOString(),
    },
    method: "PATCH",
    prefer: "return=representation",
    query: {
      member_number: `eq.${member.member_number}`,
      select: "*",
    },
  });

  return rows[0] ? getPublicMemberFromRow(rows[0]) : null;
}

export async function purchaseMemberGraduation(memberId: string) {
  const member = await getMemberRowByNumber(memberId);

  if (!member) {
    return null;
  }

  if (normalizeBayRank(member.rank) === "graduation") {
    return getPublicMemberFromRow(member);
  }

  const bayoTokens = getMemberBayoTokens(member);

  if (normalizeBayRank(member.rank) !== "poster-iii" || bayoTokens < graduationTokenCost) {
    return null;
  }

  const graduatedMember = { ...member, rank: "graduation" };
  const promotionBonusPoints = getBayPointMultiplier(member.rank) * getPromotionBonusPoints(
    { cryptiRank: member.crypti_rank ?? "", rank: member.rank ?? "reader" },
    { cryptiRank: member.crypti_rank ?? "", rank: "graduation" },
  );
  const rows = await supabaseRequest<MemberRow[]>("members", {
    body: {
      available_points:
        normalizePointBalance(member.available_points) + promotionBonusPoints,
      crypti_rank: getPromotedMemberCryptiRank(
        graduatedMember,
        normalizePointBalance(member.lifetime_points),
      ),
      lifetime_points:
        normalizePointBalance(member.lifetime_points) + promotionBonusPoints,
      links: {
        ...(member.links ?? {}),
        _bayoTokens: bayoTokens - graduationTokenCost,
        _lifetimeBayoTokens: getMemberLifetimeBayoTokens(member),
      },
      rank: "graduation",
      title: getWildCardTitle(member),
      updated_at: new Date(Math.max(Date.now(), Date.parse(member.updated_at) + 1)).toISOString(),
    },
    method: "PATCH",
    prefer: "return=representation",
    query: {
      deleted_at: "is.null",
      member_number: `eq.${member.member_number}`,
      rank: "eq.poster-iii",
      select: "*",
      updated_at: `eq.${member.updated_at}`,
    },
  });

  if (rows[0]) return getPublicMemberFromRow(rows[0]);

  const currentMember = await getMemberRowById(member.id);
  return currentMember?.rank === "graduation" ? getPublicMemberFromRow(currentMember) : null;
}

export async function purchaseMemberGateKey(
  memberId: string,
  gateKeyId: GateKey,
) {
  const member = await getMemberRowByNumber(memberId);
  const gateKey = gateKeys.find((candidate) => candidate.id === gateKeyId);

  if (!member || !gateKey || normalizeBayRank(member.rank) !== "graduation") {
    return null;
  }

  const gateKeyIds = getMemberGateKeys(member);

  if (gateKeyIds.includes(gateKey.id)) {
    return getPublicMemberFromRow(member);
  }

  if (!canPurchaseGateKey(gateKey.id, gateKeyIds, member)) {
    return null;
  }

  const bayoTokens = getMemberBayoTokens(member);

  if (bayoTokens < gateKey.tokenCost) {
    return null;
  }

  const nextGateKeyIds = [...gateKeyIds, gateKey.id];
  const nextCryptiRank = getCryptiRankAfterGateKeyPurchase(gateKey.id, member);
  const promotionBonusPoints = getPromotionBonusPoints(
    { cryptiRank: member.crypti_rank ?? "", rank: member.rank ?? "reader" },
    { cryptiRank: nextCryptiRank, rank: member.rank ?? "reader" },
  );
  const rows = await supabaseRequest<MemberRow[]>("members", {
    body: {
      available_points:
        normalizePointBalance(member.available_points) + promotionBonusPoints,
      crypti_rank: nextCryptiRank,
      gate_keys: nextGateKeyIds,
      lifetime_points:
        normalizePointBalance(member.lifetime_points) + promotionBonusPoints,
      links: {
        ...(member.links ?? {}),
        _bayoTokens: bayoTokens - gateKey.tokenCost,
      },
      updated_at: new Date().toISOString(),
    },
    method: "PATCH",
    prefer: "return=representation",
    query: {
      member_number: `eq.${member.member_number}`,
      select: "*",
    },
  });

  return rows[0] ? getPublicMemberFromRow(rows[0]) : null;
}

function isImpossibleBadgeEligible(member: MemberRow) {
  const cryptiRank = normalizeCryptiRank(member.crypti_rank);

  return (
    normalizeBayRank(member.rank) === "graduation" &&
    (cryptiRank === "poster-v" || cryptiRank === "oracle")
  );
}

export async function authorizeMemberImpossibleBadge(
  memberId: string,
  accessKey: string,
) {
  const member = await getMemberRowByNumber(memberId);

  if (
    !member ||
    accessKey.trim().toLowerCase() !== impossibleBadgeAccessKey ||
    !isImpossibleBadgeEligible(member) ||
    getMemberGateKeysWithLegacyImpossible(member).includes("impossible-badge")
  ) {
    return null;
  }

  if (
    normalizePointBalance(member.links?._impossibleBadgeReserve) >=
    impossibleBadgePointCost
  ) {
    return getPublicMemberFromRow(member);
  }

  const rows = await supabaseRequest<MemberRow[]>("members", {
    body: {
      links: {
        ...(member.links ?? {}),
        _impossibleBadgeAuthorizedAt: new Date().toISOString(),
        _impossibleBadgeReserve: impossibleBadgePointCost,
      },
      updated_at: new Date().toISOString(),
    },
    method: "PATCH",
    prefer: "return=representation",
    query: {
      member_number: `eq.${member.member_number}`,
      select: "*",
      updated_at: `eq.${member.updated_at}`,
    },
  });

  return rows[0] ? getPublicMemberFromRow(rows[0]) : null;
}

export async function purchaseMemberImpossibleBadge(memberId: string) {
  const member = await getMemberRowByNumber(memberId);

  if (!member || !isImpossibleBadgeEligible(member)) {
    return null;
  }

  const gateKeyIds = getMemberGateKeysWithLegacyImpossible(member);

  if (gateKeyIds.includes("impossible-badge")) {
    return getPublicMemberFromRow(member);
  }

  if (
    normalizePointBalance(member.links?._impossibleBadgeReserve) <
    impossibleBadgePointCost
  ) {
    return null;
  }

  const {
    _impossibleBadgeAuthorizedAt: _authorizedAt,
    _impossibleBadgeReserve: _reserve,
    ...nextLinks
  } = member.links ?? {};
  void _authorizedAt;
  void _reserve;

  const rows = await supabaseRequest<MemberRow[]>("members", {
    body: {
      gate_keys: [...gateKeyIds, "impossible-badge"],
      links: nextLinks,
      updated_at: new Date().toISOString(),
    },
    method: "PATCH",
    prefer: "return=representation",
    query: {
      member_number: `eq.${member.member_number}`,
      select: "*",
      updated_at: `eq.${member.updated_at}`,
    },
  });

  return rows[0] ? getPublicMemberFromRow(rows[0]) : null;
}

export async function purchaseMemberBayoCard(
  memberId: string,
  cardId: BayoCardId,
) {
  const member = await getMemberRowByNumber(memberId);
  const card = bayoCards.find((candidate) => candidate.id === cardId);

  if (!member || !card || normalizeBayRank(member.rank) !== "graduation") {
    return null;
  }

  const syncedMember = await syncMemberPassiveMoneyPrinter(member);
  const ownedCards = getMemberBayoCards(syncedMember);

  if (ownedCards.includes(card.id)) {
    return getPublicMemberFromRow(syncedMember);
  }

  const bayoCoins = normalizePointBalance(syncedMember.bayo_coins);

  if (bayoCoins < card.coinCost) {
    return null;
  }

  const rows = await supabaseRequest<MemberRow[]>("members", {
    body: {
      bayo_coins: bayoCoins - card.coinCost,
      links: {
        ...(syncedMember.links ?? {}),
        _bayoCards: [...ownedCards, card.id],
      },
      updated_at: new Date().toISOString(),
    },
    method: "PATCH",
    prefer: "return=representation",
    query: {
      member_number: `eq.${syncedMember.member_number}`,
      select: "*",
    },
  });

  return rows[0] ? getPublicMemberFromRow(rows[0]) : null;
}

export async function toggleMemberBayoCard(
  memberId: string,
  cardId: BayoCardId,
) {
  const member = await getMemberRowByNumber(memberId);

  if (!member) {
    return null;
  }

  const syncedMember = await syncMemberPassiveMoneyPrinter(member);
  const ownedCards = getMemberBayoCards(syncedMember);

  if (!ownedCards.includes(cardId)) {
    return null;
  }

  const activeCards = getMemberActiveBayoCards(syncedMember);
  const isActive = activeCards.includes(cardId);
  let nextActiveCards: BayoCardId[];

  if (isActive) {
    nextActiveCards = activeCards.filter((activeCard) => activeCard !== cardId);

    if (cardId === doublayCardId) {
      nextActiveCards = nextActiveCards.slice(0, 1);
    }
  } else if (cardId === doublayCardId) {
    nextActiveCards = [
      doublayCardId,
      ...activeCards.filter((activeCard) => activeCard !== doublayCardId),
    ].slice(0, 3);
  } else if (activeCards.includes(doublayCardId)) {
    if (activeCards.length >= getBayoCardActiveSlotCount(activeCards)) {
      return null;
    }

    nextActiveCards = [...activeCards, cardId];
  } else {
    nextActiveCards = [cardId];
  }

  const now = Date.now();
  const moneyPrinter = getMemberMoneyPrinter(syncedMember);
  const nextMoneyPrinter = { ...moneyPrinter };

  if (!isActive && cardId === moneyPrinterICardId) {
    nextMoneyPrinter.activeIAt = now;
  }

  if (!isActive && cardId === moneyPrinterIICardId) {
    nextMoneyPrinter.passiveIIAt = now;
  }

  if (!isActive && cardId === moneyPrinterIIICardId) {
    nextMoneyPrinter.passiveIIIAt = now;
  }

  const rows = await supabaseRequest<MemberRow[]>("members", {
    body: {
      links: {
        ...(syncedMember.links ?? {}),
        _activeBayoCards: nextActiveCards,
        _moneyPrinter: nextMoneyPrinter,
      },
      updated_at: new Date().toISOString(),
    },
    method: "PATCH",
    prefer: "return=representation",
    query: {
      member_number: `eq.${syncedMember.member_number}`,
      select: "*",
    },
  });

  return rows[0] ? getPublicMemberFromRow(rows[0]) : null;
}

export async function purchaseMemberBayoStamp(
  memberId: string,
  stampId: BayoStampId,
) {
  const stamp = bayoStamps.find((candidate) => candidate.id === stampId);
  if (!stamp) return { status: "not-found" } as const;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const member = await getMemberRowByNumber(memberId);
    if (!member) return { status: "not-found" } as const;
    const ownedStamps = getMemberBayoStamps(member);
    if (ownedStamps.includes(stamp.id)) {
      return { status: "owned", member: await getPublicMemberFromRow(member), points: 0 } as const;
    }

    if (stamp.id === "birthday" &&
        !isBirthdayOn(member.birthday_month, member.links?._birthdayDay)) {
      return { status: "birthday" } as const;
    }

    const coins = normalizePointBalance(member.bayo_coins);
    const tokens = getMemberBayoTokens(member);
    const tokenCost = stamp.tokenCost ?? 0;
    if (coins < stamp.coinCost) return { status: "coins" } as const;
    if (tokens < tokenCost) return { status: "tokens" } as const;

    const points = stamp.pointReward ?? defaultStampPointReward;
    const rows = await supabaseRequest<MemberRow[]>("members", {
      body: {
        ...(points ? getMemberPointAwardBody(member, points) : {}),
        ...(stamp.coinCost ? { bayo_coins: coins - stamp.coinCost } : {}),
        links: {
          ...(member.links ?? {}),
          ...(tokenCost ? { _bayoTokens: tokens - tokenCost } : {}),
          _bayoStamps: [...ownedStamps, stamp.id],
        },
        updated_at: new Date(Math.max(Date.now(), Date.parse(member.updated_at) + 1)).toISOString(),
      },
      method: "PATCH",
      prefer: "return=representation",
      query: {
        member_number: `eq.${member.member_number}`,
        deleted_at: "is.null",
        select: "*",
        updated_at: `eq.${member.updated_at}`,
      },
    });

    if (rows[0]) {
      return { status: "purchased", member: await getPublicMemberFromRow(rows[0]), points } as const;
    }
  }

  return { status: "retry" } as const;
}

export async function claimMemberMoneyPrinterI(memberId: string) {
  const member = await getMemberRowByNumber(memberId);

  if (!member) {
    return null;
  }

  const syncedMember = await syncMemberPassiveMoneyPrinter(member);
  const activeCards = getMemberActiveBayoCards(syncedMember);

  if (!activeCards.includes(moneyPrinterICardId)) {
    return {
      member: await getPublicMemberFromRow(syncedMember),
      points: 0,
    };
  }

  const now = Date.now();
  const moneyPrinter = getMemberMoneyPrinter(syncedMember);
  const result = getAccruedMoneyPrinterPoints(
    moneyPrinter.activeIAt,
    now,
    moneyPrinterIIntervalMs,
    moneyPrinterIPointValue,
  );
  const nextMoneyPrinter = {
    ...moneyPrinter,
    activeIAt: result.nextAt,
  };
  const rows = await supabaseRequest<MemberRow[]>("members", {
    body: {
      ...(result.points > 0
        ? getMemberPointAwardBody(syncedMember, result.points)
        : {}),
      links: {
        ...(syncedMember.links ?? {}),
        _moneyPrinter: nextMoneyPrinter,
      },
      updated_at: new Date().toISOString(),
    },
    method: "PATCH",
    prefer: "return=representation",
    query: {
      member_number: `eq.${syncedMember.member_number}`,
      select: "*",
    },
  });
  const updatedMember = rows[0] ?? syncedMember;

  return {
    member: await getPublicMemberFromRow(updatedMember),
    points: result.points * getBayPointMultiplier(syncedMember.rank),
  };
}

export async function getMemberProfileVisitCount(memberId: string) {
  const member = await getMemberRowByNumber(memberId);

  return member ? getMemberProfileVisits(member) : 0;
}

async function getMemberArticleReadCountFromRow(member: MemberRow) {
  const rows = await supabaseRequest<MemberArticleReadRow[]>(
    "member_article_reads",
    {
      query: {
        member_id: `eq.${member.id}`,
        select: "post_id",
      },
    },
  );

  return rows.length;
}

export async function getMemberArticleReadCount(memberId: string) {
  const member = await getMemberRowByNumber(memberId);

  return member ? getMemberArticleReadCountFromRow(member) : 0;
}

export async function getMemberCryptiProfileVisitCount(memberId: string) {
  const member = await getMemberRowByNumber(memberId);

  return member ? getMemberCryptiProfileVisits(member) : 0;
}

export async function listMemberOwnedCryptiTickerSymbols(memberId: string) {
  const member = await getMemberRowByNumber(memberId);

  return member
    ? normalizeCryptiOwnedTickerSymbols(member.links?._cryptiOwnedTickers)
    : [];
}

export async function addMemberOwnedCryptiTickerSymbol(
  memberId: string,
  symbol: string,
) {
  const member = await getMemberRowByNumber(memberId);

  if (!member) {
    throw new BaySpaceStorageError("Authenticated member not found.");
  }

  const ownedTickerSymbols = normalizeCryptiOwnedTickerSymbols([
    ...(member.links?._cryptiOwnedTickers ?? []),
    symbol,
  ]);

  const rows = await supabaseRequest<MemberRow[]>("members", {
    body: {
      links: {
        ...(member.links ?? {}),
        _cryptiOwnedTickers: ownedTickerSymbols,
      },
      updated_at: new Date().toISOString(),
    },
    method: "PATCH",
    prefer: "return=representation",
    query: {
      member_number: `eq.${member.member_number}`,
      select: "*",
    },
  });

  return rows[0]
    ? normalizeCryptiOwnedTickerSymbols(rows[0].links?._cryptiOwnedTickers)
    : ownedTickerSymbols;
}

export async function removeMemberOwnedCryptiTickerSymbol(
  memberId: string,
  symbol: string,
) {
  const member = await getMemberRowByNumber(memberId);

  if (!member) {
    throw new BaySpaceStorageError("Authenticated member not found.");
  }

  const normalizedSymbol = normalizeCryptiOwnedTickerSymbols([symbol])[0] ?? "";
  const ownedTickerSymbols = normalizeCryptiOwnedTickerSymbols(
    member.links?._cryptiOwnedTickers,
  ).filter((ownedSymbol) => ownedSymbol !== normalizedSymbol);

  const rows = await supabaseRequest<MemberRow[]>("members", {
    body: {
      links: {
        ...(member.links ?? {}),
        _cryptiOwnedTickers: ownedTickerSymbols,
      },
      updated_at: new Date().toISOString(),
    },
    method: "PATCH",
    prefer: "return=representation",
    query: {
      member_number: `eq.${member.member_number}`,
      select: "*",
    },
  });

  return rows[0]
    ? normalizeCryptiOwnedTickerSymbols(rows[0].links?._cryptiOwnedTickers)
    : ownedTickerSymbols;
}

export async function incrementMemberProfileVisitCount(
  memberId: string,
  viewerMemberId?: string,
) {
  const member = await getMemberRowByNumber(memberId);

  if (!member) {
    return null;
  }

  const profileVisits = getMemberProfileVisits(member) + 1;
  const rewardKey = viewerMemberId
    ? `profile-visit:${normalizeMember(viewerMemberId)}`
    : "";
  const rewardKeys = getMemberParticipationRewardKeys(member);
  const shouldReward =
    Boolean(rewardKey) &&
    normalizeMember(viewerMemberId ?? "") !== formatMemberId(member.member_number) &&
    !rewardKeys.includes(rewardKey);
  const rows = await supabaseRequest<MemberRow[]>("members", {
    body: {
      ...(shouldReward
        ? getMemberPointAwardBody(member, profileVisitPointValue)
        : {}),
      links: {
        ...(member.links ?? {}),
        _participationRewardKeys: shouldReward
          ? [...rewardKeys, rewardKey]
          : rewardKeys,
        _stats: {
          ...(member.links?._stats ?? {}),
          profileVisits,
        },
      },
      updated_at: new Date().toISOString(),
    },
    method: "PATCH",
    prefer: "return=representation",
    query: {
      member_number: `eq.${member.member_number}`,
      select: "*",
    },
  });

  const updatedMember = rows[0] ?? member;

  return {
    member: await getPublicMemberFromRow(updatedMember),
    pageVisits: getMemberProfileVisits(updatedMember),
    points: shouldReward ? profileVisitPointValue : 0,
  };
}

export async function incrementMemberCryptiProfileVisitCount(memberId: string) {
  const member = await getMemberRowByNumber(memberId);

  if (!member) {
    return null;
  }

  const profileVisits = getMemberCryptiProfileVisits(member) + 1;
  const rows = await supabaseRequest<MemberRow[]>("members", {
    body: {
      links: {
        ...(member.links ?? {}),
        _cryptiStats: {
          ...(member.links?._cryptiStats ?? {}),
          profileVisits,
        },
      },
      updated_at: new Date().toISOString(),
    },
    method: "PATCH",
    prefer: "return=representation",
    query: {
      member_number: `eq.${member.member_number}`,
      select: "*",
    },
  });

  return rows[0] ? getMemberCryptiProfileVisits(rows[0]) : profileVisits;
}

export async function getMemberTicketVoteNextAt(memberId: string) {
  const member = await getMemberRowByNumber(memberId);

  return member ? getMemberTicketVoteNextAtFromRow(member) : 0;
}

export async function listMemberTicketedPostIds(memberId: string) {
  const member = await getMemberRowByNumber(memberId);

  return member ? getMemberTicketedPostIds(member) : [];
}

export async function startMemberTicketVoteCooldown(
  memberId: string,
  nextAt: number,
) {
  const member = await getMemberRowByNumber(memberId);

  if (!member) {
    return 0;
  }

  const normalizedNextAt = normalizeTicketVoteNextAt(nextAt);
  const rows = await supabaseRequest<MemberRow[]>("members", {
    body: {
      links: {
        ...(member.links ?? {}),
        _ticketVote: {
          ...(member.links?._ticketVote ?? {}),
          nextAt: normalizedNextAt,
        },
      },
      updated_at: new Date().toISOString(),
    },
    method: "PATCH",
    prefer: "return=representation",
    query: {
      member_number: `eq.${member.member_number}`,
      select: "*",
    },
  });

  return rows[0] ? getMemberTicketVoteNextAtFromRow(rows[0]) : normalizedNextAt;
}

export async function getMemberCryptiTicketVoteNextAt(memberId: string) {
  const member = await getMemberRowByNumber(memberId);

  return member ? getMemberCryptiTicketVoteNextAtFromRow(member) : 0;
}

export async function listMemberCryptiTicketedPostIds(memberId: string) {
  const member = await getMemberRowByNumber(memberId);

  return member ? getMemberCryptiTicketedPostIds(member) : [];
}

export async function startMemberCryptiTicketVoteCooldown(
  memberId: string,
  nextAt: number,
) {
  const member = await getMemberRowByNumber(memberId);

  if (!member) {
    return 0;
  }

  const normalizedNextAt = normalizeTicketVoteNextAt(nextAt);
  const rows = await supabaseRequest<MemberRow[]>("members", {
    body: {
      links: {
        ...(member.links ?? {}),
        _cryptiTicketVote: {
          ...(member.links?._cryptiTicketVote ?? {}),
          nextAt: normalizedNextAt,
        },
      },
      updated_at: new Date().toISOString(),
    },
    method: "PATCH",
    prefer: "return=representation",
    query: {
      member_number: `eq.${member.member_number}`,
      select: "*",
    },
  });

  return rows[0]
    ? getMemberCryptiTicketVoteNextAtFromRow(rows[0])
    : normalizedNextAt;
}

export async function wipeMemberAccount(memberId: string) {
  const member = await getMemberRowByNumber(memberId);

  if (!member) {
    return false;
  }

  await supabaseRequest<PostRow[]>("posts", {
    body: {
      deleted_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    method: "PATCH",
    prefer: "return=minimal",
    query: { author_member_id: `eq.${member.id}` },
  });

  await supabaseRequest<PostCommentRow[]>("post_comments", {
    body: {
      deleted_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    method: "PATCH",
    prefer: "return=minimal",
    query: { author_member_id: `eq.${member.id}` },
  });

  await supabaseRequest<null>("post_truth_votes", {
    method: "DELETE",
    query: { member_id: `eq.${member.id}` },
  });

  await supabaseRequest<null>("member_article_reads", {
    method: "DELETE",
    query: { member_id: `eq.${member.id}` },
  });

  return true;
}

export async function deleteMemberAccount(memberId: string) {
  const member = await getMemberRowByNumber(memberId);

  if (!member) {
    return false;
  }

  await wipeMemberAccount(memberId);
  await supabaseRequest<MemberRow[]>("members", {
    body: {
      deleted_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    method: "PATCH",
    prefer: "return=minimal",
    query: { id: `eq.${member.id}` },
  });

  return true;
}

export async function verifyMemberPin(memberId: string, pin: string) {
  const member = await getMemberRowByNumber(memberId);

  if (!member) {
    return null;
  }

  const credential = await getCredential(member.id);

  if (!credential) {
    return null;
  }

  return hashPin(pin, credential.pin_salt) === credential.pin_hash
    ? getPublicMemberFromRow(member)
    : null;
}

export async function createMemberSession(memberId: string) {
  const member = await getMemberRowByNumber(memberId);

  if (!member) {
    return null;
  }

  const token = randomBytes(32).toString("hex");
  await supabaseRequest<MemberSessionRow[]>("member_sessions", {
    body: {
      expires_at: getSessionExpiry(),
      member_id: member.id,
      token_hash: hashToken(token),
    },
    method: "POST",
    prefer: "return=minimal",
  });

  return token;
}

export async function getMemberFromSessionToken(
  token: string,
  { includeParticipation = false } = {},
) {
  const member = await getMemberRowBySessionToken(token);
  if (!member) return null;

  const synced = await syncMemberRankProgress(
    await syncMemberPassiveMoneyPrinter(await syncMemberActivityYear(member)),
    includeParticipation,
  );
  if (!synced) return null;

  const activeMember = await getPublicMemberFromRow(synced.member);
  return includeParticipation
    ? { ...activeMember, rankParticipation: synced.rankParticipation }
    : activeMember;
}

export async function revokeMemberSession(token: string) {
  if (!token) {
    return;
  }

  await supabaseRequest<MemberSessionRow[]>("member_sessions", {
    body: {
      revoked_at: new Date().toISOString(),
    },
    method: "PATCH",
    prefer: "return=minimal",
    query: { token_hash: `eq.${hashToken(token)}` },
  });
}

export async function listPosts(
  category?: string,
  options: { includeCommentCounts?: boolean } = {},
) {
  const query: Record<string, string | number | boolean | undefined> = {
    deleted_at: "is.null",
    moderation_status: "eq.active",
    order: "created_at.desc",
    select: "*",
  };

  if (category) {
    query.category = `eq.${category}`;
  }

  const posts = await supabaseRequest<PostRow[]>("posts", { query });
  const publicPosts = posts.map(publicPost);

  if ((category !== "theory" && !options.includeCommentCounts) || posts.length === 0) {
    return publicPosts;
  }

  const comments = await supabaseRequest<PostCommentRow[]>("post_comments", {
    query: {
      deleted_at: "is.null",
      moderation_status: "eq.active",
      post_id: `in.(${posts.map((post) => post.id).join(",")})`,
      select: "post_id,author_member_id",
    },
  });
  const commentsByPostId = new Map<
    string,
    { authorIds: Set<string>; count: number }
  >();

  for (const comment of comments) {
    const summary = commentsByPostId.get(comment.post_id) ?? {
      authorIds: new Set<string>(),
      count: 0,
    };

    summary.count += 1;

    if (comment.author_member_id) {
      summary.authorIds.add(comment.author_member_id);
    }

    commentsByPostId.set(comment.post_id, summary);
  }

  return publicPosts.map((post) => {
    const summary = commentsByPostId.get(post.id);

    return {
      ...post,
      meta: {
        ...(post.meta ?? {}),
        commentAuthorCount: String(summary?.authorIds.size ?? 0),
        commentCount: String(summary?.count ?? 0),
      },
    };
  });
}

function isCommentablePost(post: PostRow | null) {
  return Boolean(post) && post?.meta?.cryptiPost !== "true";
}

async function getCommentablePostRow(postId: string) {
  const posts = await supabaseRequest<PostRow[]>("posts", {
    query: {
      deleted_at: "is.null",
      id: `eq.${postId}`,
      moderation_status: "eq.active",
      select: "*",
    },
  });
  const post = posts[0] ?? null;

  return isCommentablePost(post) ? post : null;
}

async function getActiveTruthVotes(postId: string) {
  const pageSize = 500;
  const votes: PostTruthVoteRow[] = [];
  let afterMemberId: string | undefined;

  while (true) {
    const page = await supabaseRequest<PostTruthVoteRow[]>("post_truth_votes", {
      query: {
        limit: pageSize,
        member_id: afterMemberId ? `gt.${afterMemberId}` : undefined,
        order: "member_id.asc",
        post_id: `eq.${postId}`,
        select: "*",
      },
    });
    votes.push(...page);
    if (page.length < pageSize) return votes;
    afterMemberId = page[page.length - 1].member_id;
  }
}

async function syncPostTruthVoteMeta(post: PostRow, userMemberId?: string) {
  const votes = await getActiveTruthVotes(post.id);
  const summary = summarizeTruthVotes(votes, userMemberId);
  const updatedPosts = await supabaseRequest<PostRow[]>("posts", {
    body: {
      meta: {
        ...(post.meta ?? {}),
        truthAverageScore: summary.averageScore.toFixed(1),
        truthPointTenths: String(summary.pointValue * 10),
        truthScoreTotal: String(summary.scoreTotal),
        truthVoteCount: String(summary.voteCount),
      },
      updated_at: new Date().toISOString(),
    },
    method: "PATCH",
    prefer: "return=representation",
    query: {
      id: `eq.${post.id}`,
      select: "*",
    },
  });

  return { post: publicPost(updatedPosts[0]), summary };
}

type LibraryCardActivity = {
  id?: string;
  body?: string;
  created_at: string;
  post: Pick<PostRow, "id" | "category" | "title" | "meta">;
};

export async function listRecentArticleReadIds(memberNumber: string, category: "theory" | "daily-food") {
  const member = await getMemberRowByNumber(memberNumber);
  if (!member) return [];

  // Include the previous month because the current week can straddle a month boundary.
  const [year, month] = getPacificDateKey().split("-").map(Number);
  const rangeStart = new Date(Date.UTC(year, month - 2, 1)).toISOString();
  const pageSize = 500;
  const ids: string[] = [];
  for (let offset = 0; ; offset += pageSize) {
    const rows = await supabaseRequest<Pick<MemberArticleReadRow, "post_id">[]>("member_article_reads", {
      query: {
        member_id: `eq.${member.id}`,
        "post.category": `eq.${category}`,
        "post.created_at": `gte.${rangeStart}`,
        select: "post_id,post:posts!inner()",
        order: "post_id.asc",
        limit: pageSize,
        offset,
      },
    });
    ids.push(...rows.map(({ post_id }) => post_id));
    if (rows.length < pageSize) return ids;
  }
}

export async function listLibraryCardActivity(
  memberNumber: string,
  view: "articles" | "comments",
) {
  const member = await getMemberRowByNumber(memberNumber);
  if (!member) return [];

  const comments = view === "comments";
  const pageSize = 500;
  const activity = [];

  for (let offset = 0; ; offset += pageSize) {
    const rows = await supabaseRequest<LibraryCardActivity[]>(
      comments ? "post_comments" : "member_article_reads",
      {
        query: {
          ...(comments
            ? {
                author_member_id: `eq.${member.id}`,
                deleted_at: "is.null",
                moderation_status: "eq.active",
              }
            : { member_id: `eq.${member.id}` }),
          "post.category": "in.(theory,daily-food,top-story)",
          "post.deleted_at": "is.null",
          "post.moderation_status": "eq.active",
          order: comments ? "created_at.desc,id.desc" : "created_at.desc,post_id.desc",
          select: `${comments ? "id,body," : ""}created_at,post:posts!inner(id,category,title,meta)`,
          limit: pageSize,
          offset,
        },
      },
    );

    for (const { id, body, created_at, post } of rows) {
      if (isCryptiPost(post)) continue;
      activity.push({
        id: id ?? post.id,
        postId: post.id,
        category: post.category,
        title: post.title,
        body,
        date: created_at,
      });
    }
    if (rows.length < pageSize) return activity;
  }
}

export async function listPostComments(postId: string) {
  const post = await getCommentablePostRow(postId);

  if (!post) {
    return null;
  }

  const comments = await supabaseRequest<PostCommentRow[]>("post_comments", {
    query: {
      deleted_at: "is.null",
      moderation_status: "eq.active",
      order: "created_at.asc",
      post_id: `eq.${post.id}`,
      select: "*",
    },
  });
  const authorIds = Array.from(
    new Set(
      comments
        .map((comment) => comment.author_member_id)
        .filter((memberId): memberId is string => Boolean(memberId)),
    ),
  );
  const authors = authorIds.length
    ? await supabaseRequest<MemberRow[]>("members", {
        query: {
          deleted_at: "is.null",
          id: `in.(${authorIds.join(",")})`,
          select: "*",
        },
      })
    : [];
  const authorsById = new Map(authors.map((author) => [author.id, author]));

  return comments.map((comment) =>
    publicPostComment(
      comment,
      comment.author_member_id
        ? authorsById.get(comment.author_member_id)
        : undefined,
    ),
  );
}

export async function createPostComment(
  postId: string,
  memberId: string | undefined,
  body: string,
) {
  const [post, member] = await Promise.all([
    getCommentablePostRow(postId),
    memberId ? getMemberRowByNumber(memberId) : Promise.resolve(null),
  ]);
  const normalizedBody = body.trim();
  const commentBody = Array.from(normalizedBody).slice(0, 500).join("");

  if (!post || !commentBody) {
    return null;
  }

  const isCurrentEvents =
    post.category === "daily-food" || post.category === "top-story";
  const pointCost = isCurrentEvents ? Array.from(commentBody).length : 0;

  if (isCurrentEvents && !member) {
    throw new BaySpaceStorageError(
      "Sign in to comment on Current Events",
      401,
    );
  }

  if (
    member &&
    pointCost > normalizePointBalance(member.available_points)
  ) {
    throw new BaySpaceStorageError(
      `This comment costs ${pointCost} points. Your available balance is ${normalizePointBalance(member.available_points)}.`,
      402,
    );
  }

  let chargedMember: MemberRow | null = null;

  if (member && pointCost > 0) {
    const chargedRows = await supabaseRequest<MemberRow[]>("members", {
      body: {
        available_points:
          normalizePointBalance(member.available_points) - pointCost,
        updated_at: new Date().toISOString(),
      },
      method: "PATCH",
      prefer: "return=representation",
      query: {
        id: `eq.${member.id}`,
        select: "*",
        updated_at: `eq.${member.updated_at}`,
      },
    });

    chargedMember = chargedRows[0] ?? null;

    if (!chargedMember) {
      throw new BaySpaceStorageError(
        "Your point balance changed. Please try the comment again.",
        409,
      );
    }
  }

  try {
    const comments = await supabaseRequest<PostCommentRow[]>("post_comments", {
      body: {
        author_member_id: member?.id ?? null,
        author_member_number: member?.member_number ?? null,
        body: commentBody,
        post_id: post.id,
      },
      method: "POST",
      prefer: "return=representation",
      query: { select: "*" },
    });
    const rewardedMember =
      member && post.category === "theory" && post.author_member_id !== member.id
        ? await applyMemberParticipationReward(
            member,
            `comment:${post.id}`,
            participationCommentPointValue,
            true,
          )
        : null;

    return {
      comment: publicPostComment(comments[0], member ?? undefined),
      pointCost,
      remainingPoints: rewardedMember
        ? normalizePointBalance(rewardedMember.available_points)
        : chargedMember
          ? normalizePointBalance(chargedMember.available_points)
        : member
          ? normalizePointBalance(member.available_points)
          : null,
    };
  } catch (error) {
    if (chargedMember && pointCost > 0) {
      try {
        await supabaseRequest<MemberRow[]>("members", {
          body: {
            available_points:
              normalizePointBalance(chargedMember.available_points) + pointCost,
            updated_at: new Date().toISOString(),
          },
          method: "PATCH",
          prefer: "return=minimal",
          query: {
            id: `eq.${chargedMember.id}`,
            updated_at: `eq.${chargedMember.updated_at}`,
          },
        });
      } catch (refundError) {
        console.error("Unable to refund failed Current Events comment", refundError);
      }
    }

    throw error;
  }
}

export async function deleteRecentPostComment(
  postId: string,
  commentId: string,
) {
  const post = await getCommentablePostRow(postId);

  if (!post || post.category !== "theory") {
    return "not-conspiracy" as const;
  }

  const cutoff = new Date(Date.now() - 2 * 60 * 1000).toISOString();
  const deletedAt = new Date().toISOString();
  const comments = await supabaseRequest<PostCommentRow[]>("post_comments", {
    body: {
      deleted_at: deletedAt,
      updated_at: deletedAt,
    },
    method: "PATCH",
    prefer: "return=representation",
    query: {
      created_at: `gte.${cutoff}`,
      deleted_at: "is.null",
      id: `eq.${commentId}`,
      moderation_status: "eq.active",
      post_id: `eq.${postId}`,
      select: "*",
    },
  });

  return comments.length > 0 ? ("deleted" as const) : ("expired" as const);
}

export async function getPostTruthVoteSummary(
  postId: string,
  memberId?: string,
) {
  const post = await getCommentablePostRow(postId);

  if (!post) {
    return null;
  }

  const [member, votes] = await Promise.all([
    memberId ? getMemberRowByNumber(memberId) : Promise.resolve(null),
    getActiveTruthVotes(post.id),
  ]);

  return isCurrentEventPost(post)
    ? summarizeCurrentEventRatings(votes, member?.id)
    : summarizeTruthVotes(votes, member?.id);
}

export async function setCurrentEventRating(
  postId: string,
  memberId: string,
  dimension: "truth" | "relevance",
  score: number,
) {
  const post = await getCommentablePostRow(postId);
  if (!post || !isCurrentEventPost(post)) return null;
  if (!Number.isInteger(score) || score < 0 || score > 11) {
    throw new Error("Invalid Current Events rating");
  }

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const member = await getMemberRowByNumber(memberId);
    if (!member) return null;
    const rewardKey = `truth-vote:${post.id}`;
    const change = dimension === "truth" && post.author_member_id !== member.id
      ? getParticipationRewardChange(member, rewardKey, currentEventTruthVotePointValue, score > 0)
      : null;
    const reward = change ? { ...change.pointBody, reward_keys: change.keys } : null;
    const result = await supabaseRequest<{ retry?: boolean; notFound?: boolean; alreadyVoted?: boolean }>(
      "rpc/set_current_event_rating", {
        method: "POST",
        body: {
          p_post_id: post.id,
          p_member_number: Number(memberId),
          p_dimension: dimension,
          p_score: score,
          p_expected_updated_at: member.updated_at,
          p_reward: reward,
        },
      },
    );
    if (result.notFound) return null;
    if (result.retry) continue;
    const votes = await getActiveTruthVotes(post.id);
    return {
      summary: summarizeCurrentEventRatings(votes, member.id),
      alreadyVoted: result.alreadyVoted,
    };
  }
  throw new Error("Your balance changed. Please vote again.");
}

export async function togglePostTruthVote(
  postId: string,
  memberId: string,
  score: number,
) {
  const normalizedScore = Math.max(0, Math.min(11, Math.floor(score)));
  const [post, member] = await Promise.all([
    getCommentablePostRow(postId),
    getMemberRowByNumber(memberId),
  ]);

  if (!post || !member) {
    return null;
  }

  if (isCurrentEventPost(post)) {
    return setCurrentEventRating(postId, memberId, "truth", normalizedScore);
  }

  const existingVotes = await supabaseRequest<PostTruthVoteRow[]>(
    "post_truth_votes",
    {
      query: {
        member_id: `eq.${member.id}`,
        post_id: `eq.${post.id}`,
        select: "*",
      },
    },
  );
  const existingVote = existingVotes[0] ?? null;
  const removesVote = existingVote?.score === normalizedScore;

  if (removesVote) {
    await supabaseRequest<null>("post_truth_votes", {
      method: "DELETE",
      query: {
        member_id: `eq.${member.id}`,
        post_id: `eq.${post.id}`,
      },
    });
  } else if (existingVote) {
    await supabaseRequest<PostTruthVoteRow[]>("post_truth_votes", {
      body: {
        point_value:
          getTruthVotePointValue(normalizedScore) *
          getTruthVoteCardMultiplier(member, post),
        score: normalizedScore,
        updated_at: new Date().toISOString(),
      },
      method: "PATCH",
      prefer: "return=minimal",
      query: {
        member_id: `eq.${member.id}`,
        post_id: `eq.${post.id}`,
      },
    });
  } else {
    await supabaseRequest<PostTruthVoteRow[]>("post_truth_votes", {
      body: {
        member_id: member.id,
        point_value:
          getTruthVotePointValue(normalizedScore) *
          getTruthVoteCardMultiplier(member, post),
        post_id: post.id,
        score: normalizedScore,
      },
      method: "POST",
      prefer: "return=minimal",
    });
  }

  if (post.author_member_id !== member.id) {
    const rewardPoints =
      post.category === "daily-food" || post.category === "top-story"
        ? currentEventTruthVotePointValue
        : participationTruthVotePointValue;

    await applyMemberParticipationReward(
      member,
      `truth-vote:${post.id}`,
      rewardPoints,
      !removesVote,
    );
  }

  return syncPostTruthVoteMeta(post, member.id);
}

export async function listPostsByAuthor(memberId: string) {
  const memberNumber = getMemberNumber(memberId);
  const posts = await supabaseRequest<PostRow[]>("posts", {
    query: {
      anonymous: "eq.false",
      author_member_number: `eq.${memberNumber}`,
      deleted_at: "is.null",
      incognito: "eq.false",
      moderation_status: "eq.active",
      order: "created_at.desc",
      select: "*",
    },
  });

  return posts.map(publicPost);
}

export async function listPostsByAuthorForStats(memberId: string) {
  const memberNumber = getMemberNumber(memberId);
  const posts = await supabaseRequest<PostRow[]>("posts", {
    query: {
      author_member_number: `eq.${memberNumber}`,
      deleted_at: "is.null",
      moderation_status: "eq.active",
      order: "created_at.desc",
      select: "*",
    },
  });

  return posts.map(publicPost);
}

function getStatsPostRow(
  post: BayPost,
  favoriteCounts: Record<string, number>,
): BayStatsPostRow {
  const cryptiPost = isCryptiPost(post);
  const engagementPointTenths = cryptiPost
    ? getPostPointTenths(post, favoriteCounts)
    : getBaySpacePostPointTenths(post, favoriteCounts);
  const basePointTenths =
    (cryptiPost
      ? getCryptiProfilePostBasePoints(post)
      : getBaySpaceProfilePostBasePoints(post)) * 10;

  return {
    diamonds: getPostFavoriteCount(post.id, favoriteCounts),
    headline: post.title,
    id: post.id,
    points: formatPointTenths(basePointTenths + engagementPointTenths),
    shares: getBayPostShareLinkClickCount(post),
    tickets: cryptiPost
      ? getPostTicketCount(post)
      : getBaySpacePostTicketCount(post),
    views: getBayPostVisitCount(post),
  };
}

function getStatsParticipationRow(
  post: BayPost,
  articleReadPointsByPostId: Map<string, number>,
  favoritePostIds: Set<string>,
  ticketedPostIds: Set<string>,
  sharesByPostId: Map<string, number>,
): BayStatsParticipationRow {
  const readPoints = getPositiveInteger(articleReadPointsByPostId.get(post.id));

  return {
    diamond: favoritePostIds.has(post.id),
    headline: post.title,
    id: post.id,
    points: String(readPoints),
    shares: getPositiveInteger(sharesByPostId.get(post.id)),
    ticket: ticketedPostIds.has(post.id),
    views: readPoints > 0 ? 1 : 0,
  };
}

async function listMemberArticleReadsForStats(member: MemberRow) {
  return supabaseRequest<MemberArticleReadRow[]>("member_article_reads", {
    query: {
      member_id: `eq.${member.id}`,
      order: "created_at.desc",
      select: "*",
    },
  });
}

async function listMemberPostSharesForStats(member: MemberRow) {
  try {
    return await supabaseRequest<MemberPostShareRow[]>("member_post_shares", {
      query: {
        member_id: `eq.${member.id}`,
        order: "updated_at.desc",
        select: "*",
      },
    });
  } catch (error) {
    if (isMemberPostShareTableMissing(error)) {
      return [];
    }

    throw error;
  }
}

async function recordMemberPostShare(member: MemberRow, post: PostRow) {
  let existingRows: MemberPostShareRow[];

  try {
    existingRows = await supabaseRequest<MemberPostShareRow[]>(
      "member_post_shares",
      {
        query: {
          member_id: `eq.${member.id}`,
          post_id: `eq.${post.id}`,
          select: "*",
        },
      },
    );
  } catch (error) {
    if (isMemberPostShareTableMissing(error)) {
      return false;
    }

    throw error;
  }

  const existing = existingRows[0] ?? null;

  if (existing) {
    await supabaseRequest<MemberPostShareRow[]>("member_post_shares", {
      body: {
        share_count: getPositiveInteger(existing.share_count) + 1,
        updated_at: new Date().toISOString(),
      },
      method: "PATCH",
      prefer: "return=minimal",
      query: {
        member_id: `eq.${member.id}`,
        post_id: `eq.${post.id}`,
      },
    });
    return false;
  }

  try {
    await supabaseRequest<MemberPostShareRow[]>("member_post_shares", {
      body: {
        member_id: member.id,
        post_id: post.id,
        share_count: 1,
      },
      method: "POST",
      prefer: "return=minimal",
    });
    return true;
  } catch (error) {
    if (isMemberPostShareTableMissing(error)) {
      return false;
    }

    if (!isMemberPostShareUniqueViolation(error)) {
      throw error;
    }

    return false;
  }
}

function getStatsMiscRows(member: MemberRow): BayStatsMiscRow[] {
  const baySpaceProfileVisits = getMemberProfileVisits(member);
  const cryptiProfileVisits = getMemberCryptiProfileVisits(member);

  return [
    {
      label: "BaySpace profile visits",
      points: String(baySpaceProfileVisits * profileVisitPointValue),
      value: baySpaceProfileVisits.toLocaleString("en-US"),
    },
    {
      label: "+CRYPTI profile visits",
      points: "0",
      value: cryptiProfileVisits.toLocaleString("en-US"),
    },
    {
      label: "available points",
      points: String(normalizePointBalance(member.available_points)),
      value: normalizePointBalance(member.available_points).toLocaleString(
        "en-US",
      ),
    },
    {
      label: "lifetime points",
      points: String(normalizePointBalance(member.lifetime_points)),
      value: normalizePointBalance(member.lifetime_points).toLocaleString(
        "en-US",
      ),
    },
    {
      label: "Bayo Coins",
      points: "0",
      value: normalizePointBalance(member.bayo_coins).toLocaleString("en-US"),
    },
    {
      label: "Bayo Tokens",
      points: "0",
      value: getMemberBayoTokens(member).toLocaleString("en-US"),
    },
  ];
}

async function syncMemberActivityYear(member: MemberRow): Promise<MemberRow> {
  if ((member.links?._activityYear ?? firstActivityYear) >= getActivityYear()) return member;
  const rows = await supabaseRequest<MemberRow[]>("rpc/ensure_member_activity_year", {
    method: "POST", body: { p_member_number: member.member_number },
  });
  if (!rows[0]) throw new BaySpaceStorageError("Unable to start the new activity year.");
  return rows[0];
}

async function getMemberYearWallet(member: MemberRow, year: number): Promise<MemberRow> {
  const currentYear = getActivityYear();
  if (year === currentYear) return member;
  if (year < currentYear) {
    const rows = await supabaseRequest<{ wallet: Pick<MemberRow, "lifetime_points" | "available_points" | "bayo_coins" | "links"> }[]>("member_year_archives", {
      query: { member_id: `eq.${member.id}`, year: `eq.${year}`, select: "wallet" },
    });
    if (rows[0]) return { ...member, ...rows[0].wallet,
      links: { ...rows[0].wallet.links, _cryptiStats: member.links?._cryptiStats } };
  }
  return { ...member, lifetime_points: 0, available_points: 0, bayo_coins: 0,
    links: { _bayoTokens: 0, _lifetimeBayoTokens: 0, _stats: { profileVisits: 0 }, _cryptiStats: member.links?._cryptiStats } };
}

export async function getPublicMemberYearTotals(memberId: string, year: number) {
  const stored = await getMemberRowByNumber(memberId);
  if (!stored) return { points: 0, tokens: 0, profileVisits: 0 };
  const member = await getMemberYearWallet(await syncMemberActivityYear(stored), year);
  return { points: normalizePointBalance(member.lifetime_points), tokens: getMemberLifetimeBayoTokens(member), profileVisits: getMemberProfileVisits(member) };
}

export async function getMemberStats(memberId: string, year = getActivityYear()): Promise<BayMemberStats> {
  const storedMember = await getMemberRowByNumber(memberId);

  if (!storedMember) {
    throw new BaySpaceStorageError("Authenticated member not found.");
  }

  const member = await syncMemberActivityYear(storedMember);
  const wallet = await getMemberYearWallet(member, year);
  const posts = (await listPosts()).filter((post) => isCryptiPost(post) || getRecordYear(post.createdAt) === year);
  const postIds = posts.map((post) => post.id);
  const [
    favoriteCounts,
    favoritePostIds,
    articleReads,
    postShares,
  ] = await Promise.all([
    countSavedPosts(postIds),
    listSavedPostIds(memberId),
    listMemberArticleReadsForStats(member),
    listMemberPostSharesForStats(member),
  ]);

  const favoritePostIdSet = new Set(favoritePostIds);
  const articleReadPointsByPostId = new Map(
    articleReads.map((row) => [row.post_id, getPositiveInteger(row.point_value)]),
  );
  const baySpaceTicketedPostIds = new Set(getMemberTicketedPostIds(member));
  const cryptiTicketedPostIds = new Set(getMemberCryptiTicketedPostIds(member));
  const allTicketedPostIds = new Set([
    ...baySpaceTicketedPostIds,
    ...cryptiTicketedPostIds,
  ]);
  const sharesByPostId = new Map(
    postShares.map((row) => [row.post_id, getPositiveInteger(row.share_count)]),
  );
  const participatedPostIds = new Set([
    ...articleReads.map((row) => row.post_id),
    ...favoritePostIds,
    ...Array.from(allTicketedPostIds),
    ...postShares.map((row) => row.post_id),
  ]);

  const ownPosts = posts.filter((post) => post.author === memberId);
  const ownCryptiPosts = ownPosts.filter(isCryptiPost);
  const ownBaySpacePosts = ownPosts.filter((post) => !isCryptiPost(post));
  const participationPosts = posts.filter((post) =>
    participatedPostIds.has(post.id),
  );

  return {
    baySpaceParticipation: participationPosts
      .filter((post) => !isCryptiPost(post))
      .map((post) =>
        getStatsParticipationRow(
          post,
          articleReadPointsByPostId,
          favoritePostIdSet,
          baySpaceTicketedPostIds,
          sharesByPostId,
        ),
      ),
    conspiracyPosts: ownBaySpacePosts
      .filter((post) => post.category === "theory")
      .map((post) => getStatsPostRow(post, favoriteCounts)),
    cryptiBuzzPosts: ownCryptiPosts
      .filter((post) => getCryptiPostSourceMode(post) === "S")
      .map((post) => getStatsPostRow(post, favoriteCounts)),
    cryptiDegenPosts: ownCryptiPosts
      .filter((post) => getCryptiPostSourceMode(post) === "Q")
      .map((post) => getStatsPostRow(post, favoriteCounts)),
    cryptiNewsPosts: ownCryptiPosts
      .filter((post) => getCryptiPostSourceMode(post) === "R")
      .map((post) => getStatsPostRow(post, favoriteCounts)),
    cryptiParticipation: participationPosts
      .filter(isCryptiPost)
      .map((post) =>
        getStatsParticipationRow(
          post,
          articleReadPointsByPostId,
          favoritePostIdSet,
          cryptiTicketedPostIds,
          sharesByPostId,
        ),
      ),
    factsPosts: ownBaySpacePosts
      .filter((post) => post.category === "daily-food")
      .map((post) => getStatsPostRow(post, favoriteCounts)),
    miscPoints: getStatsMiscRows(wallet).map((row) => row.label === "lifetime points" ? { ...row, label: "year points" } : row),
  };
}

export async function createPost(input: NewPostInput, authorMember: BayMember) {
  if (isKnowSomethingCategory(input.meta?.theoryCategory)) {
    throw new BaySpaceStorageError("Use the Know Something form to publish a note.", 403);
  }
  return insertMemberPost(input, authorMember);
}

// This is the only publishing path open to every member. Never forward
// client-supplied category, metadata, or author flags to the general insert.
export function createMemberKnowSomethingPost(title: string, body: string, member: BayMember) {
  return insertMemberPost({
    title,
    body,
    author: member.member,
    anonymous: false,
    category: "theory",
    meta: { theoryCategory: knowSomethingCategory },
  }, member);
}

async function insertMemberPost(input: NewPostInput, authorMember: BayMember) {
  const author = await getMemberRowByNumber(authorMember.member);

  if (!author) {
    throw new BaySpaceStorageError("Authenticated member not found.");
  }

  if (input.category === "daily-food") {
    const dailyFoodCategory = String(
      input.meta?.dailyFoodCategory ?? "Misc",
    ).trim() || "Misc";
    const existingPosts = await supabaseRequest<Array<Pick<PostRow, "id">>>(
      "posts",
      {
        query: {
          category: "eq.daily-food",
          date_key: `eq.${getPacificDateKey()}`,
          deleted_at: "is.null",
          "meta->>dailyFoodCategory": `eq.${dailyFoodCategory}`,
          limit: 5,
          select: "id",
        },
      },
    );

    if (existingPosts.length >= 5) {
      throw new BaySpaceStorageError(
        "That Current Events category has reached its five-post limit today.",
        409,
      );
    }
  }

  let posts: PostRow[];

  try {
    posts = await supabaseRequest<PostRow[]>("posts", {
      body: {
        anonymous: Boolean(input.anonymous),
        author_member_id: author.id,
        author_member_number: author.member_number,
        body: String(input.body ?? ""),
        category: input.category,
        incognito: Boolean(input.incognito),
        meta: input.meta ?? {},
        shelf_code: input.shelfCode ?? null,
        shelf_label: input.shelfLabel ?? null,
        title: String(input.title ?? "").slice(0, 140),
      },
      method: "POST",
      prefer: "return=representation",
      query: { select: "*" },
    });
  } catch (error) {
    if (
      input.category === "daily-food" &&
      error instanceof SupabaseServerError &&
      error.status === 409
    ) {
      throw new BaySpaceStorageError(
        "That Current Events category has reached its five-post limit today.",
        409,
      );
    }

    throw error;
  }

  return publicPost(posts[0]);
}

export async function createGuestKnowSomethingPost(title: string, body: string, deleteToken: string) {
  const [post] = await supabaseRequest<PostRow[]>("posts", {
    body: {
      anonymous: true,
      author_member_id: null,
      author_member_number: null,
      body,
      category: "theory",
      meta: {
        theoryCategory: knowSomethingCategory,
        _guestDeleteHash: hashToken(deleteToken),
      },
      title,
    },
    method: "POST",
    prefer: "return=representation",
    query: { select: "*" },
  });

  return publicPost(post);
}

export async function deleteKnowSomethingPost(postId: string, deleteToken: string) {
  const now = new Date();
  const [post] = await supabaseRequest<Array<{ id: string }>>("posts", {
    body: { deleted_at: now.toISOString(), updated_at: now.toISOString() },
    method: "PATCH",
    prefer: "return=representation",
    query: {
      id: `eq.${postId}`,
      author_member_id: "is.null",
      author_member_number: "is.null",
      anonymous: "eq.true",
      category: "eq.theory",
      deleted_at: "is.null",
      created_at: `gt.${new Date(now.getTime() - knowSomethingDeleteWindowMs).toISOString()}`,
      "meta->>theoryCategory": `eq.${knowSomethingCategory}`,
      "meta->>_guestDeleteHash": `eq.${hashToken(deleteToken)}`,
      select: "id",
    },
  });
  return Boolean(post);
}

export async function deletePost(postId: string, actorMember: BayMember) {
  const posts = await supabaseRequest<PostRow[]>("posts", {
    query: {
      deleted_at: "is.null",
      id: `eq.${postId}`,
      select: "*",
    },
  });
  const post = posts[0];

  if (!post) {
    return false;
  }

  const actorMemberNumber = getMemberNumber(actorMember.member);
  if (post.author_member_number !== actorMemberNumber) {
    return false;
  }

  await supabaseRequest<PostRow[]>("posts", {
    body: {
      deleted_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    method: "PATCH",
    prefer: "return=minimal",
    query: { id: `eq.${post.id}` },
  });

  return true;
}

export async function updatePostAnonymous(
  postId: string,
  actorMember: BayMember,
  anonymous: boolean,
) {
  const posts = await supabaseRequest<PostRow[]>("posts", {
    query: {
      deleted_at: "is.null",
      id: `eq.${postId}`,
      select: "*",
    },
  });
  const post = posts[0];

  if (!post) {
    return null;
  }

  const actorMemberNumber = getMemberNumber(actorMember.member);
  if (post.author_member_number !== actorMemberNumber) {
    return null;
  }

  const updatedPosts = await supabaseRequest<PostRow[]>("posts", {
    body: {
      anonymous,
      updated_at: new Date().toISOString(),
    },
    method: "PATCH",
    prefer: "return=representation",
    query: {
      id: `eq.${post.id}`,
      select: "*",
    },
  });

  return publicPost(updatedPosts[0]);
}

export async function incrementPostTicketVoteCount(postId: string) {
  const posts = await supabaseRequest<PostRow[]>("posts", {
    query: {
      category: "eq.daily-food",
      deleted_at: "is.null",
      id: `eq.${postId}`,
      moderation_status: "eq.active",
      select: "*",
    },
  });
  const post = posts[0];

  if (!post) {
    return null;
  }

  const ticketVotes = getPostTicketVoteCount(post) + 1;
  const updatedPosts = await supabaseRequest<PostRow[]>("posts", {
    body: {
      meta: {
        ...(post.meta ?? {}),
        ticketVotes: String(ticketVotes),
      },
      updated_at: new Date().toISOString(),
    },
    method: "PATCH",
    prefer: "return=representation",
    query: {
      id: `eq.${post.id}`,
      select: "*",
    },
  });

  return {
    post: publicPost(updatedPosts[0]),
    ticketVotes,
  };
}

export async function togglePostTicketVote(memberId: string, postId: string) {
  const member = await getMemberRowByNumber(memberId);

  if (!member) {
    throw new BaySpaceStorageError("Authenticated member not found.");
  }

  const posts = await supabaseRequest<PostRow[]>("posts", {
    query: {
      category: "in.(daily-food,theory,library-submission)",
      deleted_at: "is.null",
      id: `eq.${postId}`,
      moderation_status: "eq.active",
      select: "*",
    },
  });
  const post = posts[0];

  if (!post || post.meta?.cryptiPost === "true") {
    return null;
  }

  const ticketedPostIds = getMemberTicketedPostIds(member);
  const isTicketed = ticketedPostIds.includes(post.id);
  const nextTicketedPostIds = isTicketed
    ? ticketedPostIds.filter((ticketedPostId) => ticketedPostId !== post.id)
    : [...ticketedPostIds, post.id];
  const ticketVotes = Math.max(
    0,
    getPostTicketVoteCount(post) + (isTicketed ? -1 : 1),
  );

  const [updatedPosts] = await Promise.all([
    supabaseRequest<PostRow[]>("posts", {
      body: {
        meta: {
          ...(post.meta ?? {}),
          ticketVotes: String(ticketVotes),
        },
        updated_at: new Date().toISOString(),
      },
      method: "PATCH",
      prefer: "return=representation",
      query: {
        id: `eq.${post.id}`,
        select: "*",
      },
    }),
    supabaseRequest<MemberRow[]>("members", {
      body: {
        links: {
          ...(member.links ?? {}),
          _ticketVote: {
            ...(member.links?._ticketVote ?? {}),
            postIds: nextTicketedPostIds,
          },
        },
        updated_at: new Date().toISOString(),
      },
      method: "PATCH",
      prefer: "return=minimal",
      query: {
        member_number: `eq.${member.member_number}`,
      },
    }),
  ]);

  if (post.category === "theory" && post.author_member_id !== member.id) {
    const updatedMember = await getMemberRowByNumber(memberId);

    if (updatedMember) {
      await applyMemberParticipationReward(
        updatedMember,
        `ticket:${post.id}`,
        participationTicketPointValue,
        !isTicketed,
      );
    }
  }

  return {
    post: publicPost(updatedPosts[0]),
    ticketed: !isTicketed,
    ticketVotes,
  };
}

async function awardArticleReadPoints(member: MemberRow) {
  const rows = await supabaseRequest<MemberRow[]>("members", {
    body: {
      ...getMemberPointAwardBody(member, articleReadPointValue),
      updated_at: new Date().toISOString(),
    },
    method: "PATCH",
    prefer: "return=representation",
    query: {
      id: `eq.${member.id}`,
      select: "*",
    },
  });

  return rows[0]
    ? getPublicMemberFromRow(rows[0])
    : getPublicMemberFromRow(member);
}

async function recordMemberArticleRead(memberId: string, post: PostRow) {
  const member = await getMemberRowByNumber(memberId);

  if (!member) {
    return null;
  }
  const readPoints = articleReadPointValue * getBayPointMultiplier(member.rank);

  const existing = await supabaseRequest<MemberArticleReadRow[]>(
    "member_article_reads",
    {
      query: {
        member_id: `eq.${member.id}`,
        post_id: `eq.${post.id}`,
        select: "post_id",
      },
    },
  );

  if (existing.length) {
    return {
      articlesRead: await getMemberArticleReadCountFromRow(member),
      earned: false,
      member: await getPublicMemberFromRow(member),
      points: 0,
    };
  }

  try {
    await supabaseRequest<MemberArticleReadRow[]>("member_article_reads", {
      body: {
        member_id: member.id,
        point_value: readPoints,
        post_id: post.id,
      },
      method: "POST",
      prefer: "return=minimal",
    });
  } catch (error) {
    if (!isMemberArticleReadUniqueViolation(error)) {
      throw error;
    }

    return {
      articlesRead: await getMemberArticleReadCountFromRow(member),
      earned: false,
      member: await getPublicMemberFromRow(member),
      points: 0,
    };
  }

  return {
    articlesRead: await getMemberArticleReadCountFromRow(member),
    earned: true,
    member: await awardArticleReadPoints(member),
    points: readPoints,
  };
}

export async function incrementPostVisitCount(
  postId: string,
  viewerMemberId?: string,
  { countGuestVisit = true } = {},
) {
  const posts = await supabaseRequest<PostRow[]>("posts", {
    query: {
      deleted_at: "is.null",
      id: `eq.${postId}`,
      moderation_status: "eq.active",
      select: "*",
    },
  });
  const post = posts[0];

  if (!post) {
    return null;
  }

  const readReward = viewerMemberId
    ? await recordMemberArticleRead(viewerMemberId, post)
    : null;
  const shouldCountVisit = viewerMemberId ? readReward?.earned === true : countGuestVisit;
  const postVisits =
    getPostVisitCount(post) + (shouldCountVisit ? 1 : 0);
  const updatedPosts = shouldCountVisit
    ? await supabaseRequest<PostRow[]>("posts", {
        body: {
          meta: {
            ...(post.meta ?? {}),
            postVisits: String(postVisits),
          },
          updated_at: new Date().toISOString(),
        },
        method: "PATCH",
        prefer: "return=representation",
        query: {
          id: `eq.${post.id}`,
          select: "*",
        },
      })
    : [post];

  return {
    post: publicPost(updatedPosts[0]),
    postVisits,
    readReward,
  };
}

export async function incrementPostShareLinkClickCount(
  postId: string,
  sharerMemberId?: string,
) {
  const posts = await supabaseRequest<PostRow[]>("posts", {
    query: {
      deleted_at: "is.null",
      id: `eq.${postId}`,
      moderation_status: "eq.active",
      select: "*",
    },
  });
  const post = posts[0];

  if (!post) {
    return null;
  }

  const shareLinkClicks = getPostShareLinkClickCount(post) + 1;
  const updatedPosts = await supabaseRequest<PostRow[]>("posts", {
    body: {
      meta: {
        ...(post.meta ?? {}),
        shareLinkClicks: String(shareLinkClicks),
      },
      updated_at: new Date().toISOString(),
    },
    method: "PATCH",
    prefer: "return=representation",
    query: {
      id: `eq.${post.id}`,
      select: "*",
    },
  });
  const sharer = sharerMemberId
    ? await getMemberRowByNumber(sharerMemberId)
    : null;

  if (sharer) {
    const isFirstShare = await recordMemberPostShare(sharer, post);

    if (isFirstShare && post.author_member_id !== sharer.id) {
      await applyMemberParticipationReward(
        sharer,
        `share:${post.id}`,
        participationSharePointValue,
        true,
      );
    }
  }

  return {
    post: publicPost(updatedPosts[0]),
    shareLinkClicks,
  };
}

export async function toggleCryptiPostTicketVote(
  memberId: string,
  postId: string,
) {
  const member = await getMemberRowByNumber(memberId);

  if (!member) {
    throw new BaySpaceStorageError("Authenticated member not found.");
  }

  const posts = await supabaseRequest<PostRow[]>("posts", {
    query: {
      category: "eq.theory",
      deleted_at: "is.null",
      id: `eq.${postId}`,
      moderation_status: "eq.active",
      select: "*",
    },
  });
  const post = posts[0];

  if (!post || post.meta?.cryptiPost !== "true") {
    return null;
  }

  const ticketedPostIds = getMemberCryptiTicketedPostIds(member);
  const isTicketed = ticketedPostIds.includes(post.id);
  const nextTicketedPostIds = isTicketed
    ? ticketedPostIds.filter((ticketedPostId) => ticketedPostId !== post.id)
    : [...ticketedPostIds, post.id];
  const cryptiTicketVotes = Math.max(
    0,
    getPostCryptiTicketVoteCount(post) + (isTicketed ? -1 : 1),
  );

  const [updatedPosts] = await Promise.all([
    supabaseRequest<PostRow[]>("posts", {
      body: {
        meta: {
          ...(post.meta ?? {}),
          cryptiTicketVotes: String(cryptiTicketVotes),
        },
        updated_at: new Date().toISOString(),
      },
      method: "PATCH",
      prefer: "return=representation",
      query: {
        id: `eq.${post.id}`,
        select: "*",
      },
    }),
    supabaseRequest<MemberRow[]>("members", {
      body: {
        links: {
          ...(member.links ?? {}),
          _cryptiTicketVote: {
            ...(member.links?._cryptiTicketVote ?? {}),
            postIds: nextTicketedPostIds,
          },
        },
        updated_at: new Date().toISOString(),
      },
      method: "PATCH",
      prefer: "return=minimal",
      query: {
        member_number: `eq.${member.member_number}`,
      },
    }),
  ]);

  return {
    post: publicPost(updatedPosts[0]),
    ticketed: !isTicketed,
    ticketVotes: cryptiTicketVotes,
  };
}

const directMessageMaxLength = 1000;
const directMessageRetentionMs = 7 * 24 * 60 * 60 * 1000;

function getDirectMessageExpiresAt() {
  return new Date(Date.now() + directMessageRetentionMs).toISOString();
}

function normalizeDirectMessageBody(body: string) {
  return body.trim().replace(/\s+\n/g, "\n").slice(0, directMessageMaxLength);
}

async function cleanupExpiredDirectMessages() {
  await supabaseRequest<null>("direct_messages", {
    method: "DELETE",
    query: {
      expires_at: `lte.${new Date().toISOString()}`,
    },
  });
}

async function getMemberRowsByIds(memberIds: string[]) {
  const uniqueMemberIds = Array.from(new Set(memberIds.filter(Boolean)));

  if (!uniqueMemberIds.length) {
    return [];
  }

  return supabaseRequest<MemberRow[]>("members", {
    query: {
      deleted_at: "is.null",
      id: `in.(${uniqueMemberIds.join(",")})`,
      select: "*",
    },
  });
}

async function getDirectMessageBlocksForMember(memberId: string) {
  return supabaseRequest<DirectMessageBlockRow[]>("direct_message_blocks", {
    query: {
      or: `(blocker_member_id.eq.${memberId},blocked_member_id.eq.${memberId})`,
      select: "*",
    },
  });
}

async function getDirectMessageBlocksBetween(
  firstMemberId: string,
  secondMemberId: string,
) {
  if (firstMemberId === secondMemberId) {
    return [];
  }

  return supabaseRequest<DirectMessageBlockRow[]>("direct_message_blocks", {
    query: {
      or: `(and(blocker_member_id.eq.${firstMemberId},blocked_member_id.eq.${secondMemberId}),and(blocker_member_id.eq.${secondMemberId},blocked_member_id.eq.${firstMemberId}))`,
      select: "*",
    },
  });
}

function getDirectMessageBlockFlags(
  blocks: DirectMessageBlockRow[],
  currentMemberId: string,
  otherMemberId: string,
) {
  return {
    hasBlockedMe: blocks.some(
      (block) =>
        block.blocker_member_id === otherMemberId &&
        block.blocked_member_id === currentMemberId,
    ),
    isBlockedByMe: blocks.some(
      (block) =>
        block.blocker_member_id === currentMemberId &&
        block.blocked_member_id === otherMemberId,
    ),
  };
}

export async function listDirectConversations(memberId: string) {
  const member = await getMemberRowByNumber(memberId);

  if (!member) {
    return [];
  }

  await cleanupExpiredDirectMessages();

  const [messages, blocks] = await Promise.all([
    supabaseRequest<DirectMessageRow[]>("direct_messages", {
      query: {
        expires_at: `gt.${new Date().toISOString()}`,
        or: `(sender_member_id.eq.${member.id},recipient_member_id.eq.${member.id})`,
        order: "created_at.desc",
        select: "*",
      },
    }),
    getDirectMessageBlocksForMember(member.id),
  ]);
  const conversationsByMemberId = new Map<string, DirectMessageRow>();

  messages.forEach((message) => {
    const otherMemberId =
      message.sender_member_id === member.id
        ? message.recipient_member_id
        : message.sender_member_id;

    if (!conversationsByMemberId.has(otherMemberId)) {
      conversationsByMemberId.set(otherMemberId, message);
    }
  });

  const conversationMemberIds = Array.from(conversationsByMemberId.keys());
  const members = await getMemberRowsByIds([member.id, ...conversationMemberIds]);
  const membersById = new Map(members.map((memberRow) => [memberRow.id, memberRow]));

  return conversationMemberIds
    .map<BayDirectConversation | null>((otherMemberId) => {
      const otherMember = membersById.get(otherMemberId);
      const latestMessage = conversationsByMemberId.get(otherMemberId);

      if (!otherMember || !latestMessage) {
        return null;
      }

      const unreadCount = messages.filter(
        (message) =>
          message.sender_member_id === otherMemberId &&
          message.recipient_member_id === member.id &&
          !message.read_at,
      ).length;
      const blockFlags = getDirectMessageBlockFlags(
        blocks,
        member.id,
        otherMemberId,
      );

      return {
        ...blockFlags,
        latestMessage: publicDirectMessage(latestMessage, member.id, membersById),
        member: publicDirectMessageMember(otherMember),
        unreadCount,
      };
    })
    .filter(
      (conversation): conversation is BayDirectConversation =>
        Boolean(conversation),
    );
}

export async function getDirectConversation(
  memberId: string,
  otherMemberId: string,
) {
  const [member, otherMember] = await Promise.all([
    getMemberRowByNumber(memberId),
    getMemberRowByNumber(otherMemberId),
  ]);

  if (!member || !otherMember) {
    return null;
  }

  await cleanupExpiredDirectMessages();

  const [messages, blocks] = await Promise.all([
    supabaseRequest<DirectMessageRow[]>("direct_messages", {
      query: {
        expires_at: `gt.${new Date().toISOString()}`,
        or: `(and(sender_member_id.eq.${member.id},recipient_member_id.eq.${otherMember.id}),and(sender_member_id.eq.${otherMember.id},recipient_member_id.eq.${member.id}))`,
        order: "created_at.asc",
        select: "*",
      },
    }),
    getDirectMessageBlocksBetween(member.id, otherMember.id),
  ]);
  const unreadIncomingMessages = messages.filter(
    (message) =>
      message.sender_member_id === otherMember.id &&
      message.recipient_member_id === member.id &&
      !message.read_at,
  );
  const markedReadAt = unreadIncomingMessages.length
    ? new Date().toISOString()
    : "";

  if (markedReadAt) {
    await supabaseRequest<DirectMessageRow[]>("direct_messages", {
      body: { read_at: markedReadAt },
      method: "PATCH",
      prefer: "return=minimal",
      query: {
        read_at: "is.null",
        recipient_member_id: `eq.${member.id}`,
        sender_member_id: `eq.${otherMember.id}`,
      },
    });
  }

  const membersById = new Map([
    [member.id, member],
    [otherMember.id, otherMember],
  ]);
  const blockFlags = getDirectMessageBlockFlags(blocks, member.id, otherMember.id);

  return {
    ...blockFlags,
    member: publicDirectMessageMember(otherMember),
    messages: messages.map((message) =>
      publicDirectMessage(
        message,
        member.id,
        membersById,
        markedReadAt &&
          message.sender_member_id === otherMember.id &&
          message.recipient_member_id === member.id
          ? markedReadAt
          : undefined,
      ),
    ),
  };
}

export async function createDirectMessage(
  senderMemberId: string,
  recipientMemberId: string,
  body: string,
) {
  const [sender, recipient] = await Promise.all([
    getMemberRowByNumber(senderMemberId),
    getMemberRowByNumber(recipientMemberId),
  ]);
  const messageBody = normalizeDirectMessageBody(body);

  if (!sender) {
    throw new BaySpaceStorageError("Authenticated member not found.");
  }

  if (!recipient || !messageBody) {
    return { blocked: false, message: null, recipient: null };
  }

  await cleanupExpiredDirectMessages();

  const blocks = await getDirectMessageBlocksBetween(sender.id, recipient.id);

  if (blocks.length) {
    return {
      ...getDirectMessageBlockFlags(blocks, sender.id, recipient.id),
      blocked: true,
      message: null,
      recipient: publicDirectMessageMember(recipient),
    };
  }

  const rows = await supabaseRequest<DirectMessageRow[]>("direct_messages", {
    body: {
      body: messageBody,
      expires_at: getDirectMessageExpiresAt(),
      recipient_member_id: recipient.id,
      sender_member_id: sender.id,
    },
    method: "POST",
    prefer: "return=representation",
    query: { select: "*" },
  });
  const membersById = new Map([
    [sender.id, sender],
    [recipient.id, recipient],
  ]);

  return {
    blocked: false,
    hasBlockedMe: false,
    isBlockedByMe: false,
    message: publicDirectMessage(rows[0], sender.id, membersById),
    recipient: publicDirectMessageMember(recipient),
  };
}

export async function setDirectMessageBlock(
  blockerMemberId: string,
  blockedMemberId: string,
  blocked: boolean,
) {
  const [blocker, blockedMember] = await Promise.all([
    getMemberRowByNumber(blockerMemberId),
    getMemberRowByNumber(blockedMemberId),
  ]);

  if (!blocker) {
    throw new BaySpaceStorageError("Authenticated member not found.");
  }

  if (!blockedMember || blocker.id === blockedMember.id) {
    return null;
  }

  if (!blocked) {
    await supabaseRequest<null>("direct_message_blocks", {
      method: "DELETE",
      query: {
        blocked_member_id: `eq.${blockedMember.id}`,
        blocker_member_id: `eq.${blocker.id}`,
      },
    });
  } else {
    const existingBlocks = await supabaseRequest<DirectMessageBlockRow[]>(
      "direct_message_blocks",
      {
        query: {
          blocked_member_id: `eq.${blockedMember.id}`,
          blocker_member_id: `eq.${blocker.id}`,
          select: "*",
        },
      },
    );

    if (!existingBlocks.length) {
      await supabaseRequest<DirectMessageBlockRow[]>("direct_message_blocks", {
        body: {
          blocked_member_id: blockedMember.id,
          blocker_member_id: blocker.id,
        },
        method: "POST",
        prefer: "return=minimal",
      });
    }
  }

  const blocks = await getDirectMessageBlocksBetween(blocker.id, blockedMember.id);

  return {
    member: publicDirectMessageMember(blockedMember),
    ...getDirectMessageBlockFlags(blocks, blocker.id, blockedMember.id),
  };
}

export async function listSavedPostIds(memberId: string) {
  const member = await getMemberRowByNumber(memberId);

  if (!member) {
    return [];
  }

  const rows = await supabaseRequest<SavedPostRow[]>("saved_posts", {
    query: {
      member_id: `eq.${member.id}`,
      order: "created_at.desc",
      select: "post_id",
    },
  });

  return rows.map((row) => row.post_id);
}

export async function listSavedPostsByMember(memberId: string) {
  const member = await getMemberRowByNumber(memberId);

  if (!member) {
    return [];
  }

  const savedRows = await supabaseRequest<SavedPostRow[]>("saved_posts", {
    query: {
      member_id: `eq.${member.id}`,
      order: "created_at.desc",
      select: "post_id",
    },
  });
  const postIds = savedRows.map((row) => row.post_id);

  if (!postIds.length) {
    return [];
  }

  const posts = await supabaseRequest<PostRow[]>("posts", {
    query: {
      deleted_at: "is.null",
      id: `in.(${postIds.join(",")})`,
      incognito: "eq.false",
      moderation_status: "eq.active",
      select: "*",
    },
  });
  const postsById = new Map(posts.map((post) => [post.id, publicPost(post)]));

  return postIds
    .map((postId) => postsById.get(postId))
    .filter((post): post is BayPost => Boolean(post));
}

export async function toggleSavedPost(memberId: string, postId: string) {
  const [member, posts] = await Promise.all([
    getMemberRowByNumber(memberId),
    supabaseRequest<PostRow[]>("posts", {
      query: {
        deleted_at: "is.null",
        id: `eq.${postId}`,
        moderation_status: "eq.active",
        select: "*",
      },
    }),
  ]);
  const post = posts[0] ?? null;

  if (!member || !post) {
    throw new BaySpaceStorageError("Member or post not found.", 404);
  }

  const existing = await supabaseRequest<SavedPostRow[]>("saved_posts", {
    query: {
      member_id: `eq.${member.id}`,
      post_id: `eq.${postId}`,
      select: "member_id,post_id",
    },
  });

  if (existing.length) {
    await supabaseRequest<null>("saved_posts", {
      method: "DELETE",
      query: {
        member_id: `eq.${member.id}`,
        post_id: `eq.${postId}`,
      },
    });

    if (post.author_member_id !== member.id) {
      await applyMemberParticipationReward(
        member,
        `favorite:${post.id}`,
        participationFavoritePointValue,
        false,
      );
    }

    return false;
  }

  await supabaseRequest<SavedPostRow[]>("saved_posts", {
    body: {
      member_id: member.id,
      post_id: postId,
    },
    method: "POST",
    prefer: "return=minimal",
  });

  if (post.author_member_id !== member.id) {
    await applyMemberParticipationReward(
      member,
      `favorite:${post.id}`,
      participationFavoritePointValue,
      true,
    );
  }

  return true;
}

export async function countSavedPost(postId: string) {
  const counts = await countSavedPosts([postId]);

  return counts[postId] ?? 0;
}

export async function countSavedPosts(postIds: string[]) {
  if (!postIds.length) {
    return {};
  }

  const rows = await supabaseRequest<SavedPostRow[]>("saved_posts", {
    query: {
      post_id: `in.(${postIds.join(",")})`,
      select: "post_id",
    },
  });

  return rows.reduce<Record<string, number>>((counts, row) => {
    counts[row.post_id] = (counts[row.post_id] ?? 0) + 1;
    return counts;
  }, {});
}
