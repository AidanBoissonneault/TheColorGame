import { hub, legacy, legacyRedirect } from "./domains";
import {
  isGame,
  roomCodeSchema,
  type GameId,
} from "@byaidan/sdk/contracts";
import { findRoom } from "./repositories/rooms";
import { checkLobbyRateLimit } from "./repositories/rate-limit";
import { accounts } from "./auth";
import { sos } from "./sos";
export { SosIdentity } from "./sos";
import { Hono } from "hono";
import { errorResponse } from "./lib/errors";
import { roomRoutes } from "./routes/rooms";
import { cleanExpiredData } from "./services/retention";

const app = new Hono<{ Bindings: Env; Variables: { game: GameId } }>();
app.use("/api/*", async (c, next) => {
  await next();
  c.header("cache-control", "no-store");
  c.header("x-content-type-options", "nosniff");
  c.header("referrer-policy", "no-referrer");
});
app.get("/api/health", (c) => c.json({ ok: true }));
app.route("/api/sos", sos);
app.route("/api", accounts);
app.get("/api/v1/resolve/:code", async (c) => {
  await checkLobbyRateLimit(c.env.DB, c.req.raw);
  const code = roomCodeSchema.safeParse(c.req.param("code"));
  if (!code.success) return c.json({ error: "Enter three letters." }, 400);
  const room = await findRoom(c.env.DB, code.data);
  return c.json({ game: room.game_id, code: room.code });
});
app.use("/api/v1/games/:game/*", async (c, next) => {
  const game = c.req.param("game");
  if (!isGame(game)) return c.json({ error: "Unknown game." }, 404);
  c.set("game", game);
  await next();
});
app.route("/api/v1/games/:game/rooms", roomRoutes);
// The old endpoint must never resolve another game's code.
app.use("/api/rooms/*", async (c, next) => {
  c.set("game", "color");
  await next();
});
app.route("/api/rooms", roomRoutes);
app.onError((error) => errorResponse(error));
app.notFound((c) =>
  c.json({ error: "API route not found.", code: "NOT_FOUND" }, 404),
);

export { RoomDurableObject } from "./coordinator/room-object";
export default {
  fetch(request: Request, env: Env, context: ExecutionContext) {
    const url = new URL(request.url);
    if (url.origin === legacy) {
      if (request.method !== "GET" && request.method !== "HEAD")
        return Response.json({ error: "Open games.byaidan.com/color to continue." }, { status: 410 });
      return legacyRedirect(url);
    }
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
    // The original Worker has the old origin stored as a secret.
    const bindings = url.origin === hub ? { ...env, BETTER_AUTH_URL: hub } : env;
    return app.fetch(request, bindings, context);
  },
  async scheduled(controller: ScheduledController, env: Env) {
    const result = await cleanExpiredData(env.DB, controller.scheduledTime);
    // Counts only: never include names, IP addresses, room codes or credentials.
    console.info(JSON.stringify({ event: "retention_cleanup", ...result }));
  },
} satisfies ExportedHandler<Env>;
