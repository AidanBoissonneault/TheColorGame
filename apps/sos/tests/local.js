// Only loaded by the local Playwright fixture config.
import { provider } from "../worker.js";
const worker = provider("http://127.0.0.1:8791");
export default {
  fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.hostname !== "127.0.0.1")
      return new Response("Local only", { status: 403 });
    if (url.pathname === "/api/sos/login")
      return Response.redirect(
        url.origin +
          "/callback?code=local&state=" +
          url.searchParams.get("state"),
      );
    return worker.fetch(
      request,
      {
        ...env,
        GAMES_URL: url.origin,
        GAMES: {
          redeem: async () => "fixture",
          check: async (sid) =>
            sid === "fixture" ? { id: "fixture", moderator: true } : null,
        },
      },
      ctx,
    );
  },
};
