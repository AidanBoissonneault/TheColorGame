// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { sendCommand } from "./api";

afterEach(() => vi.unstubAllGlobals());
describe("command transport", () => {
  it("retries a lost response using the same idempotency key and payload", async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError("Network unavailable"))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ room: { revision: 2 } }), {
          headers: { "content-type": "application/json" },
        }),
      );
    vi.stubGlobal("fetch", fetchMock);
    await sendCommand(
      { code: "ABCDEF", token: "test", playerId: "p1" },
      1,
      { type: "ready", ready: true },
      "command-1",
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const initial = fetchMock.mock.calls[0]?.[1] as RequestInit;
    const retried = fetchMock.mock.calls[1]?.[1] as RequestInit;
    expect(initial.body).toBe(retried.body);
    expect(JSON.parse(String(retried.body))).toMatchObject({
      commandId: "command-1",
      expectedRevision: 1,
    });
  });
  it("does not retry rejected gameplay commands", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        new Response(
          JSON.stringify({ error: "Not your turn.", code: "WRONG_TURN" }),
          { status: 400, headers: { "content-type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);
    await expect(
      sendCommand({ code: "ABCDEF", token: "test", playerId: "p1" }, 1, {
        type: "challenge",
      }),
    ).rejects.toThrow("Not your turn.");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
