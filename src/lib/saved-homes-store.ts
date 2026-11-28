"use client";

import { useSyncExternalStore } from "react";

/**
 * Saved homes live only in this browser (localStorage). No account, no server copy.
 * Storage can be unavailable (private mode, blocked site data) or corrupted; every
 * read/write is guarded and the page keeps working with an in-memory list.
 */
export const SAVED_HOMES_KEY = "punya.saved.v1";
export const SAVED_HOMES_MAX = 100;
const MAX_ID_LENGTH = 100;

export type SavedRef = { providerKey: string; listingId: string };

const same = (a: SavedRef, b: SavedRef) => a.providerKey === b.providerKey && a.listingId === b.listingId;

function isRef(value: unknown): value is SavedRef {
  if (typeof value !== "object" || value === null) return false;
  const { providerKey, listingId } = value as Record<string, unknown>;
  return (
    typeof providerKey === "string" &&
    typeof listingId === "string" &&
    providerKey.length > 0 &&
    listingId.length > 0 &&
    providerKey.length <= MAX_ID_LENGTH &&
    listingId.length <= MAX_ID_LENGTH
  );
}

/** Tolerant parse: bad JSON or wrong shapes give an empty list; duplicates removed; capped. */
export function parseSaved(raw: string | null): SavedRef[] {
  if (!raw) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];
  const out: SavedRef[] = [];
  for (const item of data) {
    if (!isRef(item) || out.some((r) => same(r, item))) continue;
    out.push({ providerKey: item.providerKey, listingId: item.listingId });
    if (out.length >= SAVED_HOMES_MAX) break;
  }
  return out;
}

/** Adds to the front, or removes when already saved. Drops the oldest beyond the cap. */
export function toggleSaved(list: SavedRef[], ref: SavedRef): SavedRef[] {
  if (list.some((r) => same(r, ref))) return list.filter((r) => !same(r, ref));
  return [ref, ...list].slice(0, SAVED_HOMES_MAX);
}

// ---- client store -------------------------------------------------------

const EMPTY: SavedRef[] = [];
const listeners = new Set<() => void>();
let cachedRaw: string | null | undefined;
let cachedList: SavedRef[] = EMPTY;
let memoryList: SavedRef[] | null = null; // used when storage writes fail
let persisted = true;

function emit() {
  for (const listener of listeners) listener();
}

function read(): SavedRef[] {
  if (memoryList) return memoryList;
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(SAVED_HOMES_KEY);
  } catch {
    return cachedList;
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedList = parseSaved(raw);
  }
  return cachedList;
}

function write(list: SavedRef[]) {
  try {
    window.localStorage.setItem(SAVED_HOMES_KEY, JSON.stringify(list));
    memoryList = null;
    persisted = true;
  } catch {
    memoryList = list;
    persisted = false;
  }
  emit();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === SAVED_HOMES_KEY || e.key === null) emit();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function useSavedHomes() {
  const saved = useSyncExternalStore(subscribe, read, () => EMPTY);
  return {
    saved,
    persisted,
    isSaved: (ref: SavedRef) => saved.some((r) => same(r, ref)),
    toggle: (ref: SavedRef) => write(toggleSaved(read(), ref)),
    remove: (ref: SavedRef) => write(read().filter((r) => !same(r, ref))),
  };
}

/** Clears module state between tests. */
export function __resetSavedHomesForTests() {
  cachedRaw = undefined;
  cachedList = EMPTY;
  memoryList = null;
  persisted = true;
}
