// Run only on a trusted, offline SQLite snapshot. Output contains password hashes.
import { DatabaseSync } from "node:sqlite";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const columns = {
  user: "id,name,email,emailVerified,image,createdAt,updatedAt",
  account: "id,accountId,providerId,userId,password,createdAt,updatedAt",
  profiles: "userId,username,name,termsVersion,acceptedAt",
};

// Use SQLite hex literals so arbitrary profile text cannot become SQL.
function literal(value) {
  if (value === null) return "NULL";
  if (Number.isSafeInteger(value)) return String(value);
  if (typeof value !== "string")
    throw new Error("Unexpected account field type");
  return "CAST(X'" + Buffer.from(value).toString("hex") + "' AS TEXT)";
}

export function accountTransfer(db) {
  if (db.prepare("PRAGMA foreign_key_check").get())
    throw new Error("Source contains invalid foreign keys");
  if (db.prepare("SELECT 1 FROM rooms WHERE expires_at > ?").get(Date.now()))
    throw new Error("Drain live rooms before transferring accounts");
  const output = [];
  const counts = {};
  for (const [table, fields] of Object.entries(columns)) {
    const rows = db.prepare("SELECT " + fields + " FROM " + table).all();
    counts[table] = rows.length;
    for (const row of rows) {
      const values = fields.split(",").map((key) => literal(row[key]));
      output.push(
        "INSERT INTO " +
          table +
          "(" +
          fields +
          ") VALUES (" +
          values.join(",") +
          ");",
      );
    }
  }
  return { sql: output.join("\n") + "\n", counts };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  const [, , source, target] = process.argv;
  if (!source || !target || !target.endsWith(".private.sql"))
    throw new Error(
      "Expected a SQLite source file and a new *.private.sql output path",
    );
  const db = new DatabaseSync(source, { readOnly: true });
  try {
    const { sql, counts } = accountTransfer(db);
    writeFileSync(target, sql, { flag: "wx", mode: 0o600 });
    console.log("Rows prepared", counts);
  } finally {
    db.close();
  }
}
