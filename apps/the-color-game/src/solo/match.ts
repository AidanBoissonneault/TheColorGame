import type { Proof } from "../proof";
import {
  applyCommand,
  createRoomState,
  expireTurn,
  type GameAction,
  type RoomState,
} from "../room";
import {
  type Arena,
  type Tile,
  type Piece,
} from "@byaidan/sdk/board";
import { type ClockId } from "@byaidan/sdk/timer";
import { decide, pick, presets, tilePreset, type Bot } from "./bot";

import type { Decision } from "./bot.worker";

export function soloMatch(
  bot: Bot,
  choice: Arena | null | "custom",
  update: (room: RoomState) => void,
  preset: ClockId = "classic",
  tile: Tile = "square",
) {
  let timer: ReturnType<typeof setTimeout>;
  let history: Piece[] = [];
  let state: RoomState;
  let defense: Proof | undefined;
  function start() {
    defense = undefined;
    history = [];
    const human = {
      id: "human",
      seat: 0,
      name: "You",
      ready: false,
      eliminated: false,
    };
    state = createRoomState("solo", "LOCAL", human);
    if (tile !== "square") state.tile = tile;
    state.players.push({ ...human, id: "bot", seat: 1, name: bot.name });
    state = applyCommand(
      state,
      "human",
      { type: "set_timers", preset },
      Date.now(),
    );
    state = applyCommand(state, "human", { type: "start" }, Date.now());
    state = applyCommand(
      state,
      "bot",
      { type: "submit_arena", arena: tilePreset(pick(presets), tile) },
      Date.now(),
    );
    if (choice === "custom") publish();
    else
      play({
        type: "submit_arena",
        arena:
          choice && presets.includes(choice)
            ? tilePreset(choice, tile)
            : choice,
      });
  }
  function draw(proof: Proof) {
    const draft: Proof = { partners: [], paths: [] };
    function* strokes() {
      for (const partner of proof.partners) {
        draft.partners.push(partner);
        yield 300;
      }
      for (const path of proof.paths) {
        const cells: Proof["paths"][number]["cells"] = [];
        draft.paths.push({ color: path.color, cells });
        for (const cell of path.cells) {
          cells.push(cell);
          yield cells.length === path.cells.length ? 350 : 110;
        }
      }
    }
    const steps = strokes();
    let left =
      proof.partners.length +
      proof.paths.reduce((n, p) => n + p.cells.length, 0);
    function advance() {
      if (expired()) return;
      const step = steps.next();
      if (step.done) return play({ type: "submit_proof", proof }, "bot");
      state = applyCommand(
        state,
        "bot",
        { type: "save_proof", proof: draft },
        Date.now(),
      );
      update(state);
      const available =
        state.deadline === null ? Infinity : state.deadline - Date.now() - 500;
      timer = setTimeout(advance, Math.min(step.value, available / left--));
    }
    advance();
  }
  let worker: Worker | undefined;
  function stop() {
    clearTimeout(timer);
    worker?.terminate();
    worker = undefined;
  }
  function think() {
    if (expired()) return;
    if (state.phase === "proof" && defense) return draw(defense);
    defense = undefined;
    function finish(result: Decision) {
      stop();
      if (expired()) return;
      defense = result.defense;
      if (result.action.type === "submit_proof") draw(result.action.proof);
      else play(result.action, "bot");
    }
    function local() {
      const action = decide(state, bot, history, (proof) => {
        defense = proof;
      });
      finish({ action, defense });
    }
    if (typeof Worker === "undefined") return local();
    const job = new Worker(new URL("./bot.worker.ts", import.meta.url), {
      type: "module",
    });
    worker = job;
    job.onmessage = ({ data }: MessageEvent<Decision>) => {
      if (worker === job) finish(data);
    };
    job.onerror = () => {
      if (worker === job) local();
    };
    job.postMessage({ state, name: bot.name, history });
    if (state.deadline !== null)
      timer = setTimeout(expired, Math.max(0, state.deadline - Date.now()));
  }
  function publish() {
    stop();
    update(state);
    if (state.phase === "order_choice" && state.chooserId === "bot") {
      timer = setTimeout(
        () =>
          play(
            { type: "choose_order", firstPlayerId: pick(["human", "bot"]) },
            "bot",
          ),
        1450,
      );
    } else if (state.currentPlayerId === "bot" && state.phase !== "finished") {
      timer = setTimeout(think, 1050);
    } else if (state.deadline !== null) {
      timer = setTimeout(
        () => {
          if (!expired()) publish();
        },
        Math.max(0, state.deadline - Date.now()),
      );
    }
  }
  function expired() {
    const next = expireTurn(state, Date.now());
    if (next === state) return false;
    state = next;
    publish();
    return true;
  }
  function play(action: GameAction, actor = "human") {
    if (action.type === "play_again") {
      start();
      return;
    }
    if (expired()) return;
    // The human is seat zero. Honor an explicit board pick; skipping leaves only the bot entry.
    state = applyCommand(state, actor, action, Date.now(), () => 0);
    if (actor === "human" && action.type === "place")
      history.push(...state.pieces.slice(-action.pieces.length));
    publish();
  }
  start();
  return { play, stop };
}
