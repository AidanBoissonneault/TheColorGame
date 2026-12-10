import { describe, expect, it } from "vitest";
import { assertSameOrigin, codeSchema, nameSchema, readJson } from "./input";
import { hash, randomInt, roomCode, sessionToken } from "./crypto";

describe("HTTP input boundaries", () => {
  it("normalizes a guest name and rejects empty/overlong names", () => {
    expect(nameSchema.parse({ name: "  Arcade player  " })).toEqual({
      name: "Arcade player",
    });
    expect(nameSchema.safeParse({ name: " " }).success).toBe(false);
    expect(nameSchema.safeParse({ name: "x".repeat(25) }).success).toBe(false);
  });

  it("accepts a case-insensitive room code and rejects confusing characters", () => {
    expect(codeSchema.parse("abc234")).toBe("ABC234");
    expect(codeSchema.safeParse("O0I1AA").success).toBe(false);
  });

  it("requires JSON and rejects malformed or oversized request bodies", async () => {
    await expect(
      readJson(
        new Request("https://game.test", { method: "POST", body: "{}" }),
      ),
    ).rejects.toMatchObject({ code: "JSON_REQUIRED" });
    await expect(
      readJson(
        new Request("https://game.test", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: "{broken",
        }),
      ),
    ).rejects.toMatchObject({ code: "INVALID_JSON" });
    await expect(
      readJson(
        new Request("https://game.test", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ data: "x".repeat(256 * 1024) }),
        }),
      ),
    ).rejects.toMatchObject({ code: "BODY_TOO_LARGE" });
  });

  it("allows same-origin requests and rejects a foreign browser origin", () => {
    expect(() =>
      assertSameOrigin(
        new Request("https://game.test/api/rooms", {
          headers: { origin: "https://game.test" },
        }),
      ),
    ).not.toThrow();
    expect(() =>
      assertSameOrigin(
        new Request("https://game.test/api/rooms", {
          headers: { origin: "https://other.test" },
        }),
      ),
    ).toThrow("Connect from the game website.");
  });
});

describe("room credentials", () => {
  it("generates joinable codes, fixed-size credentials and stable hashes", async () => {
    expect(codeSchema.safeParse(roomCode()).success).toBe(true);
    const token = sessionToken();
    expect(token).toMatch(/^[a-f0-9]{64}$/);
    expect(sessionToken()).not.toBe(token);
    expect(await hash(token)).toMatch(/^[a-f0-9]{64}$/);
    expect(await hash(token)).not.toBe(token);
    expect(await hash(token)).toBe(await hash(token));
    expect(randomInt(1)).toBe(0);
  });
});
