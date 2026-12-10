import { describe, expect, it } from "vitest";
import {
  PROOF_DURATION_MS,
  TURN_DURATION_MS,
  applyCommand,
  createSquareArena,
  expireTurn,
} from "../src";
import type { Proof } from "../src";
import {
  NOW,
  action,
  challenged,
  lobby,
  playing,
  submissions,
} from "./fixtures";

const proof: Proof = {
  partners: [{ x: 5, y: 0, color: "A" }],
  paths: [
    { color: "A", cells: Array.from({ length: 6 }, (_, x) => ({ x, y: 0 })) },
  ],
};

describe("lobby and setup", () => {
  it("restricts timer settings to the host and clears readiness when they change", () => {
    const state = lobby();
    state.players.forEach(player => { player.ready = true; });
    const timers = { type: "set_timers" as const, turnSeconds: 30, proofSeconds: 45 };
    expect(() => action(state, "p2", timers)).toThrow(/host/);
    expect(() => action(state, "p1", { ...timers, turnSeconds: 9 })).toThrow();
    expect(() => action(state, "p1", { ...timers, proofSeconds: 3601 })).toThrow();
    const configured = action(state, "p1", timers);
    expect(configured.timers).toEqual({ turnSeconds: 30, proofSeconds: 45 });
    expect(configured.players.every(player => !player.ready)).toBe(true);
    const unchanged = action(configured, "p1", { type: "ready", ready: true });
    expect(action(unchanged, "p1", timers).players[0]!.ready).toBe(true);
    expect(() => action(action(configured, "p1", { type: "start" }), "p1", timers)).toThrow(/lobby/);
  });
  it("uses configured limits for the opening turn, subsequent turns, proof and recovery", () => {
    let state = action(lobby(3), "p1", { type: "set_timers", turnSeconds: 30, proofSeconds: 45 });
    state = action(state, "p1", { type: "start" });
    for (const player of state.players) state = action(state, player.id, { type: "submit_arena", arena: null });
    state = action(state, state.chooserId!, { type: "choose_order", firstPlayerId: "p1" });
    expect(state.deadline).toBe(NOW + 30_000);
    state = action(state, "p1", { type: "place", pieces: [{ x: 0, y: 0, color: "A" }] });
    expect(state.deadline).toBe(NOW + 30_000);
    state = action(state, "p2", { type: "challenge" });
    expect(state.deadline).toBe(NOW + 45_000);
    const expired = expireTurn(state, state.deadline!);
    expect(expired.players.find(player => player.id === "p1")?.eliminated).toBe(true);
    expect(expired.phase).toBe("recovery");
    expect(expired.deadline).toBe(NOW + 45_000 + 30_000);
    const timedOut = expireTurn(expired, expired.deadline!);
    expect(timedOut.players.find(player => player.id === expired.currentPlayerId)?.eliminated).toBe(true);
    expect(action(timedOut, "p2", { type: "play_again" }).timers).toEqual({ turnSeconds: 30, proofSeconds: 45 });
  });
  it("lets only the host set a valid range, resets readiness, and enforces it on submissions and fallback", () => {
    const state = lobby();
    state.players.forEach(player => { player.ready = true; });
    expect(() => action(state, "p2", { type: "set_board_size_range", min: 20, max: 64 })).toThrow(/host/);
    expect(() => action(state, "p1", { type: "set_board_size_range", min: 30, max: 20 })).toThrow(/Minimum/);
    expect(() => action(state, "p1", { type: "set_board_size_range", min: 4, max: 65 })).toThrow();
    const configured = action(state, "p1", { type: "set_board_size_range", min: 20, max: 64 });
    expect(configured.players.every(player => !player.ready)).toBe(true);
    const started = action(configured, "p1", { type: "start" });
    expect(() => action(started, "p1", { type: "submit_arena", arena: createSquareArena(19) })).toThrow(/between 20 and 64/);
    const skipped = action(started, "p1", { type: "submit_arena", arena: null });
    const selected = applyCommand(skipped, "p2", { type: "submit_arena", arena: null }, NOW, () => 0);
    expect(selected.arena?.width).toBe(20);
    expect(() => action(started, "p1", { type: "set_board_size_range", min: 4, max: 8 })).toThrow(/lobby/);
  });
  it("requires host and two or more players; readiness is optional", () => {
    expect(action(lobby(), "p1", { type: "start" }).phase).toBe(
      "arena_submission",
    );
    const state = lobby();
    state.players.forEach((player) => {
      player.ready = true;
    });
    expect(() => action(state, "p2", { type: "start" })).toThrow(/host/);
    state.players.pop();
    expect(() => action(state, "p1", { type: "start" })).toThrow(/2–8/);
  });
  it("does not mutate input and increments revision once", () => {
    const state = lobby();
    const next = action(state, "p1", { type: "ready", ready: true });
    expect(state.players[0]!.ready).toBe(false);
    expect(next.players[0]!.ready).toBe(true);
    expect(next.revision).toBe(state.revision + 1);
  });
  it("rejects unknown or eliminated actors", () => {
    expect(() =>
      action(lobby(), "stranger", { type: "ready", ready: true }),
    ).toThrow(/Join/);
    const state = lobby();
    state.players[1]!.eliminated = true;
    expect(() => action(state, "p2", { type: "ready", ready: true })).toThrow(
      /eliminated/,
    );
  });
  it("allows lobby withdrawal, migrates the host, and never awards a lobby winner", () => {
    let state = action(lobby(3), "p1", { type: "forfeit" });
    expect(state.phase).toBe("lobby");
    expect(state.hostId).toBe("p2");
    expect(state.winnerId).toBeNull();
    state = action(state, "p2", { type: "forfeit" });
    expect(state.hostId).toBe("p3");
    state = action(state, "p3", { type: "forfeit" });
    expect(state.phase).toBe("lobby");
    expect(state.hostId).toBe("p3");
    expect(state.players.every((player) => player.eliminated)).toBe(true);
    expect(state.winnerId).toBeNull();
  });
  it("removes setup leavers from selection while keeping their submissions for history", () => {
    let state = submissions(3);
    state = action(state, "p1", {
      type: "submit_arena",
      arena: createSquareArena(9, "Departed arena"),
    });
    state = action(state, "p1", { type: "forfeit" });
    state = action(state, "p2", { type: "submit_arena", arena: null });
    state = action(state, "p3", {
      type: "submit_arena",
      arena: createSquareArena(10, "Active arena"),
    });
    expect(state.phase).toBe("order_choice");
    expect(state.arena?.name).toBe("Active arena");
    expect(state.arenaOwnerId).toBe("p3");
    expect(state.chooserId).toBe("p2");
    expect(state.submissions.p1?.name).toBe("Departed arena");
    expect(state.players.find((player) => player.id === "p1")?.eliminated).toBe(
      true,
    );
  });
  it("finishes setup when forfeits leave one active player even without an arena", () => {
    const state = action(submissions(2), "p1", { type: "forfeit" });
    expect(state.phase).toBe("finished");
    expect(state.winnerId).toBe("p2");
    expect(state.arena).toBeNull();
    expect(state.chooserId).toBeNull();
  });
  it("replaces a departing chooser fairly without rerolling the selected arena", () => {
    let state = submissions(3);
    state = action(state, "p1", {
      type: "submit_arena",
      arena: createSquareArena(10, "Selected"),
    });
    state = action(state, "p2", { type: "submit_arena", arena: null });
    state = action(state, "p3", { type: "submit_arena", arena: null }, () => 0);
    expect(state.chooserId).toBe("p2");
    const selected = structuredClone(state.arena);
    state = action(state, "p2", { type: "forfeit" });
    expect(state.phase).toBe("order_choice");
    expect(state.arena).toEqual(selected);
    expect(state.arenaOwnerId).toBe("p1");
    expect(state.chooserId).toBe("p3");
  });
  it("replaces a chooser without selecting the arena owner in multiplayer submissions", () => {
    let state = submissions(3);
    state = action(state, "p1", {
      type: "submit_arena",
      arena: createSquareArena(9, "First"),
    });
    state = action(state, "p2", {
      type: "submit_arena",
      arena: createSquareArena(10, "Owner"),
    });
    state = action(
      state,
      "p3",
      { type: "submit_arena", arena: createSquareArena(11, "Third") },
      (max) => (max === 3 ? 1 : 0),
    );
    expect(state.arenaOwnerId).toBe("p2");
    expect(state.chooserId).toBe("p1");
    state = action(state, "p1", { type: "forfeit" }, () => 0);
    expect(state.arena?.name).toBe("Owner");
    expect(state.chooserId).toBe("p3");
  });
  it("selects one of two arenas and gives the other owner choice", () => {
    let state = submissions();
    state = action(state, "p1", {
      type: "submit_arena",
      arena: createSquareArena(10, "First"),
    });
    state = action(
      state,
      "p2",
      { type: "submit_arena", arena: createSquareArena(11, "Second") },
      () => 1,
    );
    expect(state.arena?.name).toBe("Second");
    expect(state.chooserId).toBe("p1");
  });
  it("uses the one submitted arena and gives the skipper order choice", () => {
    let state = submissions();
    state = action(state, "p1", {
      type: "submit_arena",
      arena: createSquareArena(10),
    });
    state = action(state, "p2", { type: "submit_arena", arena: null });
    expect(state.arena?.width).toBe(10);
    expect(state.chooserId).toBe("p2");
  });
  it("selects a random skipper when one submits and multiple skip", () => {
    let state = submissions(3);
    state = action(state, "p1", {
      type: "submit_arena",
      arena: createSquareArena(10),
    });
    state = action(state, "p2", { type: "submit_arena", arena: null });
    state = action(state, "p3", { type: "submit_arena", arena: null }, () => 1);
    expect(state.chooserId).toBe("p3");
  });
  it("excludes the selected arena owner when multiple multiplayer arenas are submitted", () => {
    let state = submissions(3);
    state = action(state, "p1", {
      type: "submit_arena",
      arena: createSquareArena(10, "First"),
    });
    state = action(state, "p2", {
      type: "submit_arena",
      arena: createSquareArena(11, "Second"),
    });
    let calls = 0;
    state = action(state, "p3", { type: "submit_arena", arena: null }, () =>
      calls++ === 0 ? 1 : 0,
    );
    expect(state.arena?.name).toBe("Second");
    expect(state.chooserId).toBe("p1");
  });
  it.each([0, 12])(
    "generates all-skip square within 9–16 inclusive (rng %i)",
    (sizeRoll) => {
      let state = submissions();
      state = action(state, "p1", { type: "submit_arena", arena: null });
      let roll = 0;
      state = action(state, "p2", { type: "submit_arena", arena: null }, () =>
        roll++ === 0 ? sizeRoll : 1,
      );
      expect(state.arena?.width).toBe(4 + sizeRoll);
      expect(state.arena?.height).toBe(state.arena?.width);
      expect(state.chooserId).toBe("p2");
    },
  );
  it("preserves selected starting nodes and does not accept submission rerolls", () => {
    const arena = createSquareArena(9);
    arena.pieces = [{ x: 8, y: 8, color: "P" }];
    const state = playing(2, arena);
    expect(state.pieces).toEqual(arena.pieces);
    expect(() => action(state, "p1", { type: "submit_arena", arena })).toThrow(
      /closed/,
    );
    expect(() =>
      action(state, "p2", { type: "choose_order", firstPlayerId: "p2" }),
    ).toThrow(/cannot/);
  });
  it("allows only chooser and keeps remaining lobby seats ordered", () => {
    let state = submissions(3);
    for (const player of state.players)
      state = action(state, player.id, {
        type: "submit_arena",
        arena: player.id === "p1" ? createSquareArena(9) : null,
      });
    expect(() =>
      action(state, "p1", { type: "choose_order", firstPlayerId: "p3" }),
    ).toThrow(/selected player/);
    state = action(state, state.chooserId!, {
      type: "choose_order",
      firstPlayerId: "p3",
    });
    expect(state.order).toEqual(["p3", "p1", "p2"]);
    expect(state.currentPlayerId).toBe("p3");
    expect(state.deadline).toBe(NOW + TURN_DURATION_MS);
  });
});

