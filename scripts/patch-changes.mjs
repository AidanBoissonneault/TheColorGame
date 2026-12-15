import { execFileSync } from "node:child_process";

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const file = "apps/the-color-game/src/patch-notes.json";
const last = git("log", "--follow", "--diff-filter=AM", "-1", "--format=%H", "--", file) || git("log", "-1", "--format=%H", "--", "apps/web/src/patch-notes.json");
const changes = git(
  "log",
  "--reverse",
  "--no-merges",
  "--format=%h %cs %s",
  last ? last + "..HEAD" : "HEAD",
);
console.log(changes || "No new commits since the last patch notes.");
const pending = git("status", "--short");
if (pending)
  console.log("\nUncommitted files excluded from history:\n" + pending);
