import { z } from "zod";
import { attachment, chunkSchema, encodedLimit, readUpload, UploadError } from "./uploads.js";
const text = z.string().trim().min(1).max(3000),
  id = text.max(100),
  optional = id.optional();
const course = { course: id },
  scope = {
    ...course,
    chapter: optional,
    section: optional,
    concept: optional,
    cursor: z.number().int().nonnegative().optional(),
  };
const item = z.object({
  chapter: id,
  section: id,
  concept: id,
  locator: id,
  evidence: text,
  claim: text,
  kind: z.enum(["fact", "example", "gap", "review"]).default("fact"),
});
const question = z.object({
  unit: id,
  stem: text,
  options: z.array(text).min(2).max(6),
  key: z.number().int().nonnegative(),
  reasons: z.array(text),
  quote: text,
});
const test = { test: id },
  draft = { source: id },
  job = { job: id };
export const tools = {
  whoami: {},
  list_classes: {},
  create_class: { name: id },
  get_outline: course,
  upload_source: {
    ...course,
    file: attachment.optional(),
    markdown: z.string().min(1).max(80000).optional().describe(
      "Exact extracted Markdown with source locators and .md filename. Skips the PC queue.",
    ),
    filename: z.string().trim().min(1).max(200).optional(),
    content_base64: z
      .string()
      .min(1)
      .max(encodedLimit)
      .optional()
      .describe(
        "Base64 with filename. Up to 20 MiB decoded, or one independently encoded chunk.",
      ),
    chunk: chunkSchema.optional().describe(
      "For split uploads send 1 MiB parts (last may be smaller), zero-based index, total count and lowercase hex SHA-256 of the entire file. Send last part last within one hour.",
    ),
  },
  begin_import: {
    ...course,
    title: id,
    material: z.string().min(1).max(80000).optional(),
    job: optional,
    replaces: optional,
  },
  send_context: { ...draft, items: z.array(item).min(1).max(40) },
  review_import: draft,
  commit_import: draft,
  link_duplicate: { unit: id, target: optional },
  get_source: draft,
  get_context: scope,
  get_questions: scope,
  get_coverage: scope,
  get_my_progress: scope,
  next_lesson: scope,
  record_lesson: { unit: id },
  make_test: {
    ...scope,
    count: z.number().int().min(1).max(30).default(5),
    mode: z.enum(["adaptive", "full"]).default("adaptive"),
    exam: z.boolean().default(false),
    web: z.boolean().default(false),
  },
  submit_test: { ...test, questions: z.array(question).min(1).max(30) },
  get_next_question: test,
  answer_question: {
    ...test,
    choice: z.number().int().nonnegative(),
    unit: id,
    hinted: z.boolean().default(false),
  },
  finish_test: test,
  flag_content: { unit: id, reason: text },
  resolve_flag: {
    flag: id,
    resolution: text,
    status: z.enum(["active", "review", "void"]),
  },
  list_flags: course,
  process_video: job,
  get_media_status: course,
  claim_media_job: {},
  submit_media_segments: {
    ...job,
    lease: id,
    result: z.string().max(80000).optional(),
    failed: z.boolean().optional(),
  },
  get_api_reference: {},
};
export const uuid = () => crypto.randomUUID();
export async function digest(value) {
  const bytes =
    typeof value === "string" ? new TextEncoder().encode(value) : value;
  return Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
}
export function requireOk(ok, message = "Unavailable") {
  if (!ok) throw new Error(message);
}
export function progress(history, now = Date.now()) {
  let streak = 0,
    due = 0,
    correct = 0,
    total = 0,
    taught = false;
  const days = new Set();
  for (const e of history) {
    if (e.kind === "lesson") {
      taught = true;
      continue;
    }
    if (e.kind === "hint") continue;
    total++;
    const good = e.kind === "correct";
    if (good) {
      correct++;
      days.add(new Date(e.stamp).toISOString().slice(0, 10));
    }
    streak = good ? streak + 1 : 0;
    due = e.stamp + 86400000 * [0, 1, 3, 7, 14][Math.min(streak, 4)];
  }
  return {
    taught,
    correct,
    total,
    days: days.size,
    due,
    state: total
      ? !streak
        ? "missed"
        : due <= now
          ? "due"
          : "reviewed"
      : taught
        ? "taught"
        : "unseen",
  };
}
const normal = (s) =>
  s.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
