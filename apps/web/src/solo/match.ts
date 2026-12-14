import { applyCommand, createRoomState, expireTurn, type GameAction, type RoomState } from "@byaidan/sdk/room";
import { type Arena, type Piece } from "@byaidan/sdk/board";
import { type ClockId } from "@byaidan/sdk/timer";
import { decide, pick, presets, type Bot } from "./bot";

export function soloMatch(
  bot: Bot,
  choice: Arena | null | "custom",
  update: (room: RoomState) => void,
  preset: ClockId = "classic",
) {
  let timer: ReturnType<typeof setTimeout>;
  let history: Piece[] = [];
  let state: RoomState;
  function start() {
    history = [];
    const human = {
      id: "human",
      seat: 0,
      name: "You",
      ready: false,
      eliminated: false,
    };
    state = createRoomState("solo", "LOCAL", human);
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
      { type: "submit_arena", arena: pick(presets) },
      Date.now(),
    );
    if (choice === "custom") publish();
    else play({ type: "submit_arena", arena: choice });
  }
  function publish() {
    clearTimeout(timer);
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
      timer = setTimeout(() => {
        if (!expired()) play(decide(state, bot, history), "bot");
      }, 1050);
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
  return { play, stop: () => clearTimeout(timer) };
}
