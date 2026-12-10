import { getPacificDateKey } from "./pacific-date";

export const firstActivityYear = 2026;
export function getActivityYear(date = new Date()) {
  return Number(getPacificDateKey(date).slice(0, 4));
}
export function getYearDateFilter(year: number) {
  return `(created_at.gte.${year}-01-01T08:00:00.000Z,created_at.lt.${year + 1}-01-01T08:00:00.000Z)`;
}
export function getRecordYear(createdAt: string) {
  const date = new Date(createdAt);
  return Number.isFinite(date.getTime()) ? getActivityYear(date) : 0;
}
export function getActivityYears(date = new Date()) {
  const last = Math.max(2027, getActivityYear(date));
  return Array.from({ length: last - firstActivityYear + 1 }, (_, index) => last - index);
}
export function parseActivityYear(value: string | null, date = new Date()) {
  if (value === null) return getActivityYear(date);
  const year = Number(value);
  return /^\d{4}$/.test(value) && getActivityYears(date).includes(year) ? year : null;
}
