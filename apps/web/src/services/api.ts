import {
  playerNameSchema,
  roomCodeSchema,
  type RoomState,
  type GameAction,
} from "@color-link/shared";
import { createCommandId } from "./command-id";

export interface Session {
  code: string;
  playerId: string;
  token: string;
  viewer?: boolean;
}
export interface SessionResponse {
  room: RoomState;
  playerId: string;
  token: string;
  viewer?: boolean;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly status: number,
  ) {
    super(message);
  }
}

async function request<T>(
  path: string,
  method: string,
  body?: unknown,
  token?: string,
): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method,
    headers: {
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const result = (await response.json()) as T & {
    error?: string;
    code?: string;
  };
  if (!response.ok)
    throw new ApiError(
      result.error ?? "The server could not complete that action.",
      result.code ?? "REQUEST_FAILED",
      response.status,
    );
  return result;
}

function validateText(
  schema: typeof playerNameSchema | typeof roomCodeSchema,
  value: string,
): string {
  const parsed = schema.safeParse(value);
  if (!parsed.success)
    throw new Error(parsed.error.issues[0]?.message ?? "Check your input.");
  return parsed.data;
}
export const createRoom = (name: string) =>
  request<SessionResponse>("/rooms", "POST", {
    name: validateText(playerNameSchema, name),
  });
export const joinRoom = (code: string, name: string) =>
  request<SessionResponse>(
    `/rooms/${encodeURIComponent(validateText(roomCodeSchema, code))}/join`,
    "POST",
    { name: validateText(playerNameSchema, name) },
  );
export const watchRoom = (code: string) =>
  request<SessionResponse>(
    `/rooms/${encodeURIComponent(validateText(roomCodeSchema, code))}/watch`,
    "POST",
    {},
  );
export const loadRoom = (session: Session) =>
  request<{ room: RoomState }>(
    `/rooms/${session.code}`,
    "GET",
    undefined,
    session.token,
  );
export const createTicket = (session: Session) =>
  request<{ ticket: string }>(
    `/rooms/${session.code}/ticket`,
    "POST",
    {},
    session.token,
  );
export async function sendCommand(
  session: Session,
  revision: number,
  action: GameAction,
  commandId: string = createCommandId(),
): Promise<{ room: RoomState }> {
  const path = `/rooms/${session.code}/commands`;
  const payload = { commandId, expectedRevision: revision, action };
  try {
    return await request<{ room: RoomState }>(
      path,
      "POST",
      payload,
      session.token,
    );
  } catch (cause) {
    // A lost response may follow a successful commit. Reuse the same receipt ID.
    if (cause instanceof TypeError)
      return request<{ room: RoomState }>(path, "POST", payload, session.token);
    throw cause;
  }
}

export interface ReplayEvent {
  revision: number;
  actorId: string | null;
  type: string;
  action: GameAction | { type: "join" | "created" | "deadline" };
  room: RoomState;
  createdAt: number;
}
export const loadEvents = (session: Session, after = -1) =>
  request<{ events: ReplayEvent[]; nextAfter: number | null }>(
    `/rooms/${session.code}/events?after=${after}&limit=25`,
    "GET",
    undefined,
    session.token,
  );
