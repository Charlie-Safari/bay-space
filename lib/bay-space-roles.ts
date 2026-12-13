import type { BayPostCategory } from "./bay-space-types";
import {
  defaultBayRank,
  defaultMemberRole,
  defaultMemberTitle,
  getBayRankConfig,
  getBayRankLabel,
  normalizeBayRank,
  publicReadCategories,
  type BayRank,
  type CryptiRank,
  type GateKey,
} from "./bay-space-ranks";
import { cryptiAgreementVersion } from "./bay-space-agreement";

type BaySpaceRole = {
  allowedCategories: BayPostCategory[];
  canUseAnonymous: boolean;
  canUseIncognito: boolean;
  description: string;
  id: string;
  label: string;
  requiresAdminCode?: boolean;
  requiresBayoGate?: boolean;
  reviewLabel?: string;
  title: string;
};

type PermissionSubject =
  | string
  | {
      cryptiRank?: CryptiRank | string;
      cryptiAgreementAcceptedAt?: string | null;
      cryptiAgreementVersion?: string | null;
      gateKeys?: Array<GateKey | string>;
      rank?: BayRank | string;
      roles?: string;
    }
  | null
  | undefined;

export const baySpaceRoles: BaySpaceRole[] = [
  {
    allowedCategories: ["theory", "library-submission"],
    canUseAnonymous: true,
    canUseIncognito: true,
    description:
      "Admin account. Can post anywhere and access protected Bay Space data views.",
    id: "admin",
    label: "Admin",
    title: "Bay Space Admin",
  },
  {
    allowedCategories: [],
    canUseAnonymous: false,
    canUseIncognito: false,
    description: "Read Conspiracy, Current Events, and Library posts. Publish notes in Conspiracy → Know Something.",
    id: "reader",
    label: "Reader I",
    title: "Reader I",
  },
  {
    allowedCategories: [],
    canUseAnonymous: false,
    canUseIncognito: false,
    description: "Legacy reader account. Promotes into the new Reader ladder.",
    id: "curious reader",
    label: "Curious Reader",
    title: "Reader",
  },
  {
    allowedCategories: [],
    canUseAnonymous: false,
    canUseIncognito: false,
    description: "Can wager on polls and retains Poster I access.",
    id: "reader-ii",
    label: "Reader II",
    title: "Reader II",
  },
  {
    allowedCategories: ["theory", "library-submission"],
    canUseAnonymous: false,
    canUseIncognito: false,
    description: "Can post in Conspiracy and Library, comment, vote on polls, and take the quiz.",
    id: "poster",
    label: "Poster I",
    title: "Poster I",
  },
  {
    allowedCategories: ["theory", "library-submission"],
    canUseAnonymous: true,
    canUseIncognito: false,
    description: "Can post in Library and conspiracies.",
    id: "poster-ii",
    label: "Poster II",
    title: "Poster II",
  },
  {
    allowedCategories: ["theory", "library-submission"],
    canUseAnonymous: true,
    canUseIncognito: true,
    description:
      "Can post in Conspiracy and Library. Current Events requires Oracle.",
    id: "poster-iii",
    label: "Poster III",
    title: "Poster III",
  },
  {
    allowedCategories: ["theory", "library-submission"],
    canUseAnonymous: true,
    canUseIncognito: true,
    description:
      "Graduated account. Can post in Conspiracy and Library and exchange points for Bayo Coins. Current Events requires Oracle.",
    id: "graduation",
    label: "Graduation",
    title: "Graduation",
  },
  {
    allowedCategories: ["library-submission"],
    canUseAnonymous: false,
    canUseIncognito: false,
    description:
      "Legacy creator account. Can post in Library. Current Events requires Oracle.",
    id: "influencer - daily food",
    label: "Author/influencer - Current Events",
    title: "Author/influencer - Current Events",
  },
  {
    allowedCategories: ["theory", "library-submission"],
    canUseAnonymous: true,
    canUseIncognito: true,
    description:
      "Can only post in Conspiracy and Library. Anon and incog available.",
    id: "influencer - theories",
    label: "Author/influencer - Conspiracy",
    title: "Author/influencer - Conspiracy",
  },
  {
    allowedCategories: ["theory", "library-submission"],
    canUseAnonymous: true,
    canUseIncognito: true,
    description:
      "Bayo+ member. Can post in Conspiracy and Library. Anon posts link to the user profile.",
    id: "bayo club",
    label: "Bayo+ Member",
    requiresBayoGate: true,
    title: "Bayo+ Member",
  },
  {
    allowedCategories: ["theory", "library-submission"],
    canUseAnonymous: true,
    canUseIncognito: true,
    description:
      "Can post in Conspiracy, Library, and +CRYPTI. Current Events requires Oracle.",
    id: "crypti",
    label: "+CRYPTI",
    reviewLabel: "+CRYPTI",
    requiresBayoGate: true,
    title: "+CRYPTI",
  },
];

