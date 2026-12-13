import { z } from "zod";
import { playerNameSchema, roomCodeSchema } from "@byaidan/platform/contracts";
import { HttpError } from "./errors";

export const nameSchema = z.object({ name: playerNameSchema }).strict();
export const codeSchema = roomCodeSchema;

export async function readJson(request: Request): Promise<unknown> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json"))
    throw new HttpError(
      415,
      "JSON_REQUIRED",
      "Send an application/json request.",
    );
  const reader = request.body?.getReader();
  if (!reader)
    throw new HttpError(
      400,
      "INVALID_JSON",
      "A JSON request body is required.",
    );
  const chunks: Uint8Array[] = [];
  let length = 0;
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) break;
    length += chunk.value.byteLength;
    if (length > 256 * 1024) {
      await reader.cancel();
      throw new HttpError(
        413,
        "BODY_TOO_LARGE",
        "The request exceeds the 256 KB limit.",
      );
    }
    chunks.push(chunk.value);
  }
  const combined = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.length;
  }
  try {
    return JSON.parse(new TextDecoder().decode(combined));
  } catch {
    throw new HttpError(
      400,
      "INVALID_JSON",
      "The request body is not valid JSON.",
    );
  }
}

export function assertSameOrigin(request: Request): void {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    throw new HttpError(403, "ORIGIN_DENIED", "Connect from the game website.");
  }
}
