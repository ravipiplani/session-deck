// Finds the Conductor chat a Claude session belongs to, so the key can jump to it. Reads Conductor's database, never writes.
import { execFile } from "node:child_process";
import path from "node:path";
import os from "node:os";

const DB = path.join(os.homedir(), "Library/Application Support/com.conductor.app.production/conductor.db");
const ID = /^[\w-]{1,64}$/;

export function conductorLink(id, db = DB) {
  if (!ID.test(id || "")) return Promise.resolve(null);
  return new Promise((ok) => {
    execFile("/usr/bin/sqlite3", ["-readonly", "-separator", " ", db, `select workspace_id, id from sessions where claude_session_id = '${id}' limit 1`], { timeout: 3000 }, (e, out) => {
      const [workspace, session] = e ? [] : out.trim().split(" ");
      ok(ID.test(workspace || "") && ID.test(session || "") ? `conductor://workspace?id=${workspace}&session=${session}` : null);
    });
  });
}
