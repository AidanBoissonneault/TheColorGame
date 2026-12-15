import { expect, test } from "vitest";
import {
  apply,
  canRaise,
  create,
  defaults,
  expire,
  project,
  settle,
  type Action,
  type Table,
} from "../src/game/engine";
import { best, title } from "../src/game/rank";

const random = () => 0;
const player = (seat: number) => ({
  id: "p" + seat,
  name: "Player " + seat,
  seat,
  ready: true,
  eliminated: false,
});
function start(n = 2) {
  const t = create("room", "ABC", player(0));
  t.players = Array.from({ length: n }, (_, i) => player(i));
  return apply(t, "p0", { type: "start", ...defaults }, 100, random);
}
function tick(t: Table) {
  return expire(t, t.deadline!, random);
}
function act(t: Table, a: Action = { type: "call" }) {
  return apply(t, t.players[t.actor].id, a, 100000, random);
}
test("memory reserves all five community cards and hides private deals", () => {
  const t = start(8);
  expect(t.deadline).toBe(15100);
  for (const [i, s] of t.seats.entries()) {
    expect(new Set([...s.grid, ...t.board]).size).toBe(21);
    const view = project(t, "p" + i);
    expect(view.board).toEqual([]);
    expect(view.seats.flatMap((p) => p.grid)).toEqual(s.grid);
  }
  expect(project(t, null).seats.flatMap((s) => s.grid)).toEqual([]);
  let choose = tick(t);
  expect(() =>
    apply(choose, "p0", { type: "pick", positions: [1, 2] }, 0, random),
  ).toThrow();
  for (let i = 0; i < 32; i++) choose = act(choose);
  expect(choose.phase).toBe("pick");
  expect(project(choose, "p0").seats[0].grid).toEqual([]);
  expect(() =>
    apply(choose, "p0", { type: "pick", positions: [1, 1] }, 0, random),
  ).toThrow();
  const locked = apply(
    choose,
    "p0",
    { type: "pick", positions: [0, 15] },
    0,
    random,
  );
  expect(project(locked, "p1").seats[0].cards).toEqual([-1, -1]);
  expect(project(locked, "p0").seats[0].cards).toEqual([5, 20]);
});
test("heads up button acts first pre-flop, last afterward and rotates", () => {
  let t = tick(start());
  expect(t.actor).toBe(0);
  expect(t.seats.map((s) => s.bet)).toEqual([10, 20]);
  expect(() => act(t, { type: "raise", to: 30 })).toThrow();
  for (const n of [3, 4, 5]) {
    t = act(act(t));
    expect(project(t, null).board.length).toBe(n);
    expect(t.actor).toBe(1);
  }
  t = act(act(t));
  expect(t.phase).toBe("pick");
  t = tick(t);
  expect(t.phase).toBe("showdown");
  expect(tick(t).button).toBe(1);
});
test("an under-raise all-in does not reopen betting for a prior caller", () => {
  let t = tick(start(3));
  t.seats[1].stack = 15;
  t = act(t);
  t = act(t, { type: "raise", to: 25 });
  expect(canRaise(t, t.seats[2])).toBe(true);
  t = act(t);
  expect(canRaise(t, t.seats[0])).toBe(false);
  expect(act(t).phase).toBe("flop");
});
test("side pots pay eligible hands separately and return unmatched chips", () => {
  const t = start(3);
  t.board = [0, 14, 29, 45, 10];
  const cards = [
    [12, 25],
    [11, 24],
    [9, 22],
  ];
  t.seats.forEach((s, i) =>
    Object.assign(s, { stack: 0, total: [50, 100, 130][i], cards: cards[i] }),
  );
  settle(t, 100);
  expect(t.seats.map((s) => s.won)).toEqual([150, 100, 30]);
  expect(t.seats[0].chips.held).toEqual([50, 50, 50]);
  expect(t.seats[1].chips.held).toEqual([0, 50, 50]);
  expect(t.seats[2].chips.held).toEqual([0, 0, 30]);
  expect(t.seats[0].chips.wonFrom).toEqual([0, 50, 50]);
  expect(t.seats[1].chips.wonFrom).toEqual([0, 0, 50]);
  expect(t.seats[2].chips.wonFrom).toEqual([]);
});
test("odd chip goes to the first tied seat left of the dealer", () => {
  const t = start(3);
  t.board = [8, 9, 10, 11, 12];
  for (const s of t.seats) Object.assign(s, { total: 5, cards: [19, 20] });
  t.seats[2].folded = true;
  settle(t, 0);
  expect(t.seats.map((s) => s.won)).toEqual([7, 8, 0]);
  expect(t.seats[0].chips.wonFrom).toEqual([0, 0, 2]);
  expect(t.seats[1].chips.wonFrom).toEqual([0, 0, 3]);
});
test("timeouts fold to a bet and never expose an uncontested hand", () => {
  const t = tick(tick(start()));
  expect(t.phase).toBe("showdown");
  expect(t.seats.map((s) => s.stack)).toEqual([990, 1010]);
  expect(project(t, null).seats[1].cards).toEqual([]);
});
test("wheel loses to a six-high straight and kickers break ties", () => {
  const wheel = best([12, 13, 27, 3, 41, 9, 20]);
  expect(title(wheel)).toBe("Straight");
  expect(wheel).toBeLessThan(best([4, 13, 27, 3, 41]));
  expect(best([12, 25, 11, 1, 2])).toBeGreaterThan(best([12, 25, 10, 1, 2]));
});
test("all-in runout reveals each street and ends with one funded seat", () => {
  let t = tick(start());
  t.board = [0, 14, 29, 45, 10];
  t.seats[0].grid = [12, 25];
  t.seats[1].grid = [11, 24];
  t = act(act(t, { type: "raise", to: 1000 }));
  for (const n of [3, 4, 5]) {
    expect(t.visible).toBe(n);
    t = tick(t);
  }
  expect(t.phase).toBe("pick");
  t = tick(t);
  expect(t.phase).toBe("finished");
  expect(t.deadline).toBeNull();
  expect(t.seats[0].stack).toBe(2000);
});

