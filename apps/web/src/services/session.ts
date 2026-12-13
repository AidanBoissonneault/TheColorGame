import { roomStorage } from "@byaidan/platform/client";
const storage = roomStorage("color");
export const readSession = () => storage.readSession(
  new URLSearchParams(location.search).get("room")?.toUpperCase(),
);
export const storeSession = storage.storeSession;
