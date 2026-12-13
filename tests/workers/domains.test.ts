import { env, exports } from "cloudflare:workers";
import { applyD1Migrations } from "cloudflare:test";
import { expect, it } from "vitest";
import { hub, legacy, googleCallback } from "../../apps/server/src/domains";

it("preserves the registered Google redirect but completes sign-in on the hub", async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
  const response = await exports.default.fetch(hub + "/api/auth/sign-in/social", {
    method: "POST",
    headers: { origin: hub, "content-type": "application/json", "x-accept-terms": "2026-12-13" },
    body: JSON.stringify({ provider: "google", callbackURL: hub + "/color", disableRedirect: true }),
  });
  expect(response.status).toBe(200);
  const url = new URL((await response.json<{url:string}>()).url);
  expect(url.searchParams.get("redirect_uri")).toBe(legacy + googleCallback);
  const query = "?state=state123&code=test%2Bcode";
  const redirected = await exports.default.fetch(legacy + googleCallback + query, { redirect: "manual" });
  expect(redirected.headers.get("location")).toBe(hub + googleCallback + query);
  expect(redirected.headers.get("cache-control")).toBe("no-store");
});
it("redirects old game links to fixed destinations", async () => {
  for (const [path, expected] of [["/", "/color"], ["/?room=abc", "/color?room=ABC"], ["/r/ABC", "/color?room=ABC"], ["/privacy", "/privacy"], ["/?room=xyz&return=https://example.org", "/color?room=XYZ"]]) {
    const r = await exports.default.fetch(legacy + path, { redirect: "manual" });
    expect(r.status).toBe(302);
    expect(r.headers.get("location")).toBe(hub + expected);
  }
});
