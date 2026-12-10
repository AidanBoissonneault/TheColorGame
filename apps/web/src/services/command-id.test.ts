// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { createCommandId } from "./command-id";

afterEach(() => vi.unstubAllGlobals());
describe("command IDs on multiple devices", () => {
  it("uses randomUUID when available", () => {
    vi.stubGlobal("crypto", { randomUUID: () => "server-issued-shape" });
    expect(createCommandId()).toBe("server-issued-shape");
  });
  it("generates a cryptographically sourced UUIDv4 on insecure local HTTP", () => {
    const getRandomValues = vi.fn((bytes: Uint8Array) => {
      bytes.fill(255);
      return bytes;
    });
    vi.stubGlobal("crypto", { getRandomValues });
    expect(createCommandId()).toBe("ffffffff-ffff-4fff-bfff-ffffffffffff");
    expect(getRandomValues).toHaveBeenCalledOnce();
  });
});