describe("turns and challenge outcomes", () => {
  it("enforces active turn, one opening piece and subsequent pairs", () => {
    let state = playing();
    expect(() =>
      action(state, "p2", {
        type: "place",
        pieces: [{ x: 0, y: 0, color: "A" }],
      }),
    ).toThrow(/Wait/);
    state = action(state, "p1", {
      type: "place",
      pieces: [{ x: 0, y: 0, color: "A" }],
    });
    expect(state.currentPlayerId).toBe("p2");
    expect(state.previousPlayerId).toBe("p1");
    expect(() =>
      action(state, "p2", {
        type: "place",
        pieces: [{ x: 1, y: 0, color: "B" }],
      }),
    ).toThrow(/exactly 2/);
    state = action(state, "p2", {
      type: "place",
      pieces: [
        { x: 1, y: 0, color: "B" },
        { x: 2, y: 0, color: "C" },
      ],
    });
    expect(state.pieces).toHaveLength(3);
    expect(state.turnNumber).toBe(2);
  });
  it("does not allow a challenge before any placement", () => {
    expect(() => action(playing(), "p1", { type: "challenge" })).toThrow(
      /preceding/,
    );
  });
  it("transfers control to defender and gives five minutes", () => {
    const state = challenged();
    expect(state.phase).toBe("proof");
    expect(state.currentPlayerId).toBe("p1");
    expect(state.challenge).toEqual({ challengerId: "p2", defenderId: "p1" });
    expect(state.deadline).toBe(NOW + PROOF_DURATION_MS);
  });
  it("stores incomplete proof edits without extending the clock", () => {
    const state = challenged();
    const next = applyCommand(
      state,
      "p1",
      { type: "save_proof", proof: { partners: [], paths: [] } },
      NOW + 1000,
    );
    expect(next.proof).toEqual({ partners: [], paths: [] });
    expect(next.deadline).toBe(state.deadline);
    expect(next.phase).toBe("proof");
  });
  it("rejects invalid proof without prematurely ending the challenge", () => {
    const state = challenged();
    expect(() =>
      action(state, "p1", {
        type: "submit_proof",
        proof: { partners: [], paths: [] },
      }),
    ).toThrow(/every color/);
    expect(state.phase).toBe("proof");
    expect(state.players.every((player) => !player.eliminated)).toBe(true);
  });
  it("successful two-player proof eliminates challenger and awards defender victory", () => {
    const state = action(challenged(), "p1", { type: "submit_proof", proof });
    expect(state.phase).toBe("finished");
    expect(state.winnerId).toBe("p1");
    expect(state.submittedProof?.proof).toEqual(proof);
    expect(state.players.find((player) => player.id === "p2")?.eliminated).toBe(
      true,
    );
    expect(state.pieces).toHaveLength(1);
    expect(state.deadline).toBeNull();
  });
  it("failed proof deadline eliminates defender and awards challenger victory", () => {
    const before = challenged();
    const state = expireTurn(before, before.deadline!);
    expect(state.winnerId).toBe("p2");
    expect(state.revision).toBe(before.revision + 1);
    expect(expireTurn(state, NOW + 999999)).toBe(state);
  });
  it("does not accept actions at the exact elapsed deadline", () => {
    const state = challenged();
    expect(() =>
      applyCommand(
        state,
        "p1",
        { type: "submit_proof", proof },
        state.deadline!,
      ),
    ).toThrow(/elapsed/);
    expect(expireTurn(state, state.deadline! - 1)).toBe(state);
  });
  it("placement expiry and a forfeit also produce server-decided victory", () => {
    const state = playing();
    expect(expireTurn(state, state.deadline!).winnerId).toBe("p2");
    expect(action(state, "p2", { type: "forfeit" }).winnerId).toBe("p1");
  });
  it("advances after a current player forfeits in a multiplayer turn", () => {
    const before = playing(3);
    const state = action(before, "p1", { type: "forfeit" });
    expect(state.players.find((player) => player.id === "p1")?.eliminated).toBe(
      true,
    );
    expect(state.currentPlayerId).toBe("p2");
    expect(state.phase).toBe("recovery");
    expect(state.deadline).toBe(NOW + TURN_DURATION_MS);
  });
  it("rejects game actions once finished", () => {
    const state = action(playing(), "p1", { type: "forfeit" });
    expect(() => action(state, "p2", { type: "forfeit" })).toThrow(/finished/);
  });
});

