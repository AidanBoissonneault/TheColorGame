// @vitest-environment jsdom
import { beforeEach, expect, it } from "vitest";
import { roomStorage } from "./client";

beforeEach(() => localStorage.clear());
it("keeps seats independent across room codes", () => {
  const color = roomStorage("color");
  const seat = { code: "ABC", playerId: "p", token: "t" };
  color.storeSession(seat);
  color.storeSession({ ...seat, code: "DEF" });
  expect(color.readSession()?.code).toBe("DEF");
  expect(color.readSession("ABC")).toEqual(seat);
  color.storeSession(null, "ABC");
  expect(color.readSession("ABC")).toBeNull();
  expect(color.readSession()?.code).toBe("DEF");
});
it("only resumes a legacy Color Game seat for the matching invite", () => {
  const key = "color-link.session.v1";
  localStorage.setItem(
    key,
    JSON.stringify({ code: "ABC", playerId: "p", token: "t" }),
  );
  const color = roomStorage("color");
  expect(color.readSession("XYZ")).toBeNull();
  const seat = color.readSession("ABC");
  expect(seat?.token).toBe("t");
  color.storeSession(seat);
  expect(localStorage.getItem(key)).toBeNull();
  expect(color.readSession()).toEqual(seat);
});
