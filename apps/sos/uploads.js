import { z } from "zod";

const limit = 20 * 1024 * 1024;
export const encodedLimit = 4 * Math.ceil(limit / 3);
const partSize = 1024 * 1024;
export const chunkSchema = z.strictObject({
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  index: z.number().int().min(0).max(19),
  count: z.number().int().min(2).max(20),
});
const formats = {
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation":
    "pptx",
  "text/plain": "txt",
  "text/markdown": "md",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "audio/mpeg": "mp3",
  "audio/wav": "wav",
  "audio/mp4": "m4a",
  "audio/ogg": "ogg",
  "audio/flac": "flac",
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "video/webm": "webm",
  "video/x-msvideo": "avi",
  "video/x-matroska": "mkv",
};
const supported = new Set([...Object.values(formats), "jpeg"]);

export const attachment = z.strictObject({
  download_url: z.string().min(1).max(16384),
  file_id: z.string().min(1).max(512),
  mime_type: z.string().optional(),
  file_name: z.string().optional(),
});
export class UploadError extends Error {}

function valid(ok, message) {
  if (!ok) throw new UploadError(message);
}

function safeURL(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new UploadError("Invalid attachment URL.");
  }
  const host = url.hostname;
  valid(
    url.protocol === "https:" &&
      !url.port &&
      !url.username &&
      !url.password &&
      (host === "oaiusercontent.com" ||
        host.endsWith(".oaiusercontent.com") ||
        host === "files.openai.com" ||
        host === "files.chatgpt.com" ||
        (host === "chatgpt.com" &&
          url.pathname.startsWith("/backend-api/files/"))),
    "Use a ChatGPT file attachment, not a link to a website.",
  );
  return url;
}

async function download(raw) {
  let url = safeURL(raw);
  const signal = AbortSignal.timeout(30000);
  for (let i = 0; i < 4; i++) {
    const response = await fetch(url, {
      redirect: "manual",
      credentials: "omit",
      signal,
    });
    if (
      response.status >= 300 &&
      response.status < 400 &&
      response.headers.has("location")
    ) {
      await response.body?.cancel();
      url = safeURL(new URL(response.headers.get("location"), url).href);
      continue;
    }
    valid(
      response.ok && response.body,
      "File unavailable. Attach the original again.",
    );
    const size = Number(response.headers.get("content-length"));
    valid(size <= limit, "Maximum file size is 20 MiB.");
    const bytes = new Uint8Array(limit);
    let offset = 0;
    for await (const chunk of response.body) {
      valid(offset + chunk.length <= limit, "Maximum file size is 20 MiB.");
      bytes.set(chunk, offset);
      offset += chunk.length;
    }
    return {
      bytes: bytes.subarray(0, offset),
      mime: response.headers.get("content-type"),
    };
  }
  throw new UploadError("Too many file redirects.");
}

// Avoid allocating a full binary string or an array of boxed numbers.
function decode(value, max) {
  valid(value.length <= 4 * Math.ceil(max / 3), "Base64 file or chunk too large.");
  const bytes = new Uint8Array(Math.ceil(value.length / 4) * 3);
  let offset = 0;
  for (let i = 0; i < value.length; i += 65536) {
    const block = value.slice(i, i + 65536);
    valid(i + block.length === value.length || !block.includes("="), "Invalid padding.");
    const binary = atob(block);
    for (let j = 0; j < binary.length; j++) bytes[offset++] = binary.charCodeAt(j);
  }
  valid(offset > 0 && offset <= max, "Base64 file or chunk outside size limit.");
  return bytes.subarray(0, offset);
}

export async function readUpload({ file, filename, content_base64, chunk, markdown }, staging) {
  valid(
    [file, content_base64, markdown].filter(v => v !== undefined).length === 1,
    "Provide exactly one attachment, base64 file or Markdown document.",
  );
  valid(!chunk || content_base64, "Chunks require content_base64.");
  let bytes, mime;
  try {
    if (file) ({ bytes, mime } = await download(file.download_url));
    else if (markdown !== undefined) {
      valid(/\.md$/i.test(filename || ""), "Supply a .md filename.");
      bytes = new TextEncoder().encode(markdown);
    }
    else bytes = decode(content_base64, chunk ? partSize : limit);
  } catch (error) {
    if (error instanceof UploadError) throw error;
    throw new UploadError(
      "Could not read the file. Reattach the original and retry.",
    );
  }
  valid(
    bytes.length > 0 && bytes.length <= limit,
    "Use a non-empty file up to 20 MiB.",
  );
  const fallback = formats[file?.mime_type] || formats[mime?.split(";")[0]];
  const title =
    filename || file?.file_name || (fallback && "Attachment." + fallback);
  valid(
    title && title.length <= 200 && !/[\\/\x00-\x1f]/.test(title),
    "Supply the original filename including extension.",
  );
  const ext = title.split(".").pop().toLowerCase();
  valid(
    title.includes(".") && supported.has(ext),
    "Use PDF, PPTX, TXT, Markdown, an image, audio or video.",
  );
  if (chunk) {
    const { index, count } = chunk;
    valid(!file && index < count, "Use a valid base64 chunk index.");
    const { kv, prefix } = staging;
    if (index < count - 1) {
      valid(bytes.length === partSize, "Each non-final chunk must be 1 MiB.");
      await kv.put(prefix + index, bytes, { expirationTtl: 3600 });
      return { status: "uploading", received: index, nextIndex: index + 1 };
    }
    const assembled = new Uint8Array(index * partSize + bytes.length);
    assembled.set(bytes, index * partSize);
    for (let i = 0; i < index; i++) {
      const part = await kv.get(prefix + i, "arrayBuffer");
      valid(part?.byteLength === partSize,
        `Chunk ${i} missing. Retry the final chunk in a minute or resend the missing chunk.`);
      assembled.set(new Uint8Array(part), i * partSize);
    }
    bytes = assembled;
  }
  let body = null;
  if (ext === "txt" || ext === "md") {
    try {
      body = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      throw new UploadError("Save the text as UTF-8 first.");
    }
    valid(body.trim() && !body.includes("\0"), "Expected plain text.");
    valid(
      body.length <= 80000,
      "Split text files into parts of at most 80,000 characters.",
    );
  }
  return { bytes, title, body };
}