export function unmapped(material, items) {
  const lines = new Set();
  for (const item of items) {
    for (const line of item.evidence.split("\n")) lines.add(line.trim());
  }
  return material
    .split("\n")
    .map((line, index) => ({ line: line.trim(), number: index + 1 }))
    .filter(({ line }) => line && !lines.has(line));
}
export function validate(q, unit) {
  requireOk(
    unit &&
      unit.evidence.includes(q.quote) &&
      q.key < q.options.length &&
      q.options.length === q.reasons.length &&
      new Set(q.options.map(normal)).size === q.options.length &&
      !normal(q.stem).includes(normal(q.options[q.key])),
    "Check evidence, choices and answer leakage",
  );
  const order = q.options.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return {
    ...q,
    options: order.map((i) => q.options[i]),
    reasons: order.map((i) => q.reasons[i]),
    key: order.indexOf(q.key),
    locator: unit.locator,
  };
}
export function reference() {
  return {
    openapi: "3.1.0",
    info: { title: "SOS", version: "1" },
    paths: Object.fromEntries(
      Object.entries(tools).map(([name, shape]) => [
        "/api/v1/" + name,
        {
          post: {
            operationId: name,
            requestBody: {
              content: {
                "application/json": { schema: z.toJSONSchema(z.object(shape)) },
              },
            },
            responses: { 200: { description: "Result" } },
          },
        },
      ]),
    ),
  };
}
export async function run(env, user, name, input, { includeMediaResult = true } = {}) {
  requireOk(Object.hasOwn(tools, name));
  const a = z.object(tools[name]).strict().parse(input),
    me = user.id,
    now = Date.now();
  const sql = (q, ...args) => env.DB.prepare(q).bind(...args),
    one = (...args) => sql(...args).first(),
    all = async (...args) => (await sql(...args).all()).results;
  if (name === "get_api_reference") return reference();
  if (name === "whoami") return user;
  if (name === "list_classes")
    return all("SELECT id,name FROM classes ORDER BY name");
  if (name === "create_class")
    return one(
      "INSERT INTO classes VALUES(?,?,?) ON CONFLICT(name) DO UPDATE SET name=excluded.name RETURNING id,name",
      uuid(),
      a.name,
      me,
    );
  if (a.course)
    requireOk(await one("SELECT id FROM classes WHERE id=?", a.course));
  if (name === "upload_source") {
    if (a.chunk && (a.file || !a.filename))
      throw new UploadError("Chunks require filename and content_base64 only.");
    const upload = await readUpload(a, a.chunk && {
      kv: env.OAUTH_KV,
      prefix: "sos-upload:" + await digest(JSON.stringify([
        me, a.course, a.filename, a.chunk.sha256, a.chunk.count,
      ])) + ":",
    });
    if (upload.status === "uploading") return upload;
    const { bytes, title, body } = upload;
    const hash = await digest(bytes);
    if (a.chunk && hash !== a.chunk.sha256)
      throw new UploadError("File SHA-256 mismatch. Check and resend chunks.");
    const key = await digest(JSON.stringify([me, a.course, hash]));
    const find = () =>
      one(
        "SELECT id AS job,id AS source,title,status FROM jobs WHERE id=? AND course=? AND author=?",
        key,
        a.course,
        me,
      );
    const previous = await find();
    if (previous) return { ...previous, redundant: true };
    const duplicate = await one(
      "SELECT id FROM jobs WHERE course=? AND hash=?",
      a.course,
      hash,
    );
    await env.FILES.put("asset:" + key, bytes);
    await env.DB.batch([
      sql(
        "INSERT OR IGNORE INTO jobs(id,course,author,title,hash,status,result) VALUES(?,?,?,?,?,?,?)",
        key,
        a.course,
        me,
        title,
        hash,
        body ? "review" : "queued",
        body,
      ),
      sql(
        "INSERT OR IGNORE INTO imports(id,course,author,title,body,status,job) VALUES(?,?,?,?,?,?,?)",
        key,
        a.course,
        me,
        title,
        body || "",
        body ? "draft" : "processing",
        key,
      ),
    ]);
    return {
      ...(await find()),
      redundant: !!duplicate,
      next: "Call review_import with source. Only map evidence once status is draft.",
    };
  }
  if (name === "get_source")
    return one(
      "SELECT id,title,body,job,replaces FROM imports WHERE id=? AND status='shared'",
      a.source,
    );
  if (name === "link_duplicate") {
    requireOk(user.moderator);
    const row = await one(
      "SELECT u.original_key,i.course FROM units u JOIN imports i ON u.source=i.id WHERE u.id=? AND i.status='shared' AND u.kind='fact'",
      a.unit,
    );
    requireOk(row);
    const target = a.target
      ? await one(
          "SELECT canonical FROM units u JOIN imports i ON u.source=i.id WHERE u.id=? AND i.course=? AND i.status='shared' AND u.kind='fact' AND u.status='active'",
          a.target,
          row.course,
        )
      : null;
    requireOk(!a.target || target);
    await env.DB.batch([
      sql(
        "UPDATE units SET canonical=? WHERE id=?",
        target?.canonical || row.original_key,
        a.unit,
      ),
      sql(
        "INSERT INTO moderation VALUES(?,?,?,?,?)",
        uuid(),
        me,
        a.unit,
        a.target || "unlink",
        now,
      ),
    ]);
    return { unit: a.unit };
  }
  if (name === "begin_import") {
    if (a.job && !a.replaces) {
      const staged = await one(
        "SELECT id,status FROM imports WHERE job=? AND course=? AND author=? AND id=job",
        a.job,
        a.course,
        me,
      );
      if (staged) return staged;
    }
    if (a.replaces)
      requireOk(
        user.moderator &&
          (await one(
            "SELECT id FROM imports WHERE id=? AND course=? AND status='shared'",
            a.replaces,
            a.course,
          )),
      );
    const material = a.job
      ? (
          await one(
            "SELECT result FROM jobs WHERE id=? AND course=? AND status='review'",
            a.job,
            a.course,
          )
        )?.result
      : a.material;
    requireOk(material, "Supply text or a processed file");
    return one(
      "INSERT INTO imports VALUES(?,?,?,?,?,'draft',?,?) RETURNING id",
      uuid(),
      a.course,
      me,
      a.title,
      material,
      a.job || null,
      a.replaces || null,
    );
  }
  if (a.source) {
    const source = await one(
      "SELECT * FROM imports WHERE id=? AND author=?",
      a.source,
      me,
    );
    requireOk(source);
    if (name === "review_import") {
      if (source.status === "processing") {
        const job = await one(
          "SELECT status FROM jobs WHERE id=? AND course=?",
          source.job,
          source.course,
        );
        return {
          id: source.id,
          title: source.title,
          status: source.status,
          job: source.job,
          processingStatus: job?.status,
          next:
            job?.status === "failed"
              ? "Retry processing from the class page."
              : "Wait for the paired computer to process the file, then call review_import again.",
        };
      }
      const items = await all("SELECT * FROM units WHERE source=?", a.source);
      const existing = await all(
        "SELECT u.id,u.claim,u.canonical FROM units u JOIN imports i ON i.id=u.source WHERE i.course=? AND i.status='shared' AND u.status='active'",
        source.course,
      );
      for (const u of items) {
        const tokens = (value) =>
          new Set(normal(value).match(/[\p{L}\p{N}]+/gu) || []);
        const words = tokens(u.claim);
        u.matches = existing
          .filter((r) => {
            if (r.canonical === u.canonical) return true;
            const other = tokens(r.claim);
            const overlap = [...other].filter((w) => words.has(w)).length;
            return (
              overlap >= 3 && (2 * overlap) / (words.size + other.size) >= 0.72
            );
          })
          .slice(0, 4);
      }
      const missing = unmapped(source.body, items);
      return { ...source, items, unmappedLines: missing };
    }
    if (name === "commit_import") {
      if (source.status === "shared") return { id: a.source, status: "shared" };
      requireOk(source.status === "draft");
      const items = await all(
        "SELECT chapter,section,evidence FROM units WHERE source=?",
        a.source,
      );
      requireOk(items.length, "Add evidence first");
      const changes = [
        sql(
          "UPDATE imports SET status='shared' WHERE id=? AND status='draft'",
          a.source,
        ),
      ];
      const missing = unmapped(source.body, items);
      if (missing.length) {
        const key = await digest(a.source + "-unmapped");
        const first = missing[0];
        changes.push(
          sql(
            "INSERT OR IGNORE INTO units VALUES(?,?,?,?,?,?,?,?,? ,?,'active',?)",
            key,
            a.source,
            items[0].chapter,
            items[0].section,
            "Coverage",
            "Line " + first.number,
            first.line.slice(0, 3000),
            missing.length + " source lines need coverage review",
            "gap",
            key,
            key,
          ),
        );
      }
      if (source.job)
        changes.push(
          sql("UPDATE jobs SET status='mapped' WHERE id=?", source.job),
        );
      changes.push(
        sql(
          "INSERT OR IGNORE INTO flags SELECT u.id,u.id,?,'Verify the claim against the original before enabling it.',NULL FROM units u WHERE u.source=? AND u.status='review'",
          me,
          a.source,
        ),
      );
      if (source.replaces) {
        requireOk(user.moderator);
        changes.push(
          sql(
            "UPDATE imports SET status='archived' WHERE id=?",
            source.replaces,
          ),
          sql("UPDATE units SET status='void' WHERE source=?", source.replaces),
        );
      }
      await env.DB.batch(changes);
      return { id: a.source, status: "shared" };
    }
    requireOk(source.status === "draft");
    const statements = [];
    for (const row of a.items) {
      requireOk(
        source.body.includes(row.evidence),
        "Evidence missing from original",
      );
      const canonical = await digest(
        JSON.stringify([
          source.course,
          row.kind === "review" ? "fact" : row.kind,
          normal(row.claim),
        ]),
      );
      const key = await digest(
        JSON.stringify([source.id, row.locator, canonical, row.evidence]),
      );
      const review =
        row.kind === "review" ||
        source.job ||
        !row.evidence.includes(row.claim);
      statements.push(
        sql(
          "INSERT OR IGNORE INTO units SELECT ?,?,?,?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM imports WHERE id=? AND status='draft')",
          key,
          a.source,
          row.chapter,
          row.section,
          row.concept,
          row.locator,
          row.evidence,
          row.claim,
          row.kind === "review" ? "fact" : row.kind,
          canonical,
          review ? "review" : "active",
          canonical,
          a.source,
        ),
      );
    }
    await env.DB.batch(statements);
    return { source: a.source };
  }
  if (name === "get_media_status")
    return all(
      `SELECT id,title,CASE WHEN status='processing' AND until<? AND tries>=4 THEN 'failed' ELSE status END AS status${includeMediaResult ? ",result" : ""} FROM jobs WHERE course=?`,
      now,
      a.course,
    );
  if (name === "process_video")
    return one(
      "UPDATE jobs SET status='queued',tries=0 WHERE id=? AND status IN ('uploaded','failed') RETURNING id,status",
      a.job,
    );
  if (name === "claim_media_job") {
    requireOk(user.processor);
    await sql(
      "UPDATE jobs SET status='failed',lease=NULL WHERE status='processing' AND tries>=4 AND until<?",
      now,
    ).run();
    return one(
      "UPDATE jobs SET status='processing',lease=?,until=?,tries=tries+1 WHERE id=(SELECT id FROM jobs WHERE (status='queued' OR (status='processing' AND until<?)) AND tries<4 LIMIT 1) RETURNING id,lease,hash,title",
      uuid(),
      now + 1800000,
      now,
    );
  }
  if (name === "submit_media_segments") {
    requireOk(user.processor);
    const state = a.failed ? "failed" : a.result ? "review" : "processing";
    const update = sql(
      "UPDATE jobs SET status=?,result=?,until=?,lease=? WHERE id=? AND lease=? AND until>? AND status='processing' RETURNING status",
      state,
      a.result || null,
      now + 1800000,
      state === "processing" ? a.lease : null,
      a.job,
      a.lease,
      now,
    );
    const [result] = await env.DB.batch([
      update,
      sql(
        "UPDATE imports SET body=(SELECT result FROM jobs WHERE id=?),status='draft' WHERE id=? AND job=id AND status='processing' AND EXISTS (SELECT 1 FROM jobs WHERE id=? AND status='review')",
        a.job,
        a.job,
        a.job,
      ),
    ]);
    const updated = result.results[0];
    requireOk(updated, "Invalid or expired job lease");
    return updated;
  }
  if (name === "list_flags") {
    requireOk(user.moderator);
    return all(
      "SELECT f.id,reason,resolution,claim,locator,evidence,i.title,i.job FROM flags f JOIN units u ON u.id=f.unit JOIN imports i ON i.id=u.source WHERE i.course=? AND i.status='shared'",
      a.course,
    );
  }
  if (name === "resolve_flag") {
    requireOk(user.moderator);
    requireOk(
      await one(
        "SELECT f.id FROM flags f JOIN units u ON f.unit=u.id JOIN imports i ON u.source=i.id WHERE f.id=? AND i.status='shared'",
        a.flag,
      ),
    );
    await env.DB.batch([
      sql(
        "UPDATE flags SET resolution=? WHERE id=?",
        a.status === "review" ? null : a.resolution,
        a.flag,
      ),
      sql(
        "UPDATE units SET status=? WHERE id=(SELECT unit FROM flags WHERE id=?)",
        a.status,
        a.flag,
      ),
      sql(
        "INSERT INTO moderation SELECT ?,?,unit,?,? FROM flags WHERE id=?",
        uuid(),
        me,
        a.status,
        now,
        a.flag,
      ),
    ]);
    return { flag: a.flag };
  }
  const shared =
    " FROM units u JOIN imports i ON u.source=i.id WHERE i.status='shared' ";
  if (name === "record_lesson" || name === "flag_content") {
    requireOk(await one("SELECT u.id" + shared + "AND u.id=?", a.unit));
    if (name === "flag_content")
      return one(
        "INSERT INTO flags VALUES(?,?,?,?,NULL) RETURNING id",
        uuid(),
        a.unit,
        me,
        a.reason,
      );
    await sql(
      "INSERT OR IGNORE INTO events VALUES(?,?,'lesson',?,'lesson',NULL)",
      me,
      a.unit,
      now,
    ).run();
    return { unit: a.unit };
  }
  if (a.test) return quiz(env, me, a, name, sql, one, all, now);
  const filters = ["chapter", "section", "concept"].filter((k) => a[k]);
  const rows = await all(
    "SELECT u.*,i.title" +
      shared +
      "AND i.course=? " +
      filters.map((k) => "AND u." + k + "=?").join(" ") +
      " ORDER BY u.rowid",
    a.course,
    ...filters.map((k) => a[k]),
  );
  const seen = new Set(),
    unique = [];
  for (const row of rows) {
    row.redundant = seen.has(row.canonical);
    if (row.status === "active" && row.kind === "fact" && !row.redundant) {
      unique.push(row);
      seen.add(row.canonical);
    }
  }
  const gaps =
    rows.filter((r) => r.status !== "active" || r.kind === "gap").length +
    (
      await one(
        "SELECT count(*) AS n FROM jobs WHERE course=? AND status!='mapped'",
        a.course,
      )
    ).n;
  const start = a.cursor || 0,
    page = (items) => ({
      items: items.slice(start, start + 20),
      cursor: items.length > start + 20 ? start + 20 : null,
      total: items.length,
      gaps,
    });
  if (name === "get_outline")
    return {
      chapters: [...new Set(rows.map((r) => r.chapter))],
      sections: await all(
        "SELECT DISTINCT u.chapter,u.section" + shared + "AND i.course=?",
        a.course,
      ),
      tests: await all(
        "SELECT id,status FROM tests WHERE owner=? AND course=? AND status='active'",
        me,
        a.course,
      ),
      gaps,
      total: unique.length,
    };
  if (name === "get_coverage") {
    const sources = [...new Set(rows.map((r) => r.source))];
    const batch = page(sources);
    const ledger = [];
    for (const source of batch.items) {
      const data = await one(
        "SELECT title,body,job FROM imports WHERE id=?",
        source,
      );
      const units = rows.filter((u) => u.source === source);
      const missing = unmapped(
        data.body,
        units.filter((u) => u.kind !== "gap"),
      );
      ledger.push({
        source,
        title: data.title,
        job: data.job,
        unmapped: missing.length,
        firstUnmapped: missing.slice(0, 3),
        items: units.map((u) => ({
          unit: u.id,
          locator: u.locator,
          status: u.redundant ? "redundant" : u.status,
          kind: u.kind,
        })),
      });
    }
    return { ...batch, items: ledger };
  }
  if (name === "get_context") return page(rows);
  if (name === "get_questions")
    return page(rows.filter((r) => r.kind === "example"));
  const history = await all(
    "SELECT e.*,u.canonical FROM events e JOIN units u ON u.id=e.unit JOIN imports i ON i.id=u.source WHERE e.owner=? AND i.course=? AND u.status=? ORDER BY stamp",
    me,
    a.course,
    "active",
  );
  const byClaim = Map.groupBy(history, (e) => e.canonical);
  const ranked = unique.map((row) => ({
    ...row,
    ...progress(byClaim.get(row.canonical) || [], now),
  }));
  if (name === "get_my_progress") return page(ranked);
  const priority = ["missed", "due", "unseen", "taught", "reviewed"];
  if (a.mode !== "full") {
    ranked.sort(
      (x, y) =>
        priority.indexOf(x.state) - priority.indexOf(y.state) || x.due - y.due,
    );
    const unseen = ranked.findIndex((r) => r.state === "unseen");
    if (a.count > 1 && unseen >= a.count)
      ranked.splice(a.count - 1, 0, ...ranked.splice(unseen, 1));
  }
  if (name === "next_lesson")
    return (
      ranked.find((r) => !r.taught && r.total === 0) || ranked[0] || { gaps }
    );
  const selected = ranked.slice(start, start + a.count);
  requireOk(selected.length, "No supported facts in scope");
  const key = uuid(),
    plan = { exam: a.exam, selected };
  if (a.web) {
    const pool = (
      await all(
        "SELECT json_extract(body,'$.questions') AS questions FROM tests WHERE owner=? AND course=? AND status!='plan' ORDER BY rowid DESC",
        me,
        a.course,
      )
    ).flatMap((t) => JSON.parse(t.questions));
    const available = Map.groupBy(pool, (q) => q.unit);
    plan.selected = ranked
      .slice(start)
      .filter((r) => available.has(r.id))
      .slice(0, a.count);
    plan.questions = plan.selected.map((r) => {
      const variants = [
        ...new Map(available.get(r.id).map((q) => [q.stem, q])).values(),
      ];
      return validate(variants[r.total % variants.length], r);
    });
    requireOk(
      plan.questions.length,
      "Ask SOS in ChatGPT to generate a quiz for this chapter first.",
    );
  }
  await sql(
    "INSERT INTO tests VALUES(?,?,?,?,?)",
    key,
    me,
    a.course,
    JSON.stringify(plan),
    a.web ? "active" : "plan",
  ).run();
  return {
    test: key,
    selected: plan.selected.map((r) => ({ ...r, priority: r.state })),
    examples: rows
      .filter((r) => r.kind === "example" && r.status === "active")
      .slice(0, 3),
    gaps,
    total: ranked.length,
    cursor: start + a.count < ranked.length ? start + a.count : null,
  };
}
async function quiz(env, me, a, name, sql, one, all, now) {
  const t = await one("SELECT * FROM tests WHERE owner=? AND id=?", me, a.test);
  requireOk(t);
  const plan = JSON.parse(t.body);
  if (name === "submit_test") {
    requireOk(
      t.status === "plan" &&
        new Set(a.questions.map((q) => q.unit)).size === a.questions.length &&
        new Set(a.questions.map((q) => normal(q.stem))).size ===
          a.questions.length,
    );
    const active = await all(
      "SELECT id FROM units WHERE status='active' AND id IN (SELECT value FROM json_each(?))",
      JSON.stringify(a.questions.map((q) => q.unit)),
    );
    requireOk(
      active.length === a.questions.length,
      "Evidence changed, generate a new plan",
    );
    plan.questions = a.questions.map((q) =>
      validate(
        q,
        plan.selected.find((u) => u.id === q.unit),
      ),
    );
    return one(
      "UPDATE tests SET body=?,status='active' WHERE id=? AND status='plan' RETURNING id",
      JSON.stringify(plan),
      a.test,
    );
  }
  requireOk(plan.questions);
  const answered = await all(
    "SELECT * FROM events WHERE owner=? AND attempt=?",
    me,
    a.test,
  );
  const live = await all(
    "SELECT id FROM units WHERE status='active' AND id IN (SELECT value FROM json_each(?))",
    JSON.stringify(plan.questions.map((q) => q.unit)),
  );
  const questions = plan.questions.filter((q) =>
    live.some((u) => u.id === q.unit),
  );
  const current = questions.find(
    (q) => !answered.some((e) => e.unit === q.unit),
  );
  if (name === "answer_question") requireOk(current, "Already answered");
  if (name === "finish_test" || !current) {
    requireOk(!current, "Finish the remaining questions");
    await sql("UPDATE tests SET status='done' WHERE id=?", a.test).run();
    return {
      done: true,
      total: questions.length,
      correct: questions.filter((q) =>
        answered.some((e) => e.unit === q.unit && e.choice === q.key),
      ).length,
      review: questions.map((q) => ({
        ...q,
        choice: answered.find((e) => e.unit === q.unit)?.choice,
      })),
    };
  }
  const { unit, options, stem } = current;
  if (name === "get_next_question")
    return {
      unit,
      options,
      stem,
      total: questions.length,
      number: questions.indexOf(current) + 1,
    };
  requireOk(
    unit === a.unit && a.choice < options.length && t.status === "active",
  );
  const good = a.choice === current.key;
  const result = await sql(
    "INSERT OR IGNORE INTO events VALUES(?,?,?,?,?,?)",
    me,
    unit,
    a.hinted ? "hint" : good ? "correct" : "missed",
    now,
    a.test,
    a.choice,
  ).run();
  requireOk(result.meta.changes, "Already answered");
  return plan.exam
    ? { saved: true }
    : {
        correct: good,
        feedback: current.reasons[a.choice],
        quote: current.quote,
        locator: current.locator,
      };
}
