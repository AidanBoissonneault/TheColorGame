import type { RoomState, GameAction } from "@byaidan/sdk/room";
import {
  roomClient,
  type ReplayEvent as Event,
  type SessionResponse as Response,
} from "@byaidan/sdk/client";
import type { LivePreview } from "./live-room";

export { ApiError, type Session } from "@byaidan/sdk/client";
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
