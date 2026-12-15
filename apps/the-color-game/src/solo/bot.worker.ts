import type { Proof } from "../proof";
import { bots, decide, type Bot } from "./bot";
import type { Piece } from "@byaidan/sdk/board";
import type { GameAction, RoomState } from "../room";

export interface Decision {
  action: GameAction;
  defense?: Proof;
}

self.onmessage = ({
  data,
}: MessageEvent<{ state: RoomState; name: Bot["name"]; history: Piece[] }>) => {
  let defense: Proof | undefined;
  const bot = bots.find((candidate) => candidate.name === data.name)!;
  const action = decide(data.state, bot, data.history, (proof) => {
    defense = proof;
  });
  self.postMessage({ action, defense } satisfies Decision);
};
