import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { run, progress } from "../study.js";

function fixture() {
  const db = new DatabaseSync(":memory:");
  db.exec(
    readFileSync(
      new URL("../migrations/0001_study.sql", import.meta.url),
      "utf8",
    ),
  );
  db.exec(
    readFileSync(
      new URL("../migrations/0002_provenance.sql", import.meta.url),
      "utf8",
    ),
  );
  const env = {
    DB: {
      batch: async (statements) => statements.map((s) => s.run()),
      prepare: (q) => ({
        bind: (...values) => {
          const s = db.prepare(q);
          return {
            first: () => s.get(...values),
            all: () => ({ results: s.all(...values) }),
            run: () => ({ meta: s.run(...values) }),
          };
        },
      }),
    },
  };
  return (name, input = {}, id = "one") =>
    run(
      env,
      { id, moderator: id === "admin", processor: id === "agent" },
      name,
      input,
    );
}
test("import, dedupe, permission boundaries, quiz and review", async () => {
  const call = fixture();
  const course = (await call("create_class", { name: "Music" })).id;
  const evidence = "The top line is F.";
  const fact = {
    chapter: "1",
    concept: "Pitch",
    section: "Treble",
    locator: "p1",
    claim: evidence,
    evidence,
  };
  for (const id of ["one", "two"]) {
    const source = (
      await call(
        "begin_import",
        { course, title: "Handout", material: evidence },
        id,
      )
    ).id;
    await assert.rejects(
      call(
        "send_context",
        { source, items: [{ ...fact, evidence: "invented" }] },
        id,
      ),
    );
    await call("send_context", { source, items: [fact] }, id);
    await assert.rejects(call("commit_import", { source }, "admin"));
    await call("commit_import", { source }, id);
  }
  const rows = await call("get_context", { course });
  assert.equal(rows.items[1].redundant, true);
  assert.equal((await call("get_my_progress", { course })).total, 1);
  const unit = rows.items[0].id;
  await call("record_lesson", { unit });
  assert.equal(
    (await call("get_my_progress", { course }, "two")).items[0].taught,
    false,
  );
  const { test } = await call("make_test", { course });
  const q = {
    stem: "Which pitch is on the top line?",
    unit,
    key: 0,
    options: ["F natural", "G natural"],
    reasons: ["Shown", "Not shown"],
    quote: evidence,
  };
  await assert.rejects(
    call("submit_test", { test, questions: [{ ...q, key: 4 }] }),
  );
  await call("submit_test", { test, questions: [q] });
  await assert.rejects(call("get_next_question", { test }, "admin"));
  const view = await call("get_next_question", { test });
  assert.equal(view.key, undefined);
  const choice = view.options.indexOf("F natural");
  await call("answer_question", { unit, test, choice });
  await assert.rejects(call("answer_question", { unit, test, choice }));
  assert.equal((await call("finish_test", { test })).correct, 1);
  assert.equal((await call("get_my_progress", { course })).items[0].total, 1);
  assert.equal(
    (await call("get_my_progress", { course }, "two")).items[0].total,
    0,
  );
  assert.ok((await call("make_test", { course, web: true })).test);
  const flag = (await call("flag_content", { unit, reason: "check" })).id;
  await assert.rejects(
    call("resolve_flag", { flag, resolution: "review", status: "review" }),
  );
  await call(
    "resolve_flag",
    { flag, resolution: "review", status: "review" },
    "admin",
  );
  assert.ok((await call("get_api_reference")).paths);
});
test("a hint is not evidence, misses reset spacing", () => {
  const correct = { kind: "correct", stamp: 100 };
  assert.equal(
    progress([correct, { kind: "hint", stamp: 110 }], 120).due,
    86400100,
  );
  assert.equal(
    progress([correct, { kind: "missed", stamp: 130 }], 140).state,
    "missed",
  );
});
test("coverage gaps, duplicate review, replacement and stale quiz plans", async () => {
  const call = fixture();
  const course = (await call("create_class", { name: "Geography" })).id;
  async function publish(fact, extra = "", replaces) {
    const source = (
      await call(
        "begin_import",
        { course, title: "Deck", material: fact + extra, replaces },
        "admin",
      )
    ).id;
    const items = [
      {
        chapter: "Unit",
        section: "Map",
        concept: "Legend",
        locator: "Slide 1",
        claim: fact,
        evidence: fact,
      },
    ];
    await call("send_context", { source, items }, "admin");
    const preview = await call("review_import", { source }, "admin");
    await call("commit_import", { source }, "admin");
    return preview;
  }
  const first = await publish(
    "The blue line indicates water.",
    "\nSlide two not yet covered.",
  );
  const ledger = await call("get_coverage", { course });
  assert.equal(ledger.items[0].unmapped, 1);
  assert.equal(ledger.gaps, 1);
  const plan = await call("make_test", { course });
  const second = await publish("The blue line indicates water here.");
  const unit = second.items[0].id,
    target = first.items[0].id;
  assert.equal(second.items[0].matches.length, 1);
  await assert.rejects(call("link_duplicate", { unit, target }));
  await call("link_duplicate", { unit, target }, "admin");
  assert.equal((await call("get_outline", { course })).total, 1);
  await call("link_duplicate", { unit }, "admin");
  assert.equal((await call("get_outline", { course })).total, 2);
  await publish("The line marks a trail.", "", first.id);
  assert.equal((await call("get_outline", { course })).gaps, 0);
  await assert.rejects(
    call("submit_test", {
      test: plan.test,
      questions: [
        {
          unit: target,
          stem: "What does the blue line mean?",
          options: ["Water", "Road"],
          key: 0,
          reasons: ["Legend", "Incorrect"],
          quote: "blue line",
        },
      ],
    }),
    /Evidence changed/,
  );
});
