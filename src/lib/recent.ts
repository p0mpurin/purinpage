"use client";

import type { LinkItem } from "@/lib/links";

/** The links this browser opened most recently, newest first. Kept on this device only. */

const RECENT_KEY = "wired_sys_recent_v1";
const RECENT_EVENT = "wired_recent_change";
const MAX_RECENT = 8;

export type RecentLink = Pick<LinkItem, "name" | "url" | "description">;

export const EMPTY_RECENT: RecentLink[] = [];
let snapshotRaw: string | null = null;
let snapshotValue: RecentLink[] = EMPTY_RECENT;

export function getRecentSnapshot(): RecentLink[] {
  let raw: string | null;
  try {
    raw = localStorage.getItem(RECENT_KEY);
  } catch {
    return EMPTY_RECENT;
  }
  if (raw === null) return EMPTY_RECENT;
  if (raw !== snapshotRaw) {
    snapshotRaw = raw;
    try {
      const parsed = JSON.parse(raw);
      snapshotValue = Array.isArray(parsed) ? parsed : EMPTY_RECENT;
    } catch {
      snapshotValue = EMPTY_RECENT;
    }
  }
  return snapshotValue;
}

export function subscribeRecent(onChange: () => void): () => void {
  window.addEventListener(RECENT_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(RECENT_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function addRecent(link: LinkItem) {
  const entry: RecentLink = { name: link.name, url: link.url, description: link.description };
  const next = [entry, ...getRecentSnapshot().filter((r) => r.url.toLowerCase() !== link.url.toLowerCase())].slice(
    0,
    MAX_RECENT,
  );
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(RECENT_EVENT));
  } catch {
    // storage blocked: nothing to remember this visit
  }
}

export function clearRecent() {
  try {
    localStorage.removeItem(RECENT_KEY);
    window.dispatchEvent(new Event(RECENT_EVENT));
  } catch {
    // ignore
  }
}
