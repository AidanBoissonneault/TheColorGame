import type { Session } from "./api";

const KEY = "color-link.session.v1";
export function readSession(): Session | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (
      value &&
      typeof value === "object" &&
      "code" in value &&
      "playerId" in value &&
      "token" in value &&
      typeof value.code === "string" &&
      typeof value.playerId === "string" &&
      typeof value.token === "string"
    )
      return value as Session;
  } catch {
    /* A corrupt or unavailable local store starts a fresh session. */
  }
  return null;
}
export function storeSession(value: Session | null): void {
  try {
    value
      ? localStorage.setItem(KEY, JSON.stringify(value))
      : localStorage.removeItem(KEY);
  } catch {
    /* The current device can still play without persistence. */
  }
}
