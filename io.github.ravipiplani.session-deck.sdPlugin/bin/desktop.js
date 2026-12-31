// Whether the Claude desktop app still lists a session: its record exists and isn't archived.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const ROOT = path.join(os.homedir(), "Library/Application Support/Claude/claude-code-sessions");
const ls = (d) => { try { return fs.readdirSync(d); } catch { return []; } };

export function stillListed(id, root = ROOT) {
  for (const a of ls(root)) for (const b of ls(path.join(root, a))) {
    try { return JSON.parse(fs.readFileSync(path.join(root, a, b, `${id}.json`), "utf8")).isArchived !== true; }
    catch (e) { if (e instanceof SyntaxError) return true; /* being written */ }
  }
  return false;
}