describe("multiplayer elimination and recovery", () => {
  it("successful proof keeps defender and uninvolved players, advances after challenger", () => {
    const state = action(challenged(3), "p1", { type: "submit_proof", proof });
    expect(state.phase).toBe("recovery");
    expect(state.currentPlayerId).toBe("p3");
    expect(
      state.players
        .filter((player) => !player.eliminated)
        .map((player) => player.id),
    ).toEqual(["p1", "p3"]);
    expect(state.pieces).toEqual([{ x: 0, y: 0, color: "A" }]);
    expect(state.proof).toBeNull();
    expect(state.winnerId).toBeNull();
  });
  it("failed proof advances after the challenger and skips the eliminated defender", () => {
    const before = challenged(3);
    const state = expireTurn(before, before.deadline!);
    expect(state.currentPlayerId).toBe("p3");
    expect(state.phase).toBe("recovery");
    expect(state.players[0]!.eliminated).toBe(true);
  });
  it("allows zero to four removals followed by normal two-node placement", () => {
    let state = action(challenged(3), "p1", { type: "submit_proof", proof });
    const deadline = state.deadline;
    state = action(state, "p3", { type: "recover", cells: [{ x: 0, y: 0 }] });
    expect(state.pieces).toEqual([]);
    expect(state.phase).toBe("playing");
    expect(state.deadline).toBe(deadline);
    state = action(state, "p3", {
      type: "place",
      pieces: [
        { x: 0, y: 0, color: "A" },
        { x: 1, y: 0, color: "B" },
      ],
    });
    expect(state.currentPlayerId).toBe("p1");
    expect(state.pieces).toHaveLength(2);
  });
  it("rejects wrong-player, absent, duplicate and over-budget removals", () => {
    const state = action(challenged(3), "p1", { type: "submit_proof", proof });
    expect(() => action(state, "p1", { type: "recover", cells: [] })).toThrow(
      /Wait/,
    );
    expect(() =>
      action(state, "p3", { type: "recover", cells: [{ x: 2, y: 0 }] }),
    ).toThrow(/contain a node/);
    expect(() =>
      action(state, "p3", {
        type: "recover",
        cells: [
          { x: 0, y: 0 },
          { x: 0, y: 0 },
        ],
      }),
    ).toThrow(/once/);
    expect(() =>
      action(state, "p3", {
        type: "recover",
        cells: Array.from({ length: 5 }, (_, x) => ({ x, y: 0 })),
      }),
    ).toThrow();
  });
  it("allows declining removal and cannot reuse recovery after returning to play", () => {
    let state = action(challenged(3), "p1", { type: "submit_proof", proof });
    state = action(state, "p3", { type: "recover", cells: [] });
    expect(state.phase).toBe("playing");
    expect(state.pieces).toHaveLength(1);
    expect(() => action(state, "p3", { type: "recover", cells: [] })).toThrow(
      /immediately after/,
    );
  });
  it("expires a recovery once and skips all previously eliminated seats", () => {
    const before = action(challenged(4), "p1", { type: "submit_proof", proof });
    expect(before.currentPlayerId).toBe("p3");
    const state = expireTurn(before, before.deadline!);
    expect(state.phase).toBe("recovery");
    expect(state.currentPlayerId).toBe("p4");
    expect(
      state.players
        .filter((player) => !player.eliminated)
        .map((player) => player.id),
    ).toEqual(["p1", "p4"]);
    expect(expireTurn(state, before.deadline!)).toBe(state);
  });
  it("permits removing starting nodes and makes their color inventory available again", () => {
    const arena = createSquareArena(9);
    arena.pieces = [
      { x: 0, y: 0, color: "P" },
      { x: 1, y: 0, color: "P" },
    ];
    let state = playing(3, arena);
    state = action(state, "p1", { type: "forfeit" });
    state = action(state, "p2", { type: "recover", cells: [{ x: 0, y: 0 }] });
    state = action(state, "p2", {
      type: "place",
      pieces: [
        { x: 2, y: 0, color: "P" },
        { x: 3, y: 0, color: "A" },
      ],
    });
    expect(state.pieces.filter((piece) => piece.color === "P")).toHaveLength(2);
  });
  it("keeps the current turn and deadline on an out-of-turn forfeit", () => {
    const before = playing(3);
    const state = applyCommand(before, "p3", { type: "forfeit" }, NOW + 1000);
    expect(state.phase).toBe("playing");
    expect(state.currentPlayerId).toBe("p1");
    expect(state.deadline).toBe(before.deadline);
  });
  it("permits only the defender to forfeit during a challenge", () => {
    const before = challenged(3);
    expect(() => action(before, "p3", { type: "forfeit" })).toThrow(
      "Only the defending player",
    );
    expect(() => action(before, "p2", { type: "forfeit" })).toThrow(
      "Only the defending player",
    );
    const state = action(before, "p1", { type: "forfeit" });
    expect(state.currentPlayerId).toBe("p3");
    expect(state.phase).toBe("recovery");
    expect(state.challenge).toBeNull();
    expect(state.players[0]!.eliminated).toBe(true);
  });
  it("allows a waiting player to challenge the previous move", () => {
    let state = playing(3);
    state = action(state, "p1", {
      type: "place",
      pieces: [{ x: 0, y: 0, color: "A" }],
    });
    state = action(state, "p3", { type: "challenge" });
    expect(state.challenge).toEqual({ challengerId: "p3", defenderId: "p1" });
    expect(() => action(state, "p2", { type: "challenge" })).toThrow();
  });
  it("returns remaining players to a fresh lobby and permits eliminated players to restart", () => {
    const finished = action(playing(3), "p1", { type: "forfeit" });
    const result = action(finished, "p2", { type: "forfeit" });
    const left = action(result, "p3", { type: "leave_room" });
    const again = action(left, "p1", { type: "play_again" });
    expect(again.phase).toBe("lobby");
    expect(again.players.map((player) => player.id)).toEqual(["p1", "p2"]);
    expect(
      again.players.every((player) => !player.eliminated && !player.ready),
    ).toBe(true);
    expect(again.arena).toBeNull();
    expect(again.pieces).toEqual([]);
    expect(again.revision).toBe(left.revision + 1);
  });
  it("continues to exactly one survivor and never grants recovery after final elimination", () => {
    let state = playing(3);
    state = action(state, "p1", { type: "forfeit" });
    expect(state.phase).toBe("recovery");
    state = action(state, "p2", { type: "forfeit" });
    expect(state.phase).toBe("finished");
    expect(state.winnerId).toBe("p3");
    expect(state.currentPlayerId).toBeNull();
    expect(state.deadline).toBeNull();
  });
});
