import type { RoomState, GameAction } from "@color-link/shared";
import {
  roomClient,
  type ReplayEvent as Event,
  type SessionResponse as Response,
} from "@byaidan/platform/client";
import type { LivePreview } from "./live-room";

export { ApiError, type Session } from "@byaidan/platform/client";
export type SessionResponse = Response<RoomState>;
export type ReplayEvent = Event<RoomState, GameAction>;
export const {
  createRoom,
  joinRoom,
  watchRoom,
  loadRoom,
  createTicket,
  sendCommand,
  loadEvents,
  connectRoom,
  publishPreview,
} = roomClient<RoomState, GameAction, LivePreview>("color");
