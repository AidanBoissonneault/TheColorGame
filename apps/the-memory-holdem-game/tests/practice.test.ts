import { expect, test } from "vitest";
import { defaults, type Table } from "../src/game/engine";
import { createPractice } from "../src/practice/match";

test("practice keeps bot grids private and restores unlimited memory on the next hand", () => {
  let view!: Table;
  const match = createPractice(
    { name: "Player", count: 1, config: defaults, unlimited: true, level: 1 },
    (snapshot) => { view = snapshot; },
  );

  expect(view.seats.map((seat) => seat.grid.length)).toEqual([16, 0]);
  expect(view.deadline).toBeNull();
  match.ready();
  expect(view.phase).toBe("pre-flop");
  expect(view.seats[0].grid).toEqual([]);
  match.send({ type: "fold" });
  expect(view.phase).toBe("showdown");
  match.tick(view.deadline!);
  expect(view.hand).toBe(2);
  expect(view.phase).toBe("memory");
  expect(view.deadline).toBeNull();
});
