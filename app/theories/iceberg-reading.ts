"use client";

const openedByReader = new Map<string | null, Set<string>>();
const guestKey = (id: string) => `bay-space-conspiracy-opened:${id}`;

export function rememberConspiracyOpen(id: string, readerId: string | null) {
  let opened = openedByReader.get(readerId);
  if (!opened) {
    opened = new Set();
    openedByReader.set(readerId, opened);
  }
  opened.add(id);

  if (readerId === null) {
    try {
      window.localStorage.setItem(guestKey(id), "1");
    } catch {
      // The in-memory history still works when storage is disabled.
    }
  }
}

export function hasOpenedConspiracyStory(id: string, readerId: string | null) {
  if (openedByReader.get(readerId)?.has(id)) return true;
  if (readerId !== null) return false;
  try {
    return Boolean(window.localStorage.getItem(guestKey(id)) ??
      window.localStorage.getItem(`bay-space-qualified-theory-view:${id}`));
  } catch {
    return false;
  }
}
