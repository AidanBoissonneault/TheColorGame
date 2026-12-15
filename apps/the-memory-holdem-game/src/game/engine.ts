import type { BaseRoom, Player } from "@byaidan/sdk/contracts";
import { ensure } from "@byaidan/sdk/errors";
import { z } from "zod";
import { account, add, award, count, wager, type ChipAccount } from "./chips";
import { best, title } from "./rank";

export const defaults = { chips: 1000, blind: 20, memory: 15, turn: 30 };
export const action = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("start"),
    chips: z.int().min(100).max(100000),
    blind: z.int().min(2).max(1000).multipleOf(2),
    memory: z.int().min(5).max(120),
    turn: z.int().min(5).max(120),
  }),
  z.object({
    type: z.literal("pick"),
    positions: z.tuple([z.int().min(0).max(15), z.int().min(0).max(15)]),
  }),
  z.object({ type: z.literal("raise"), to: z.int().positive() }),
  z.object({ type: z.enum(["call", "fold", "leave", "play_again"]) }),
]);
export type Action = z.infer<typeof action>;
export type Random = (n: number) => number;
export const localRandom: Random = (n) => Math.floor(Math.random() * n);
function seat(stack: number, chips: ChipAccount) {
  return {
    stack,
    chips,
    total: 0,
    bet: 0,
    acted: -1,
    folded: !stack,
    grid: [] as number[],
    cards: [] as number[],
    won: 0,
    result: "",
    last: "",
  };
}
export type Seat = ReturnType<typeof seat>;
export interface Table extends BaseRoom {
  gameId: "poker";
  departed?: string[];
  matchRevision?: number;
  phase:
    | "lobby"
    | "memory"
    | "pick"
    | "pre-flop"
    | "flop"
    | "turn"
    | "river"
    | "showdown"
    | "finished";
  config: typeof defaults;
  seats: Seat[];
  board: number[];
  visible: number;
  button: number;
  actor: number;
  price: number;
  increment: number;
  hand: number;
}
export function create(id: string, code: string, host: Player): Table {
  return {
    id,
    code,
    hostId: host.id,
    players: [host],
    revision: 0,
    gameId: "poker",
    phase: "lobby",
    deadline: null,
    config: defaults,
    seats: [],
    board: [],
    visible: 0,
    button: -1,
    actor: -1,
    price: 0,
    increment: 0,
    hand: 0,
  };
}
function next(t: Table, from: number, valid: (s: Seat) => boolean) {
  for (let i = 1; i <= t.seats.length; i++) {
    const index = (from + i) % t.seats.length;
    if (valid(t.seats[index])) return index;
  }
  return -1;
}
function draw(pool: number[], count: number, random: Random) {
  return Array.from(
    { length: count },
    () => pool.splice(random(pool.length), 1)[0],
  );
}
function pay(s: Seat, target: number) {
  const chips = Math.min(target - s.bet, s.stack);
  wager(s.chips, chips);
  s.bet += chips;
  s.total += chips;
  s.stack -= chips;
}
const live = (s: Seat) => !s.folded;
const active = (s: Seat) => live(s) && s.stack > 0;
function deal(t: Table, now: number, random: Random) {
  const deck = Array.from({ length: 52 }, (_, i) => i);
  t.board = draw(deck, 5, random);
  t.visible = 0;
  t.hand++;
  t.seats = t.seats.map((old, i) => {
    const chips = old.chips ?? account(i, old.stack);
    const s = seat(old.stack, { ...chips, committed: [], payout: [] });
    if (!s.folded) s.grid = draw([...deck], 16, random);
    return s;
  });
  t.button = next(t, t.button, live);
  const small =
    t.seats.filter(live).length === 2 ? t.button : next(t, t.button, live);
  const big = next(t, small, live);
  t.price = t.increment = t.config.blind;
  pay(t.seats[small], t.price / 2);
  pay(t.seats[big], t.price);
  t.seats[small].last = "SB";
  t.seats[big].last = "BB";
  t.actor = -1;
  t.phase = "memory";
  t.deadline = now + t.config.memory * 1000;
}
export function settle(t: Table, now: number) {
  const contested = t.seats.filter(live).length > 1;
  const scores = t.seats.map((s) =>
    live(s) && contested ? best([...s.cards, ...t.board]) : 0,
  );
  const accounts = t.seats.map((s, i) => {
    // Rooms created before chip tracking only stored scalar balances.
    if (
      !s.chips ||
      count(s.chips.committed) !== s.total ||
      count(s.chips.held) !== s.stack
    )
      s.chips = account(i, s.stack, s.total);
    return s.chips;
  });
  const remaining = accounts.map((a) => [...a.committed]);
  // Each contribution level creates a pot. Odd chips go clockwise after the button.
  let previous = 0;
  for (const level of [...new Set(t.seats.map((s) => s.total))].sort(
    (a, b) => a - b,
  )) {
    const paid = t.seats.flatMap((s, i) => (s.total >= level ? [i] : []));
    const stake = level - previous;
    previous = level;
    const eligible = t.seats.map((s, i) =>
      live(s) && s.total >= level ? scores[i] : -1,
    );
    const high = Math.max(...eligible);
    const winners: number[] = [];
    for (let j = 1; j <= t.seats.length; j++) {
      const i = (t.button + j) % t.seats.length;
      if (eligible[i] === high) winners.push(i);
    }
    award(accounts, remaining, paid, stake, high < 0 ? paid : winners);
  }
  t.seats.forEach((s, i) => {
    s.won = count(s.chips.payout);
    add(s.chips.held, s.chips.payout);
    s.stack += s.won;
    s.result = s.folded ? "" : contested ? title(scores[i]) : "Uncontested";
    t.players[i].eliminated = !s.stack;
  });
  t.actor = -1;
  t.phase =
    t.seats.filter((s) => s.stack).length === 1 ? "finished" : "showdown";
  t.deadline = t.phase === "finished" ? null : now + 7000;
}
function advance(t: Table, from: number, now: number) {
  if (t.seats.filter(live).length === 1) return settle(t, now);
  const canBet = t.seats.filter(active);
  if (canBet.length === 1)
    t.price = Math.max(...t.seats.filter(live).map((s) => s.bet));
  t.actor = next(
    t,
    from,
    (s) => active(s) && (s.bet < t.price || (canBet.length > 1 && s.acted < 0)),
  );
  if (t.actor >= 0) {
    t.deadline = now + t.config.turn * 1000;
    return;
  }
  if (t.visible === 5) {
    t.phase = "pick";
    t.deadline = now + t.config.turn * 1000;
    return;
  }
  t.visible = t.visible === 0 ? 3 : t.visible + 1;
  t.phase = t.visible === 3 ? "flop" : t.visible === 4 ? "turn" : "river";
  t.price = 0;
  t.increment = t.config.blind;
  for (const s of t.seats) {
    s.bet = 0;
    s.acted = -1;
    s.last = "";
  }
  if (canBet.length < 2) t.deadline = now + 1600;
  else advance(t, t.button, now);
}
export function canRaise(t: Table, s: Seat) {
  return (
    t.seats.filter(active).length > 1 &&
    s.bet + s.stack > t.price &&
    (s.acted < 0 || t.price - s.acted >= t.increment)
  );
}
function begin(t: Table, now: number) {
  t.phase = "pre-flop";
  const big = t.seats.findIndex((s) => s.last === "BB");
  advance(t, big, now);
}
function bet(t: Table, a: Action, now: number) {
  const s = t.seats[t.actor];
  s.chips ??= account(t.actor, s.stack, s.total);
  if (a.type === "fold") {
    s.folded = true;
    s.grid = [];
    s.last = "Fold";
  } else if (a.type === "call") {
    s.last = s.bet === t.price ? "Check" : "Call";
    pay(s, t.price);
  } else {
    ensure(
      a.type === "raise" && canRaise(t, s),
      "INVALID_BET",
      "You cannot raise now.",
    );
    const max = s.bet + s.stack;
    const delta = a.to - t.price;
    ensure(
      delta > 0 && a.to <= max && (delta >= t.increment || a.to === max),
      "INVALID_BET",
      "Check your raise amount.",
    );
    t.increment = Math.max(t.increment, delta);
    s.last = t.price ? "Raise" : "Bet";
    t.price = a.to;
    pay(s, a.to);
  }
  s.acted = t.price;
  advance(t, t.actor, now);
}
export function apply(
  room: Table,
  id: string,
  a: Action,
  now: number,
  random: Random,
): Table {
  const t = structuredClone(room);
  t.revision++;
  const i = t.players.findIndex((p) => p.id === id);
  ensure(i >= 0, "NOT_SEATED", "Join the table first.");
  ensure(!t.departed?.includes(id), "LEFT", "You have left this table.");
  if (a.type === "play_again") {
    ensure(
      t.phase === "finished",
      "WRONG_PHASE",
      "Wait until the table finishes.",
    );
    const players = t.players
      .filter((p) => !t.departed?.includes(p.id))
      .map((p, seat) => ({ ...p, seat, ready: false, eliminated: false }));
    const host = players.find((p) => p.id === t.hostId) ?? players[0];
    return {
      ...create(t.id, t.code, host),
      players,
      revision: t.revision,
      config: t.config,
    };
  }
  if (a.type === "leave" && t.phase !== "lobby") {
    ensure(
      t.phase === "finished" || t.players[i].eliminated,
      "WRONG_PHASE",
      "You still have chips.",
    );
    // Keep the hand's seat indices intact for the remaining players and results.
    (t.departed ??= []).push(id);
    if (t.hostId === id)
      t.hostId = t.players.find((p) => !t.departed?.includes(p.id))?.id ?? id;
    return t;
  }
  if (a.type === "leave" && t.phase === "lobby") {
    t.players.splice(i, 1);
    t.players.forEach((p, j) => (p.seat = j));
    // Keep the foreign key valid until a new player joins an empty room.
    t.hostId = t.players[0]?.id ?? t.hostId;
  } else if (a.type === "start") {
    ensure(
      t.phase === "lobby" &&
        id === t.hostId &&
        t.players.length >= 2 &&
        t.players.length <= 8 &&
        a.blind <= a.chips,
      "START",
      "Check seats and blinds.",
    );
    const { chips, blind, memory, turn } = a;
    t.config = { chips, blind, memory, turn };
    t.matchRevision = t.revision;
    t.seats = t.players.map((_, i) => seat(chips, account(i, chips)));
    deal(t, now, random);
  } else if (a.type === "pick") {
    const s = t.seats[i];
    ensure(
      t.phase === "pick" &&
        live(s) &&
        !s.cards.length &&
        a.positions[0] !== a.positions[1],
      "PICK",
      "Pick two different cards.",
    );
    s.cards = a.positions.map((pos) => s.grid[pos]);
    s.grid = [];
    if (t.seats.every((s) => s.folded || s.cards.length)) settle(t, now);
  } else {
    ensure(i === t.actor, "TURN", "Wait for your turn.");
    bet(t, a, now);
  }
  return t;
}
export function expire(room: Table, now: number, random: Random): Table {
  if (!room.deadline || now < room.deadline) return room;
  const t = structuredClone(room);
  t.revision++;
  if (t.phase === "showdown") deal(t, now, random);
  else if (t.phase === "memory") begin(t, now);
  else if (t.phase === "pick") {
    for (const s of t.seats)
      if (live(s) && s.grid.length) {
        s.cards = draw(s.grid, 2, random);
        s.grid = [];
      }
    settle(t, now);
  } else if (t.actor < 0) advance(t, t.button, now);
  else
    bet(t, { type: t.seats[t.actor].bet === t.price ? "call" : "fold" }, now);
  return t;
}
export function project(t: Table, id: string | null): Table {
  const reveal =
    (t.phase === "showdown" || t.phase === "finished") &&
    t.seats.filter(live).length > 1;
  return {
    ...t,
    board: t.board.slice(0, t.visible),
    seats: t.seats.map((s, i) => {
      const own = t.players[i].id === id;
      return {
        ...s,
        grid: own && t.phase === "memory" ? s.grid : [],
        cards: own || (reveal && live(s)) ? s.cards : s.cards.map(() => -1),
      };
    }),
  };
}