function getRolesText(subject: PermissionSubject) {
  return typeof subject === "string" ? subject : subject?.roles ?? "";
}

function getGateKeys(subject: PermissionSubject) {
  return typeof subject === "string" ? [] : subject?.gateKeys ?? [];
}

function getCryptiRank(subject: PermissionSubject) {
  return typeof subject === "string" ? "" : subject?.cryptiRank ?? "";
}

function splitRoles(roles: string) {
  return roles
    .split(",")
    .map((role) => role.trim().toLowerCase())
    .filter(Boolean);
}

function getRankFromLegacyRoles(roles: string): BayRank {
  const normalizedRoles = splitRoles(roles);

  if (normalizedRoles.includes("graduation")) {
    return "graduation";
  }

  if (
    normalizedRoles.includes("poster-iii") ||
    normalizedRoles.includes("crypti") ||
    normalizedRoles.includes("bayo club")
  ) {
    return "poster-iii";
  }

  if (
    normalizedRoles.includes("poster-ii") ||
    normalizedRoles.includes("influencer - daily food") ||
    normalizedRoles.includes("influencer - theories")
  ) {
    return "poster-ii";
  }

  if (normalizedRoles.includes("poster")) {
    return "poster";
  }

  if (normalizedRoles.includes("reader-ii")) {
    return "reader-ii";
  }

  return defaultBayRank;
}

function getPermissionRank(subject: PermissionSubject) {
  if (typeof subject !== "string" && subject?.rank) {
    return normalizeBayRank(subject.rank);
  }

  return getRankFromLegacyRoles(getRolesText(subject));
}

export function getRoleConfig(role: string) {
  return baySpaceRoles.find(
    (roleConfig) => roleConfig.id === role.trim().toLowerCase(),
  );
}

export function getPrimaryRoleConfig(roles: string) {
  const selectedRole = splitRoles(roles)[0] ?? "";

  return getRoleConfig(selectedRole);
}

export function getRoleLabel(role: string) {
  return getRoleConfig(role)?.label ?? getBayRankLabel(role);
}

export function getRoleReviewLabel(role: string) {
  const roleConfig = getRoleConfig(role);

  return roleConfig?.reviewLabel ?? roleConfig?.label ?? getBayRankLabel(role);
}

export function getRoleDescription(role: string) {
  return getRoleConfig(role)?.description ?? "";
}

export function getAccountTitle(roles: string) {
  return getPrimaryRoleConfig(roles)?.title ?? defaultMemberTitle;
}

export function getRoleAcronym(subject: PermissionSubject) {
  return isOracle(subject)
    ? "🔮"
    : isCrypti(subject)
      ? "+"
      : isBayoClub(subject)
        ? "🦉"
        : "";
}

export function getAllowedReadCategories(subject: PermissionSubject) {
  if (!subject) return publicReadCategories;
  if (isAdmin(subject)) {
    return [
      "top-story",
      "daily-food",
      "theory",
      "library-submission",
    ] satisfies BayPostCategory[];
  }

  return getBayRankConfig(getPermissionRank(subject)).canReadCategories;
}

export function canReadCategory(
  subject: PermissionSubject,
  category: BayPostCategory,
) {
  return getAllowedReadCategories(subject).includes(category);
}

export function getAllowedPostCategories(subject: PermissionSubject) {
  if (isAdmin(subject) || isOracle(subject)) {
    return [
      "top-story",
      "daily-food",
      "theory",
      "library-submission",
    ] satisfies BayPostCategory[];
  }

  const rankCategories =
    getBayRankConfig(getPermissionRank(subject)).allowedPostCategories;
  const roleCategories =
    getPrimaryRoleConfig(getRolesText(subject))?.allowedCategories ?? [];

  return Array.from(new Set([...rankCategories, ...roleCategories]));
}

