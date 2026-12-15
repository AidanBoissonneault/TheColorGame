import { resultStatement } from "../repositories/stats";
import { z } from "zod";
import { randomInt } from "../lib/crypto";
import {
  action,
  apply,
  create,
  expire,
  project,
  type Table,
} from "../../../the-memory-holdem-game/src/game/engine";

export const poker = {
  version: 1,
  maxPlayers: 8,
  create,
  apply,
  project,
  projections(db: D1Database, t: Table, previous?: Table) {
    if (t.phase !== "finished" || previous?.phase === "finished") return [];
    return [
      resultStatement(
        db,
        "poker",
        t.players.find((p) => !p.eliminated)!.id,
        t.players.map((p) => p.id),
      ),
    ];
  },
  expire: (room: Table, now: number) => expire(room, now, randomInt),
  command: z.object({
    commandId: z.string().min(1).max(100),
    expectedRevision: z.int().nonnegative(),
    action,
  }),
  replayAction: () => ({ type: "poker" }),
};
