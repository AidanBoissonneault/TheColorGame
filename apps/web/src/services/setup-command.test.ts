// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createRoomState,
  MAX_PLAYERS,
  type RoomState,
} from "@color-link/shared";
import { ApiError, loadRoom, sendCommand } from "./api";
import { dispatchCommand } from "./setup-command";

vi.mock("./api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./api")>()),
  loadRoom: vi.fn(),
  sendCommand: vi.fn(),
}));
const session = { code: "ABCDEF", token: "test", playerId: "p1" };
function state(revision = 1): RoomState {
  const room = createRoomState("room", "ABCDEF", {
    id: "p1",
    name: "One",
    seat: 0,
    ready: false,
    eliminated: false,
  });
  room.revision = revision;
  return room;
}
const conflict = () => new ApiError("The room changed.", "STALE_REVISION", 409);
beforeEach(() => {
  vi.mocked(loadRoom).mockReset();
  vi.mocked(sendCommand).mockReset();
});

describe("independent setup command reconciliation", () => {
  it("refreshes and retries absolute readiness after another player changes the lobby", async () => {
    const fresh = state(2);
    const accepted = state(3);
    accepted.players[0]!.ready = true;
    vi.mocked(sendCommand)
      .mockRejectedValueOnce(conflict())
      .mockResolvedValueOnce({ room: accepted });
    vi.mocked(loadRoom).mockResolvedValue({ room: fresh });
    const receive = vi.fn();
    await dispatchCommand(
      session,
      state(),
      { type: "ready", ready: true },
      receive,
    );
    expect(sendCommand).toHaveBeenNthCalledWith(1, session, 1, {
      type: "ready",
      ready: true,
    });
    expect(sendCommand).toHaveBeenNthCalledWith(2, session, 2, {
      type: "ready",
      ready: true,
    });
    expect(receive).toHaveBeenLastCalledWith(accepted);
  });
  it("permits enough bounded retries for an eight-player readiness wave", async () => {
    vi.mocked(sendCommand).mockRejectedValue(conflict());
    for (let revision = 2; revision <= MAX_PLAYERS + 1; revision++)
      vi.mocked(loadRoom).mockResolvedValueOnce({ room: state(revision) });
    await expect(
      dispatchCommand(
        session,
        state(),
        { type: "ready", ready: true },
        vi.fn(),
      ),
    ).rejects.toThrow("room changed");
    expect(loadRoom).toHaveBeenCalledTimes(MAX_PLAYERS);
    expect(sendCommand).toHaveBeenCalledTimes(MAX_PLAYERS + 1);
  });
  it("retries an arena skip if another player submitted first", async () => {
    const initial = state();
    initial.phase = "arena_submission";
    const fresh = structuredClone(initial);
    fresh.revision = 2;
    fresh.submissions.p2 = null;
    vi.mocked(sendCommand)
      .mockRejectedValueOnce(conflict())
      .mockResolvedValueOnce({
        room: { ...fresh, revision: 3, submissions: { p1: null, p2: null } },
      });
    vi.mocked(loadRoom).mockResolvedValue({ room: fresh });
    await dispatchCommand(
      session,
      initial,
      { type: "submit_arena", arena: null },
      vi.fn(),
    );
    expect(sendCommand).toHaveBeenLastCalledWith(session, 2, {
      type: "submit_arena",
      arena: null,
    });
  });
  it("does not repeat an already-recorded desired setup decision", async () => {
    const fresh = state(2);
    fresh.players[0]!.ready = true;
    vi.mocked(sendCommand).mockRejectedValueOnce(conflict());
    vi.mocked(loadRoom).mockResolvedValue({ room: fresh });
    await dispatchCommand(
      session,
      state(),
      { type: "ready", ready: true },
      vi.fn(),
    );
    expect(sendCommand).toHaveBeenCalledTimes(1);
  });
  it("never rebases placements or challenges onto a changed board", async () => {
    for (const action of [
      { type: "place", pieces: [{ x: 0, y: 0, color: "A" }] },
      { type: "challenge" },
    ] as const) {
      vi.mocked(sendCommand).mockRejectedValue(conflict());
      await expect(
        dispatchCommand(
          session,
          state(),
          action.type === "place"
            ? { type: "place", pieces: [...action.pieces] }
            : action,
          vi.fn(),
        ),
      ).rejects.toThrow("room changed");
    }
    expect(sendCommand).toHaveBeenCalledTimes(2);
    expect(loadRoom).not.toHaveBeenCalled();
  });
  it("stops an arena retry if the setup phase has closed", async () => {
    const fresh = state(2);
    fresh.phase = "playing";
    vi.mocked(sendCommand).mockRejectedValueOnce(conflict());
    vi.mocked(loadRoom).mockResolvedValue({ room: fresh });
    await expect(
      dispatchCommand(
        session,
        state(),
        { type: "submit_arena", arena: null },
        vi.fn(),
      ),
    ).rejects.toThrow("room changed");
    expect(sendCommand).toHaveBeenCalledTimes(1);
  });
});
