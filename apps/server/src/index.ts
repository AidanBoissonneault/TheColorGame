import { accounts } from "./auth";
import { Hono } from "hono";
import { errorResponse } from "./lib/errors";
import { roomRoutes } from "./routes/rooms";
import { cleanExpiredData } from "./services/retention";

const app = new Hono<{ Bindings: Env }>();
app.use("/api/*", async (c, next) => {
  await next();
  c.header("cache-control", "no-store");
  c.header("x-content-type-options", "nosniff");
  c.header("referrer-policy", "no-referrer");
});
app.get("/api/health", (c) => c.json({ ok: true }));
app.route("/api", accounts);
app.route("/api/rooms", roomRoutes);
app.onError((error) => errorResponse(error));
app.notFound((c) =>
  c.json({ error: "API route not found.", code: "NOT_FOUND" }, 404),
);

export { RoomDurableObject } from "./coordinator/room-object";
export default {
  fetch(request: Request, env: Env, context: ExecutionContext) {
    return app.fetch(request, env, context);
  },
  async scheduled(controller: ScheduledController, env: Env) {
    const result = await cleanExpiredData(env.DB, controller.scheduledTime);
    // Counts only: never include names, IP addresses, room codes or credentials.
    console.info(JSON.stringify({ event: "retention_cleanup", ...result }));
  },
} satisfies ExportedHandler<Env>;
