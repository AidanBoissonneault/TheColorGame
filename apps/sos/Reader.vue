<script setup>
import { ref, onMounted, onUnmounted, computed } from "vue";
const user = ref(),
  error = ref(""),
  courses = ref([]),
  course = ref(""),
  name = ref(""),
  page = ref("Class material"),
  chapter = ref(""),
  section = ref(""),
  outline = ref({}),
  rows = ref([]),
  files = ref([]),
  title = ref(""),
  notes = ref(""),
  draft = ref(),
  quiz = ref(),
  feedback = ref(),
  test = ref(),
  consent = ref(),
  device = ref({ kind: "off" }),
  flags = ref([]),
  count = ref(5),
  exam = ref(false),
  loading = ref(false);
const tabs = ["Class material", "My progress", "Practice", "Contribute"];
const sections = computed(() => [
  ...new Set(
    (outline.value.sections || [])
      .filter((s) => !chapter.value || s.chapter === chapter.value)
      .map((s) => s.section),
  ),
]);
const due = computed(() =>
  rows.value.filter((r) => ["due", "missed"].includes(r.state)),
);
const attempted = computed(() => rows.value.filter((r) => r.total).length);
const lesson = ref(null);
const promptText = computed(
  () =>
    [
      "Use SOS to create a " +
        count.value +
        " question " +
        (exam.value ? "exam" : "practice quiz") +
        " for " +
        selected.value,
      chapter.value,
      section.value,
    ]
      .filter(Boolean)
      .join(" / ") +
    ". Use only verified course material. Save it for me to take on the website.",
);
const selected = computed(
  () => courses.value.find((c) => c.id === course.value)?.name,
);
const scope = () => ({
  course: course.value,
  chapter: chapter.value || undefined,
  section: section.value || undefined,
});
async function post(path, data = {}) {
  const res = await fetch("/api/" + path, {
    method: "POST",
    headers: { "x-sos": "1", "content-type": "application/json" },
    body: data instanceof File ? data : JSON.stringify(data),
  });
  if (res.status === 401) {
    user.value = null;
    throw Error("");
  }
  const json = await res.json();
  if (!res.ok) throw Error(json.error);
  return json;
}
const call = (n, data) => post("v1/" + n, data);
async function act(fn) {
  if (loading.value) return;
  loading.value = true;
  error.value = "";
  try {
    await fn();
  } catch (e) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
}
const location = window.location;
let timer;
onUnmounted(() => clearTimeout(timer));
async function checkDevice() {
  clearTimeout(timer);
  const prior = device.value.kind;
  device.value = await post("pair/status");
  if (device.value.kind === "pair") {
    timer = setTimeout(
      () => checkDevice().catch((e) => (error.value = e.message)),
      2000,
    );
  } else if (prior === "pair" && device.value.kind === "off") {
    error.value =
      "Connection timed out. Check that the SOS helper is installed and allow your browser to open it.";
  }
}
async function connectDevice() {
  const { ticket } = await post("pair");
  device.value = { kind: "pair" };
  const host =
    location.hostname === "sos.byaidan.com" ? "production" : "development";
  location.href = "byaidan-sos://" + host + "/" + ticket;
  await checkDevice();
}
async function stopDevice() {
  clearTimeout(timer);
  device.value = await post("pair/stop");
}
const authorize = location.pathname === "/authorize";
const login =
  "/login?back=" + encodeURIComponent(location.pathname + location.search);
