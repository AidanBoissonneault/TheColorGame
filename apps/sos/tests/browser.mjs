import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
const base = "http://127.0.0.1:8791";
const browser = await chromium.launch();
try {
  for (const width of [1280, 360]) {
    const p = await browser.newPage({
      viewport: { width, height: 800 },
      reducedMotion: width === 360 ? "reduce" : "no-preference",
    });
    p.setDefaultTimeout(4000);
    p.on("response", async (r) => {
      if (r.status() >= 400)
        console.log(r.url(), r.status(), await r.text().catch(() => ""));
    });
    p.on("pageerror", (err) => console.log(err.message));
    const click = (text) => p.getByText(text, { exact: true }).first().click();
    const fill = (placeholder, value) =>
      p.getByPlaceholder(placeholder).fill(value);
    await p.goto(base);
    await click("Continue with Games →");
    const name = "Test " + Date.now();
    await fill("Class name", name);
    await click("+ New class");
    await click("Contribute");
    await fill("Source title", "Deck");
    await p.locator("textarea").fill("The pitch is F.");
    await click("Preview notes →");
    await click("Share with class");
    await click("The pitch is F.");
    assert.ok(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
    const api = async (method, data = {}) => {
      const r = await p.request.post(base + "/api/v1/" + method, {
        data,
        headers: { origin: base, "x-sos": "1" },
      });
      const json = await r.json();
      assert.ok(r.ok(), JSON.stringify(json));
      return json;
    };
    const course = (await api("list_classes")).find((c) => c.name === name).id;
    const headers = { origin: base, "x-sos": "1" };
    const paired = await p.request.post(base + "/api/pair", { headers });
    const launch = await paired.json();
    assert.ok(!launch.key && launch.ticket);
    const exchange = () =>
      p.request.post(base + "/api/pair/exchange", {
        headers: { Authorization: "SOS-Pair " + launch.ticket },
      });
    const device = await exchange();
    assert.equal(device.status(), 200);
    assert.equal((await exchange()).status(), 401);
    const auth = { Authorization: "Bearer " + (await device.json()).key };
    const upload = await p.request.post(
      base + "/api/upload?title=demo.txt&course=" + course,
      { data: Buffer.from("Test source"), headers },
    );
    assert.ok(upload.ok());
    const job = (await upload.json()).id;
    const claim = await p.request.post(base + "/api/v1/claim_media_job", {
      data: {},
      headers: auth,
    });
    const { id, lease } = await claim.json();
    assert.equal(id, job);
    const file = base + "/api/v1/files/" + job;
    assert.equal((await p.request.get(file, { headers: auth })).status(), 400);
    assert.equal(
      await (
        await p.request.get(file, { headers: { ...auth, "x-lease": lease } })
      ).text(),
      "Test source",
    );
    const submit = await p.request.post(
      base + "/api/v1/submit_media_segments",
      { headers: auth, data: { job, lease, result: "Test source" } },
    );
    assert.equal((await submit.json()).status, "review");
    await p.reload();
    await click("Media processor");
    await click("Disconnect processor");
    await p.getByText("Connect this PC", { exact: true }).waitFor();
    assert.equal(
      (
        await p.request.post(base + "/api/v1/claim_media_job", {
          headers: auth,
          data: {},
        })
      ).status(),
      401,
    );
    await click(name);
    const source = (
      await api("begin_import", { job, course, title: "Fixture" })
    ).id;
    await api("send_context", {
      source,
      items: [
        {
          chapter: "A",
          section: "B",
          concept: "C",
          locator: "1",
          claim: "Test source",
          evidence: "Test source",
        },
      ],
    });
    await api("commit_import", { source });
    assert.equal((await api("get_outline", { course })).total, 1);
    assert.equal((await api("list_flags", { course })).length, 1);
    const plan = await api("make_test", { course });
    await api("submit_test", {
      test: plan.test,
      questions: [
        {
          unit: plan.selected[0].id,
          stem: "Which pitch?",
          options: ["F", "G"],
          key: 0,
          reasons: ["Matches", "Other note"],
          quote: "The pitch is F.",
        },
      ],
    });
    await click("Practice");
    await p.getByRole("button", { name: /^Resume / }).click();
    await p.getByRole("button", { name: /^[12]\. F$/ }).click();
    await click("Next →");
    await click("1 / 1 correct");
    await click("Finish");
    await click("My progress");
    await p
      .getByText(/reviewed/)
      .first()
      .waitFor();
    await click("Read next concept →");
    await click("Mark as taught");
    await p.getByText("0 need review · 1 taught").waitFor();
    await click("Disconnect");
    await p.getByText("Continue with Games →").waitFor();
    console.log("passed", width);
    await p.close();
  }
} finally {
  await browser.close();
}
