import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import assert from "node:assert/strict";
import { accountTransfer } from "./account-transfer.mjs";

const source = new DatabaseSync(":memory:");
const destination = new DatabaseSync(":memory:");
for (const path of readdirSync("migrations")
  .filter((f) => f.endsWith(".sql"))
  .sort()) {
  const sql = readFileSync("migrations/" + path, "utf8");
  if (Number(path.slice(0, 4)) <= 6) source.exec(sql);
  destination.exec(sql);
}
source.exec(`
  INSERT INTO user VALUES ('u','O''Neill','user@example.test',1,NULL,1,2);
  INSERT INTO profiles VALUES ('u','ada','Ada','2026-12-12',3);
  INSERT INTO account(id,accountId,providerId,userId,password,createdAt,updatedAt)
    VALUES ('a','u','credential','u','sample-hash',1,2);
  INSERT INTO account(id,accountId,providerId,userId,accessToken,createdAt,updatedAt)
    VALUES ('b','provider-id','google','u','old-oauth-token',1,2);
  INSERT INTO session(id,token,userId,expiresAt,createdAt,updatedAt)
    VALUES ('s','old-cookie','u',9999999999999,1,2);
  INSERT INTO players VALUES ('p','Ada',1);
  INSERT INTO rooms(id,code,host_id,phase,state_json,created_at,expires_at)
    VALUES ('r','ABC','p','lobby','{}',1,9999999999999);
`);
assert.throws(() => accountTransfer(source), /Drain/);
source.exec("UPDATE rooms SET expires_at=0");
const { sql, counts } = accountTransfer(source);
assert.deepEqual(counts, { user: 1, account: 2, profiles: 1 });
destination.exec("BEGIN");
destination.exec(sql);
destination.exec("ROLLBACK");
assert.equal(destination.prepare("SELECT * FROM user").get(), undefined);
destination.exec(sql);
for (const table of ["user", "profiles"]) {
  const query = "SELECT * FROM " + table;
  assert.deepEqual(
    destination.prepare(query).all(),
    source.prepare(query).all(),
  );
}
assert.equal(
  destination.prepare("SELECT password FROM account WHERE id='a'").get()
    .password,
  "sample-hash",
);
assert.equal(
  destination.prepare("SELECT accountId FROM account WHERE id='b'").get()
    .accountId,
  "provider-id",
);
assert.equal(
  destination.prepare("SELECT accessToken FROM account WHERE id='b'").get()
    .accessToken,
  null,
);
for (const table of ["session", "sessions", "rooms", "players", "verification"])
  assert.equal(destination.prepare("SELECT * FROM " + table).get(), undefined);
assert.throws(() => destination.exec(sql), /UNIQUE/);
assert.throws(
  () =>
    destination.exec("INSERT INTO profiles VALUES ('u2','ADA','Other','v',1)"),
  /UNIQUE/,
);
assert.deepEqual(destination.prepare("PRAGMA foreign_key_check").all(), []);
console.log("Synthetic account transfer and rollback passed", counts);
