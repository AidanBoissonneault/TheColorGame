export const hub = "https://games.byaidan.com";
export const legacy = "https://thecolorgame.byaidan.com";
export const googleCallback = "/api/auth/callback/google";

export function legacyRedirect(url: URL): Response {
  // Only the registered Google callback and existing account email links
  // carry credentials. Never use a user-supplied redirect destination.
  const accountLink = url.pathname === googleCallback ||
    url.pathname === "/api/auth/verify-email" ||
    url.pathname.startsWith("/api/auth/reset-password/");
  const target = new URL("/color", hub);
  if (accountLink) {
    target.pathname = url.pathname;
    target.search = url.search;
    const callback = target.searchParams.get("callbackURL");
    if (callback?.startsWith(legacy + "/"))
      target.searchParams.set("callbackURL", hub + "/color");
    if (url.pathname.startsWith("/api/auth/reset-password/"))
      target.searchParams.set("callbackURL", hub + "/?reset=1");
  } else if (url.pathname === "/privacy" || url.pathname === "/terms") {
    target.pathname = url.pathname;
  } else {
    const code = url.searchParams.get("room") ?? url.pathname.match(/^\/r\/([A-Z]{3})$/i)?.[1];
    if (code && /^[a-z]{3}$/i.test(code)) target.searchParams.set("room", code.toUpperCase());
    if (url.searchParams.has("reset") && url.searchParams.has("token")) {
      target.pathname = "/";
      target.searchParams.set("reset", "1");
      target.searchParams.set("token", url.searchParams.get("token")!);
    }
  }
  return new Response(null, {
    status: 302,
    headers: {
      location: target.href,
      "cache-control": "no-store",
      "referrer-policy": "no-referrer",
    },
  });
}
