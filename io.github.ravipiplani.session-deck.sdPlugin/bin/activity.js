// When a session last wrote to its transcript, including work done by its subagents.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const cache = new Map(); // session id -> transcript path

function mtime(f) { try { return fs.statSync(f).mtimeMs; } catch { return 0; } }

const ROOT = path.join(os.homedir(), ".claude/projects");

function transcript(id, root) {
  if (!/^[\w-]+$/.test(id || "")) return null;
  let file = cache.get(id);
  if (!file || !mtime(file)) {
    let dirs = [];
    try { dirs = fs.readdirSync(root); } catch { return null; }
    file = dirs.map((d) => path.join(root, d, `${id}.jsonl`)).find(mtime);
    if (!file) return null;
    cache.set(id, file);
  }
  return file;
}

export function lastActivity(id, root = ROOT) {
  const file = transcript(id, root);
  if (!file) return 0;
  let latest = mtime(file);
  const sub = path.join(file.slice(0, -6), "subagents");
  try { for (const f of fs.readdirSync(sub)) latest = Math.max(latest, mtime(path.join(sub, f))); } catch { /* none */ }
  return latest;
}

// The Claude app draws some prompts itself, such as the computer access card. Claude Code calls the session busy
// meanwhile, so look in the end of the transcript for one of these tools that has no result yet.
const CARD = /^mcp__(computer-use__request_(access|full_control)|Claude_Browser__request_access|ccd_directory__request_directory)$/;
const TAIL = 512 * 1024;
const cards = new Map(); // transcript path -> { size, at }

// When the unanswered card appeared, or 0.
export function cardSince(id, root = ROOT) {
  const file = transcript(id, root);
  if (!file) return 0;
  let fd;
  try {
    const { size } = fs.statSync(file);
    const known = cards.get(file);
    if (known?.size === size) return known.at;
    fd = fs.openSync(file, "r");
    const buf = Buffer.alloc(Math.min(size, TAIL));
    fs.readSync(fd, buf, 0, buf.length, size - buf.length);
    const tail = buf.toString("utf8");
    let at = 0;
    const lines = tail.split("\n");
    // Bookkeeping lines repeat the id too; only a tool_result is an answer.
    const answered = (id) => lines.some((l) => l.includes('"type":"tool_result"') && l.includes(`"tool_use_id":"${id}"`));
    for (const line of lines) {
      if (!line.includes("__request_")) continue;
      let m;
      try { m = JSON.parse(line); } catch { continue; } // cut off at the start, or still being written
      if (m.type !== "assistant" || !Array.isArray(m.message?.content)) continue;
      for (const b of m.message.content) {
        if (b.type === "tool_use" && CARD.test(b.name) && !answered(b.id)) at = Date.parse(m.timestamp) || 0;
      }
    }
    cards.set(file, { size, at });
    return at;
  } catch { return 0; } finally { if (fd !== undefined) fs.closeSync(fd); }
}
