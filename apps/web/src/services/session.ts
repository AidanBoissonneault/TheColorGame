import { roomStorage } from "@byaidan/platform/client";
const storage = roomStorage("color");
export const readSession = (code?: string) => storage.readSession(
  code ?? new URLSearchParams(location.search).get("room")?.toUpperCase(),
);
export const storeSession = storage.storeSession;
