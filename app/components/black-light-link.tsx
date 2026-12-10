"use client";

import ComingSoonButton from "./coming-soon-button";

export default function BlackLightLink({ articlePath }: { articlePath: string }) {
  const label = articlePath.startsWith("/theories") ? "Find conspiracy" : "Find article";
  return (
    <ComingSoonButton
      className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[#72c16a]/40 bg-[#72c16a]/10 px-3 py-2 text-sm font-bold text-[#cde0ca] transition hover:border-[#90d587] hover:bg-[#72c16a]/20 focus:outline-none focus:ring-2 focus:ring-[#90d587]"
      aria-label={`${label} — coming soon`}
      title={`${label} — coming soon`}
    >
      <span aria-hidden="true">🔦</span>
    </ComingSoonButton>
  );
}
