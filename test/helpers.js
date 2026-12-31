import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const PLUGIN = path.join(path.dirname(import.meta.dirname), "io.github.ravipiplani.session-deck.sdPlugin");
export const MIN = 60_000;
export const HOUR = 60 * MIN;

export function tempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "session-deck-test-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
export const writeSession = (dir, pid, data) =>
  fs.writeFileSync(path.join(dir, `${pid}.json`), JSON.stringify({ pid, sessionId: `s${pid}`, startedAt: 1, cwd: "/x/project", ...data }));
