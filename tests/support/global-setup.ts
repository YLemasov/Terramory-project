import { execSync } from "node:child_process";
import { rmSync } from "node:fs";
import path from "node:path";

/** Creates a fresh, migrated SQLite database for the test run. */
export default function setup() {
  const root = path.resolve(__dirname, "../..");
  for (const f of ["data/test.db", "data/test.db-journal", "data/test-uploads"]) {
    rmSync(path.join(root, f), { recursive: true, force: true });
  }
  execSync("npx prisma migrate deploy", {
    cwd: root,
    env: { ...process.env, DATABASE_URL: "file:./data/test.db" },
    stdio: "pipe",
  });
}
