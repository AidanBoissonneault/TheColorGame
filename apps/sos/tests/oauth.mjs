import { chromium } from "@playwright/test";
import { createHash, randomBytes } from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import assert from "node:assert/strict";
const base = "http://127.0.0.1:8791",
  redirect_uri = base + "/return";
const verifier = randomBytes(48).toString("base64url");
const request = async (path, body) => {
  const r = await fetch(base + path, {
    method: "POST",
    headers: {
      "content-type":
        typeof body === "string"
          ? "application/json"
          : "application/x-www-form-urlencoded",
    },
    body,
  });
  if (!r.ok) throw Error((await r.text()).slice(0, 240));
  return r.json();
};
const { client_id } = await request(
  "/register",
  JSON.stringify({
    client_name: "SOS test",
    redirect_uris: [redirect_uri],
    token_endpoint_auth_method: "none",
    grant_types: ["authorization_code", "refresh_token"],
  }),
);
const params = new URLSearchParams({
  client_id,
  redirect_uri,
  response_type: "code",
  state: "opaque",
  scope: process.env.TEST_UPLOAD ? "read study contribute" : "read study",
  resource: base + "/mcp",
  code_challenge_method: "S256",
  code_challenge: createHash("sha256").update(verifier).digest("base64url"),
});
const browser = await chromium.launch();
try {
  const p = await browser.newPage();
  p.setDefaultTimeout(5000);
  p.on("response", async (r) => {
    if (r.status() === 400) console.log((await r.text()).slice(0, 150));
  });
  await p.goto(base + "/authorize?" + params);
  await p.getByText("Continue with Games →").click();
  await p.getByText("Allow access").click();
  await p.waitForURL("**/return?**");
  const code = new URL(p.url()).searchParams.get("code");
  const { access_token } = await request(
    "/token",
    new URLSearchParams({
      grant_type: "authorization_code",
      code,
      client_id,
      redirect_uri,
      code_verifier: verifier,
      resource: base + "/mcp",
    }),
  );
  const client = new Client({ name: "test", version: "1" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(base + "/mcp"), {
      requestInit: { headers: { Authorization: "Bearer " + access_token } },
    }),
  );
  const info = (await client.listTools()).tools;
  const list = info.map((t) => t.name);
  const guide = await client.readResource({ uri: "sos://guide" });
  assert.match(guide.contents[0].text, /Prepare class material/);
  assert.ok(list.includes("make_test"));
  assert.ok(list.includes("get_media_status"));
  assert.ok(!list.includes("process_video"));
  if (process.env.TEST_UPLOAD) {
    const upload = info.find((t) => t.name === "upload_source");
    assert.deepEqual(upload._meta["openai/fileParams"], ["file"]);
    assert.deepEqual(upload.inputSchema.properties.file.required.sort(), [
      "download_url",
      "file_id",
    ]);
    const tool = async (name, args) => {
      const r = await client.callTool({ name, arguments: args });
      assert.ok(!r.isError, r.content[0].text);
      return JSON.parse(r.content[0].text);
    };
    const course = (
      await tool("create_class", { name: "Uploads " + Date.now() })
    ).id;
    const input = {
      course,
      filename: "notes.md",
      content_base64: btoa("Sample evidence"),
    };
    const { source } = await tool("upload_source", input);
    assert.ok(source);
    assert.equal((await tool("upload_source", {
      course, filename: "notes.md", markdown: "Sample evidence",
    })).source, source);
    assert.equal((await tool("upload_source", input)).redundant, true);
    assert.equal(
      (await tool("review_import", { source })).body,
      "Sample evidence",
    );
    const remote = await client.callTool({
      name: "upload_source",
      arguments: {
        course,
        file: { download_url: "http://localhost:8791/", file_id: "forbidden" },
      },
    });
    assert.ok(remote.isError);
    const mib = 1024 * 1024;
    const lecture = randomBytes(20 * mib);
    const sha256 = createHash("sha256").update(lecture).digest("hex");
    const args = { course, filename: "lecture.pdf" };
    for (let index = 0; index < 19; index++) {
      const part = await tool("upload_source", {
        ...args,
        chunk: { sha256, index, count: 20 },
        content_base64: lecture.subarray(index * mib, (index + 1) * mib).toString("base64"),
      });
      assert.equal(part.nextIndex, index + 1);
    }
    const status = () => tool("get_media_status", { course });
    assert.equal((await status()).length, 1);
    const file = await tool("upload_source", {
      ...args,
      chunk: { sha256, index: 19, count: 20 },
      content_base64: lecture.subarray(19 * mib).toString("base64"),
    });
    assert.equal(file.status, "queued");
    assert.deepEqual((await status()).find(j => j.id === file.job), {
      id: file.job, title: args.filename, status: "queued",
    });
    const headers = { origin: base, "x-sos": "1" };
    const { ticket } = await (
      await p.request.post(base + "/api/pair", { headers })
    ).json();
    const { key } = await (
      await p.request.post(base + "/api/pair/exchange", {
        headers: { authorization: "SOS-Pair " + ticket },
      })
    ).json();
    const processJob = async (name, data) =>
      (
        await p.request.post(base + "/api/v1/" + name, {
          headers: { authorization: "Bearer " + key },
          data,
        })
      ).json();
    const job = await processJob("claim_media_job", {});
    assert.equal(job.id, file.job);
    const response = await p.request.get(base + "/api/v1/files/" + job.id, {
      headers: { authorization: "Bearer " + key, "x-lease": job.lease },
    });
    assert.ok((await response.body()).equals(lecture));
    assert.equal(
      (
        await processJob("submit_media_segments", {
          job: job.id,
          lease: job.lease,
          result: "Page one",
        })
      ).status,
      "review",
    );
    const draft = await tool("review_import", { source: file.source });
    assert.equal(draft.status, "draft");
    assert.equal(draft.body, "Page one");
    const direct = await tool("upload_source", {
      ...args,
      content_base64: lecture.toString("base64"),
    });
    assert.equal(direct.source, file.source);
    assert.equal(direct.redundant, true);
    console.log(
      "Upload metadata, text, private R2, dedupe and processing passed",
    );
  } else
    assert.ok(
      !list.includes("commit_import") && !list.includes("upload_source"),
    );
  const result = await client.callTool({ name: "list_classes", arguments: {} });
  assert.ok(!result.isError);
  await p.request.post(base + "/api/logout", {
    headers: { origin: base, "x-sos": "1" },
  });
  await assert.rejects(client.listTools());
  await client.close();
  console.log("OAuth, MCP discovery, read, scopes and disconnect passed");
} finally {
  await browser.close();
}
