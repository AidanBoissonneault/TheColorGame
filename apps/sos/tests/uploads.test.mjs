import { test } from "node:test";
import assert from "node:assert/strict";
import { readUpload } from "../uploads.js";
import { run } from "../study.js";

test("Markdown preserves locators and rejects ambiguous or oversized input", async () => {
  const input = { filename: "notes.md", markdown: "# Slide 1\nCafé" };
  const result = await readUpload(input);
  assert.equal(result.body, input.markdown);
  assert.equal(new TextDecoder().decode(result.bytes), input.markdown);
  await assert.rejects(readUpload({ ...input, filename: "notes.pdf" }));
  await assert.rejects(readUpload({ ...input, content_base64: "YWJj" }));
  await assert.rejects(readUpload({ ...input, markdown: "a".repeat(80001) }));
  await assert.rejects(readUpload({
    filename: "lecture.pdf",
    content_base64: Buffer.alloc(20 * 1024 * 1024 + 1).toString("base64"),
  }), /size limit/);
});

test("chunks isolate users and courses and verify the digest before creating a job", async () => {
  const parts = new Map();
  const env = {
    DB: { prepare: () => ({ bind: () => ({ first: () => ({ id: "course" }) }) }) },
    OAUTH_KV: {
      put(key, bytes, opts) {
        assert.equal(opts.expirationTtl, 3600);
        parts.set(key, bytes);
      },
      get: key => parts.get(key),
    },
  };
  const part = (index, id = "one", course = "a") =>
    run(env, { id }, "upload_source", {
      course, filename: "lecture.pdf",
      chunk: { sha256: "0".repeat(64), count: 2, index },
      content_base64: Buffer.alloc(index ? 30 : 1024 * 1024).toString("base64"),
    });
  assert.equal((await part(0)).status, "uploading");
  await assert.rejects(part(1, "two"), /missing/);
  await assert.rejects(part(1, "one", "b"), /missing/);
  await assert.rejects(part(1), /SHA-256 mismatch/);
  await assert.rejects(part(2), /chunk index/);
});

const file = {
  download_url: "https://files.oaiusercontent.com/attachment?sig=temporary",
  file_id: "file-fixture",
};
test("receives an attachment without storing temporary URLs or forwarding credentials", async (t) => {
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url.href, file.download_url);
    assert.equal(options.redirect, "manual");
    assert.equal(options.credentials, "omit");
    return new Response("Notes", {
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  });
  const result = await readUpload({ file });
  assert.equal(result.body, "Notes");
  assert.equal(result.title, "Attachment.txt");
  assert.ok(!JSON.stringify(result).includes("temporary"));
});
test("rejects arbitrary destinations, unsafe redirects and oversized responses", async (t) => {
  const mock = t.mock.method(
    globalThis,
    "fetch",
    async () =>
      new Response(null, {
        status: 302,
        headers: { location: "http://127.0.0.1/" },
      }),
  );
  for (const download_url of [
    "http://files.oaiusercontent.com/a",
    "https://files.oaiusercontent.com.other.test/x",
    "https://127.0.0.1/a",
  ])
    await assert.rejects(
      readUpload({ file: { ...file, download_url } }),
      /attachment/,
    );
  assert.equal(mock.mock.callCount(), 0);
  await assert.rejects(readUpload({ file }), /attachment/);
  assert.equal(mock.mock.callCount(), 1);
  mock.mock.mockImplementation(
    async () =>
      new Response("partial", { headers: { "content-length": "20971521" } }),
  );
  await assert.rejects(readUpload({ file }), /20 MiB/);
});
test("rejects unsupported formats and malformed payloads", async () => {
  await assert.rejects(
    readUpload({ filename: "notes.txt", content_base64: "!" }),
  );
  await assert.rejects(
    readUpload({ filename: "program.exe", content_base64: "YWJj" }),
  );
  await assert.rejects(readUpload({ file, content_base64: "YWJj" }));
});