test("busted players can leave without shifting live seats and a rematch keeps the room", () => {
  const t = start(3);
  t.players[0].eliminated = true;
  Object.assign(t.seats[0], { stack: 0, folded: true });
  expect(() => apply(t, "p1", { type: "leave" }, 0, random)).toThrow();
  expect(() => apply(t, "p0", { type: "play_again" }, 0, random)).toThrow();
  const left = apply(t, "p0", { type: "leave" }, 0, random);
  expect(left.players[2].id).toBe("p2");
  expect(left.hostId).toBe("p1");
  left.phase = "finished";
  left.players[1].eliminated = true;
  expect(() => apply(left, "p0", { type: "play_again" }, 0, random)).toThrow();
  const again = apply(left, "p1", { type: "play_again" }, 0, random);
  expect(again.code).toBe(t.code);
  expect(again.players.map((p) => [p.id, p.seat, p.eliminated])).toEqual([
    ["p1", 0, false],
    ["p2", 1, false],
  ]);
  expect(again.phase).toBe("lobby");
  expect(again.seats).toEqual([]);
  expect(again.revision).toBe(left.revision + 1);
});

test("rebet chips keep their source and gross winnings survive a loss", () => {
  let t = tick(start());
  t = act(t, { type: "raise", to: 500 });
  t = act(t, { type: "fold" });
  expect(t.seats[0].chips.held).toEqual([1000, 20]);
  expect(t.seats[0].chips.wonFrom).toEqual([0, 20]);
  t = tick(tick(t));
  t = act(t, { type: "raise", to: 500 });
  t = act(t);
  expect(t.seats[0].chips.committed).toEqual([490, 10]);
  t = act(t, { type: "fold" });
  expect(t.seats[0].chips.held).toEqual([510, 10]);
  expect(t.seats[0].chips.wonFrom).toEqual([0, 20]);
  expect(t.seats[1].chips.held).toEqual([490, 990]);
  expect(t.seats[1].chips.wonFrom).toEqual([500, 0]);
});
