import { hash } from "../lib/crypto";
import { HttpError } from "../lib/errors";

export async function checkLobbyRateLimit(
  db: D1Database,
  request: Request,
): Promise<void> {
  const now = Date.now();
  const ip = request.headers.get("cf-connecting-ip") ?? "local";
  const key = await hash(`${ip}:${Math.floor(now / 60_000)}`);
  const result = await db
    .prepare(
      "INSERT INTO rate_limits(key,hits,expires_at) VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET hits=hits+1 RETURNING hits",
    )
    .bind(key, now + 120_000)
    .first<{ hits: number }>();
  if (result && result.hits > 30)
    throw new HttpError(
      429,
      "RATE_LIMITED",
      "Too many room requests. Try again in a minute.",
    );
  // Expired rate-limit records are only bookkeeping and can be removed independently.
  await db
    .prepare("DELETE FROM rate_limits WHERE expires_at < ?")
    .bind(now)
    .run();
}
