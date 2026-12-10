"use client";

import { getActivityYears } from "../../lib/activity-year";

export default function ActivityYearSwitch({ year, onChange, disabled = false }: {
  year: number; onChange: (year: number) => void; disabled?: boolean;
}) {
  const years = getActivityYears();
  const index = years.indexOf(year);
  return (
    <div className="inline-flex items-center gap-3 rounded-full border border-[#72c1af]/50 px-4 py-2 text-sm text-[#d7fff2]" aria-label="Statistics year">
      <span aria-live="polite">{String(year).slice(-2)}&apos;</span>
      <button type="button" disabled={disabled} className="rounded-full px-2 focus-visible:outline-2 disabled:opacity-50"
        aria-label={`Show ${years[(index + 1) % years.length]} statistics`}
        onClick={() => onChange(years[(index + 1) % years.length])}>→</button>
    </div>
  );
}