onMounted(() =>
  act(async () => {
    user.value = await call("whoami");
    if (user.value.moderator && !authorize) await checkDevice();
    if (authorize) {
      consent.value = await post("connect", { url: location.href });
      return;
    }
    courses.value = await call("list_classes");
    if (courses.value.length) await choose(courses.value[0].id);
  }),
);
async function choose(id) {
  course.value = id;
  chapter.value = "";
  section.value = "";
  draft.value = null;
  notes.value = "";
  title.value = "";
  await show("Class material");
}
async function show(tab) {
  page.value = tab;
  quiz.value = null;
  feedback.value = null;
  rows.value = [];
  lesson.value = null;
  const data = { course: course.value };
  outline.value = await call("get_outline", data);
  if (tab === "Class material") {
    files.value = await call("get_media_status", data);
    flags.value = user.value.moderator ? await call("list_flags", data) : [];
  }
  if (!["Class material", "My progress"].includes(tab)) return;
  let cursor;
  do {
    const batch = await call(
      tab === "My progress" ? "get_my_progress" : "get_context",
      { ...scope(), cursor },
    );
    rows.value.push(...batch.items);
    cursor = batch.cursor;
  } while (cursor);
}
async function add() {
  const c = await call("create_class", { name: name.value });
  courses.value = await call("list_classes");
  name.value = "";
  await choose(c.id);
}
async function preview() {
  const source = (
    await call("begin_import", {
      course: course.value,
      title: title.value,
      material: notes.value,
    })
  ).id;
  const items = notes.value
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((claim, i) => ({
      claim,
      evidence: claim,
      chapter: chapter.value || "General",
      section: section.value || "Notes",
      concept: title.value,
      locator: "Line " + (i + 1),
    }));
  for (let i = 0; i < items.length; i += 40)
    await call("send_context", { source, items: items.slice(i, i + 40) });
  draft.value = await call("review_import", { source });
}
async function resume(id) {
  test.value = id;
  feedback.value = null;
  quiz.value = await call("get_next_question", { test: id });
}
async function upload(file) {
  if (!file) return;
  await post(
    "upload?course=" + course.value + "&title=" + encodeURIComponent(file.name),
    file,
  );
  await show("Class material");
}
async function report(unit) {
  const reason = prompt("What should the moderator review?");
  if (reason) await call("flag_content", { unit, reason });
}
</script>
<template>
  <header>
    <b>SOS <span>/</span> Soup or Salad</b
    ><button
      v-if="user"
      :disabled="loading"
      @click="
        act(async () => {
          await post('logout');
          location.assign('/');
        })
      "
    >
      Disconnect
    </button>
  </header>
  <main :aria-busy="loading" :inert="loading">
    <p role="alert" v-if="error">{{ error }}</p>
    <section v-if="user === null">
      <h1>Study together.</h1>
      <p>
        Sign in on Games with an account that’s friends with @aidan, then return
        here.
      </p>
      <a :href="login">Continue with Games →</a>
    </section>
    <section v-else-if="consent">
      <h1>Connect SOS?</h1>
      <p>
        {{ consent.destination }} requests
        {{ consent.scope.join(", ") }} access. Study access includes your
        personal answers. Only approve a client you trust.
      </p>
      <button
        @click="
          act(async () =>
            location.assign(
              (await post('connect', { url: location.href, approve: true }))
                .redirectTo,
            ),
          )
        "
      >
        Allow access
      </button>
      <a href="/">Cancel</a>
    </section>
    <div class="layout" v-else-if="user && !authorize">
      <aside>
        <small>Classes</small>
        <button
          v-for="c in courses"
          :key="c.id"
          :aria-current="course === c.id"
          @click="act(() => choose(c.id))"
        >
          {{ c.name }}
        </button>
        <form @submit.prevent="act(add)">
          <input
            required
            maxlength="100"
            aria-label="Class name"
            placeholder="Class name"
            v-model="name"
          /><button>+ New class</button>
        </form>
        <details v-if="user.moderator">
          <summary>Media processor</summary>
          <div aria-live="polite">
            <template v-if="device.kind === 'processor'">
              <p>
                Paired until {{ new Date(device.expires).toLocaleString() }}
              </p>
              <button @click="act(stopDevice)">Disconnect processor</button>
              <button @click="act(connectDevice)">Reconnect this PC</button>
            </template>
            <template v-else-if="device.kind === 'pair'">
              <p>Allow the browser to open the SOS helper.</p>
              <button @click="act(stopDevice)">Cancel</button>
            </template>
            <template v-else>
              <p>
                Run the Windows helper on this PC for up to 24 hours to process
                queued class files.
              </p>
              <button @click="act(connectDevice)">Connect this PC</button>
            </template>
          </div>
        </details>
      </aside>
      <article v-if="course">
        <h1>{{ selected }}</h1>
        <nav>
          <button
            v-for="t in tabs"
            :key="t"
            :aria-current="page === t"
            @click="act(() => show(t))"
          >
            {{ t }}
          </button>
        </nav>
        <div v-if="!quiz && page !== 'Contribute'" class="filters">
          <select
            aria-label="Chapter"
            v-model="chapter"
            @change="
              section = '';
              act(() => show(page));
            "
          >
            <option value="">All chapters</option>
            <option v-for="ch in outline.chapters" :key="ch">{{ ch }}</option>
          </select>
          <select
            aria-label="Section"
            v-model="section"
            @change="act(() => show(page))"
          >
            <option value="">All sections</option>
            <option v-for="s in sections" :key="s">{{ s }}</option>
          </select>
        </div>
        <p v-if="outline.gaps">{{ outline.gaps }} gaps or items under review</p>
        <Transition name="turn" mode="out-in"
          ><section :key="page">
            <template v-if="page === 'Contribute'">
              <h2>Add evidence</h2>
              <p>
                Everyone in this class can read contributions. Connected models
                can retrieve them. Only share material you have permission to
                use.
              </p>
              <form v-if="!draft" @submit.prevent="act(preview)">
                <input
                  required
                  placeholder="Source title"
                  maxlength="100"
                  v-model="title"
                /><input placeholder="Chapter" v-model="chapter" /><input
                  placeholder="Section"
                  v-model="section"
                />
                <textarea
                  required
                  v-model="notes"
                  maxlength="80000"
                  placeholder="One factual statement per line. For complex notes use SOS in ChatGPT."
                ></textarea>
                <button>Preview notes →</button>
              </form>
              <div v-else>
                <div v-for="r in draft.items" :key="r.id">
                  <p>{{ r.claim }}</p>
                  <small v-for="match in r.matches" :key="match.id"
                    >{{
                      match.canonical === r.canonical
                        ? "Already covered"
                        : "Check overlap"
                    }}
                    · {{ match.claim }}</small
                  >
                </div>
                <button
                  @click="
                    act(async () => {
                      await call('commit_import', { source: draft.id });
                      await choose(course);
                    })
                  "
                >
                  Share with class
                </button>
                <button @click="draft = null">Edit</button>
              </div>
              <h2>Queue a file</h2>
              <p>
                PDF, PPTX, image, audio or video · 20 MiB limit. Uploading
                shares the original and queues local processing.
              </p>
              <input
                type="file"
                @change="act(() => upload($event.target.files[0]))"
              />
            </template>
            <template v-else-if="page === 'Practice'">
              <section v-if="!quiz">
                <h2>Practice test</h2>
                <p>Use questions generated for you through SOS in ChatGPT.</p>
                <label
                  >Questions
                  <input type="number" min="1" max="30" v-model.number="count"
                /></label>
                <label
                  ><input type="checkbox" v-model="exam" /> Save feedback until
                  the end</label
                >
                <button
                  @click="
                    act(async () =>
                      resume(
                        (
                          await call('make_test', {
                            ...scope(),
                            count,
                            exam,
                            web: true,
                          })
                        ).test,
                      ),
                    )
                  "
                >
                  Start practice →
                </button>
                <details>
                  <summary>Generate new questions in ChatGPT</summary>
                  <p>Connect the SOS app in ChatGPT, then use this prompt.</p>
                  <blockquote>{{ promptText }}</blockquote>
                </details>
                <button
                  v-for="t in outline.tests"
                  :key="t.id"
                  @click="act(() => resume(t.id))"
                >
                  Resume {{ t.id.slice(0, 6) }}
                </button>
              </section>
              <section v-else-if="quiz.done">
                <h2>{{ quiz.correct }} / {{ quiz.total }} correct</h2>
                <div v-for="q in quiz.review" :key="q.unit">
                  <h3>{{ q.stem }}</h3>
                  <p>{{ q.options[q.key] }} · {{ q.reasons[q.choice] }}</p>
                  <blockquote>{{ q.quote }} — {{ q.locator }}</blockquote>
                </div>
                <button @click="act(() => show(page))">Finish</button>
              </section>
              <section v-else :key="quiz.unit">
                <small>{{ quiz.number }} / {{ quiz.total }}</small>
                <h2>{{ quiz.stem }}</h2>
                <button
                  class="choice"
                  v-for="(o, i) in quiz.options"
                  :key="i"
                  :disabled="!!feedback || loading"
                  @click="
                    act(
                      async () =>
                        (feedback = await call('answer_question', {
                          test,
                          unit: quiz.unit,
                          choice: i,
                        })),
                    )
                  "
                >
                  {{ i + 1 }}. {{ o }}
                </button>
                <div v-if="feedback" aria-live="polite">
                  <h3>
                    {{
                      feedback.saved
                        ? "Saved"
                        : feedback.correct
                          ? "Correct"
                          : "Review this"
                    }}
                  </h3>
                  {{ feedback.feedback }}
                  <blockquote v-if="feedback.quote">
                    {{ feedback.quote }} — {{ feedback.locator }}
                  </blockquote>
                  <button @click="act(() => resume(test))">Next →</button>
                </div>
              </section>
            </template>
            <template v-else>
              <p v-if="!rows.length">No study items here yet.</p>
              <section
                v-if="page === 'My progress' && rows.length"
                class="review"
              >
                <h2>{{ attempted }} of {{ rows.length }} practiced</h2>
                <p>
                  {{ due.length }} need review ·
                  {{ rows.filter((r) => r.taught).length }} taught
                </p>
                <button
                  v-if="!lesson"
                  @click="
                    act(
                      async () => (lesson = await call('next_lesson', scope())),
                    )
                  "
                >
                  Read next concept →
                </button>
                <div v-else>
                  <small>{{ lesson.concept }}</small>
                  <h3>{{ lesson.claim }}</h3>
                  <blockquote>
                    {{ lesson.evidence }} — {{ lesson.title }} ·
                    {{ lesson.locator }}
                  </blockquote>
                  <button
                    @click="
                      act(async () => {
                        await call('record_lesson', { unit: lesson.id });
                        await show(page);
                      })
                    "
                  >
                    Mark as taught
                  </button>
                </div>
              </section>
              <div v-for="r in rows" :key="r.id" class="entry">
                <small
                  >{{ r.chapter }} / {{ r.section }} / {{ r.concept }}</small
                >
                <h3>{{ r.claim }}</h3>
                <p v-if="r.state">
                  {{ r.state }} · {{ r.correct }} / {{ r.total }} correct ·
                  {{ r.days }} successful days {{ r.taught ? "· taught" : "" }}
                  <span v-if="r.due"
                    >· Review {{ new Date(r.due).toLocaleDateString() }}</span
                  >
                </p>
                <p v-else-if="r.redundant">Redundant evidence</p>
                <p v-else-if="r.kind !== 'fact' || r.status !== 'active'">
                  {{ r.kind }} · {{ r.status }}
                </p>
                <details>
                  <summary>{{ r.title }} · {{ r.locator }}</summary>
                  <blockquote>{{ r.evidence }}</blockquote>
                  <button @click="act(() => report(r.id))">Report</button>
                </details>
              </div>
              <template v-if="page === 'Class material'">
                <h2 v-if="files.length">Original files</h2>
                <div v-for="f in files" :key="f.id">
                  <h3>
                    <a :href="'/api/v1/files/' + f.id">{{ f.title }}</a> ·
                    {{ f.status }}
                  </h3>
                  <button
                    v-if="f.status === 'failed'"
                    @click="
                      act(async () => {
                        await call('process_video', { job: f.id });
                        await show(page);
                      })
                    "
                  >
                    Queue again
                  </button>
                  <details v-if="f.result">
                    <summary>Inspect extraction</summary>
                    <pre>{{ f.result }}</pre>
                  </details>
                </div>
                <div v-if="user.moderator">
                  <div
                    v-for="f in flags.filter((f) => !f.resolution)"
                    :key="f.id"
                  >
                    <h3>{{ f.claim }}</h3>
                    <p>{{ f.reason }}</p>
                    <blockquote>
                      {{ f.evidence }} · {{ f.title }} · {{ f.locator }}
                    </blockquote>
                    <a v-if="f.job" :href="'/api/v1/files/' + f.job"
                      >Original file</a
                    >
                    <button
                      v-for="status in ['active', 'review', 'void']"
                      :key="status"
                      @click="
                        act(async () => {
                          await call('resolve_flag', {
                            flag: f.id,
                            resolution: status,
                            status,
                          });
                          await show(page);
                        })
                      "
                    >
                      {{
                        status === "active"
                          ? "Approve"
                          : status === "void"
                            ? "Exclude"
                            : "Hold"
                      }}
                    </button>
                  </div>
                </div>
              </template>
            </template>
          </section></Transition
        >
      </article>
      <section v-else>
        <h1>Your first class</h1>
        <p>Create a class to start sharing material.</p>
      </section>
    </div>
  </main>
