import {
  apply,
  create,
  expire,
  localRandom,
  project,
  type Action,
  type Table,
} from "../game/engine";
import { choose, decide, remember } from "./bots";
export interface PracticeOptions {
  name: string;
  icon?: string;
  count: number;
  config: Table["config"];
  unlimited: boolean;
  level: number;
}
export function createPractice(
  { name, icon, count, config, unlimited, level }: PracticeOptions,
  receive: (t: Table) => void,
) {
  const host = {
    id: "local",
    name,
    icon,
    seat: 0,
    ready: true,
    eliminated: false,
  };
  const room = create("local", "", host);
  for (let i = 1; i <= count; i++)
    room.players.push({
      ...host,
      id: "bot" + i,
      icon: undefined,
      name: ["", "Pip", "Ace", "Rook", "Sky", "Ash", "June", "Kit"][i],
      seat: i,
    });
  const table = apply(
    room,
    "local",
    { type: "start", ...config },
    Date.now(),
    localRandom,
  );
  let local = table;
  let botAt = 0;
  let memories: number[][] = [];
  function updateLocal(t: Table) {
    local = t;
    if (t.phase === "memory") {
      if (unlimited) t.deadline = null;
      memories = t.seats.map((s, i) =>
        i && s.grid.length ? remember(s.grid, level) : [],
      );
    }
    if (t.phase === "pick") {
      for (let i = 1; i < t.seats.length; i++)
        if (!t.seats[i].folded)
          local = apply(
            local,
            t.players[i].id,
            {
              type: "pick",
              positions: choose(t.seats[i].grid, memories[i], t.board),
            },
            Date.now(),
            localRandom,
          );
    }
    botAt = Date.now() + 700;
    receive(project(local, "local"));
  }
  updateLocal(table);
  function tick(now: number) {
    if (local.players[0].eliminated) return;
    if (local.deadline && local.deadline <= now)
      updateLocal(expire(local, now, localRandom));
    else if (local.actor > 0 && now >= botAt)
      updateLocal(
        apply(
          local,
          local.players[local.actor].id,
          decide(local, level, memories[local.actor]),
          now,
          localRandom,
        ),
      );
  }
  function ready() {
    if (local.phase === "memory")
      updateLocal(
        expire({ ...local, deadline: Date.now() }, Date.now(), localRandom),
      );
  }
  function send(a: Action) {
    updateLocal(apply(local, "local", a, Date.now(), localRandom));
  }
  return { tick, ready, send };
}
