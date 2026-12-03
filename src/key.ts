import { useSyncExternalStore } from "react";

const STORAGE = "playground/openrouter-key";
const listeners = new Set<() => void>();

export function setOpenRouterKey(v: string) {
  if (v.trim()) localStorage.setItem(STORAGE, v.trim());
  else localStorage.removeItem(STORAGE);
  listeners.forEach((l) => l());
}

/** The visitor's own OpenRouter key: kept in localStorage, sent only to openrouter.ai. */
export function useOpenRouterKey() {
  const key = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => localStorage.getItem(STORAGE) ?? "",
  );
  return { key, setKey: setOpenRouterKey };
}