</template>
<style>
:root {
  --ink: #183ec1;
  font:
    1rem/1.55 system-ui,
    sans-serif;
  color: black;
  background: white;
}
* {
  box-sizing: border-box;
  overflow-wrap: anywhere;
}
.review {
  border-block: 2px solid black;
  padding: 16px 0;
}
.review h2 {
  margin: 0;
}
button:focus-visible,
summary:focus-visible,
a:focus-visible {
  outline: 3px solid var(--ink);
  outline-offset: 4px;
}
body {
  margin: 0;
}
header,
main {
  max-width: 1120px;
  margin: auto;
  padding: 22px 5%;
}
header,
nav,
.filters {
  display: flex;
  align-items: center;
  gap: 16px;
  flex-wrap: wrap;
}
header {
  justify-content: space-between;
  border-bottom: 2px solid black;
}
.layout {
  display: grid;
  grid-template-columns: 190px minmax(0, 1fr);
  gap: 7%;
  animation: enter 0.24s;
}
h1 {
  font-size: clamp(2rem, 5vw, 3.6rem);
  line-height: 1.05;
  margin: 20px 0;
}
h3 {
  margin: 0.3em 0;
}
small,
span,
summary,
a,
button {
  color: var(--ink);
}
aside {
  padding-top: 24px;
}
aside button,
.choice,
label {
  display: block;
  margin: 10px 0;
}
input::file-selector-button {
  font: inherit;
}
button,
input,
select,
textarea,
pre {
  font: inherit;
  max-width: 100%;
  background: white;
}
button,
summary,
a {
  cursor: pointer;
  transition:
    color 0.18s,
    background 0.18s,
    transform 0.18s;
}
button {
  padding: 4px 6px;
  border: 0;
  text-align: left;
}
button:hover,
button[aria-current="true"] {
  background: var(--ink);
  color: white;
}
button:active {
  transform: translateY(2px);
}
input,
select,
textarea {
  border: 1px solid;
  padding: 8px;
  margin: 8px 0;
}
textarea {
  width: 100%;
  min-height: 220px;
}
pre {
  white-space: pre-wrap;
}
blockquote {
  margin: 12px 0;
  border-left: 3px solid var(--ink);
  padding-left: 18px;
}
.entry,
.choice {
  border-bottom: 1px solid #ccc;
  padding: 20px 0;
}
.choice {
  width: 100%;
  padding: 12px;
}
nav {
  margin: 20px 0;
}
article {
  min-width: 0;
}
details[open],
.turn-enter-active {
  animation: enter 0.2s;
}
.turn-leave-active {
  transition: opacity 0.12s;
}
.turn-leave-to {
  opacity: 0;
}
@keyframes enter {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
}
@media (max-width: 680px) {
  .layout {
    display: block;
  }
  aside {
    padding: 0;
  }
  aside button {
    display: inline;
  }
  nav {
    gap: 5px;
  }
}
@media (prefers-reduced-motion: reduce) {
  * {
    animation: none !important;
    transition: none !important;
  }
}
</style>