export function canPostCategory(
  subject: PermissionSubject,
  category: BayPostCategory,
) {
  return getAllowedPostCategories(subject).includes(category);
}

export function hasCreatorAccess(subject: PermissionSubject) {
  const roles = getRolesText(subject);

  return (
    isAdmin(subject) ||
    getPrimaryRoleConfig(roles)?.id.startsWith("influencer -") ||
    getBayRankConfig(getPermissionRank(subject)).allowedPostCategories.length > 0
  );
}

export function isGhostRole(subject: PermissionSubject) {
  return getPrimaryRoleConfig(getRolesText(subject))?.id.startsWith("author -") ?? false;
}

export function canUseAnonymousPosting(subject: PermissionSubject) {
  return (
    isAdmin(subject) ||
    getPrimaryRoleConfig(getRolesText(subject))?.canUseAnonymous ||
    getBayRankConfig(getPermissionRank(subject)).level >= getBayRankConfig("poster-ii").level
  );
}

export function canUsePosterParticipation(subject: PermissionSubject) {
  return Boolean(subject) && (
    isAdmin(subject) ||
    getBayRankConfig(getPermissionRank(subject)).level >= getBayRankConfig("poster").level
  );
}

export function canWagerOnPolls(subject: PermissionSubject) {
  return Boolean(subject) && (
    isAdmin(subject) ||
    getBayRankConfig(getPermissionRank(subject)).level >= getBayRankConfig("reader-ii").level
  );
}

export function canUseIncognitoPosting(subject: PermissionSubject) {
  return (
    isAdmin(subject) ||
    getPrimaryRoleConfig(getRolesText(subject))?.canUseIncognito ||
    getBayRankConfig(getPermissionRank(subject)).level >= 5
  );
}

export function needsAdminCode(_roles: string) {
  void _roles;

  return false;
}

export function needsBayoGate(_roles: string) {
  void _roles;

  return false;
}

export function needsPrescreenAccess(_roles: string) {
  void _roles;

  return false;
}

export function isBayoClub(subject: PermissionSubject) {
  const roles = splitRoles(getRolesText(subject));
  const gateKeys = getGateKeys(subject);

  return roles.includes("bayo club") || gateKeys.includes("bayo-plus");
}

export function isAdmin(subject: PermissionSubject) {
  return splitRoles(getRolesText(subject)).includes("admin");
}

export function isOracle(subject: PermissionSubject) {
  return (
    typeof subject !== "string" &&
    normalizeBayRank(subject?.rank) === "graduation" &&
    getCryptiRank(subject) === "oracle" &&
    getGateKeys(subject).includes("oracle-badge")
  );
}

export function canAccessAdminAnalytics(subject: PermissionSubject) {
  return isAdmin(subject);
}

export function isCrypti(subject: PermissionSubject) {
  const roles = splitRoles(getRolesText(subject));
  const gateKeys = getGateKeys(subject);
  const cryptiRank = getCryptiRank(subject);

  return (
    isAdmin(subject) ||
    roles.includes("crypti") ||
    roles.includes("crypti-plus") ||
    gateKeys.includes("crypti-plus") ||
    cryptiRank === "reader-iii" ||
    cryptiRank === "poster-iv" ||
    cryptiRank === "poster-v" ||
    cryptiRank === "oracle"
  );
}

export function hasAcceptedCurrentCryptiAgreement(subject: PermissionSubject) {
  return (
    typeof subject !== "string" &&
    Boolean(subject?.cryptiAgreementAcceptedAt) &&
    subject?.cryptiAgreementVersion === cryptiAgreementVersion
  );
}

export function hasOwnedCryptiAccessBadges(subject: PermissionSubject) {
  return (
    typeof subject !== "string" &&
    normalizeBayRank(subject?.rank) === "graduation" &&
    getGateKeys(subject).includes("crypti-plus")
  );
}

export function canAccessCrypti(subject: PermissionSubject) {
  return (
    isAdmin(subject) ||
    hasOwnedCryptiAccessBadges(subject) ||
    (isCrypti(subject) && hasAcceptedCurrentCryptiAgreement(subject))
  );
}

export { defaultMemberRole, defaultMemberTitle };
