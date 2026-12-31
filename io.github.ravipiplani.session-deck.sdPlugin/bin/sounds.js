// Short sounds for the moments worth hearing. Decides from session changes only, so it can be tested alone.
import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { key } from "./theme.js";

const REMIND = 2 * 60 * 1000;  // still waiting after this long: one more chime
const LONG_ENOUGH = 60 * 1000; // quicker turns finish silently, you are probably watching
const GAP = 3000;              // several changes close together make one sound
const FILE = { needsYou: "Glass", done: "Hero" };

function afplay(sound) {
  execFile("/usr/bin/afplay", ["-v", "1", `/System/Library/Sounds/${FILE[sound]}.aiff`], { timeout: 10000 }, () => {});
}

export class Sounds {
  constructor({ play = afplay, muteFile = path.join(os.homedir(), ".claude-deck-muted") } = {}) {
    this.play = play; this.muteFile = muteFile;
    this.muted = fs.existsSync(muteFile);
    this.known = null; // session key -> { state, turn, waiting, reminded }; null until the first look, which stays silent
    this.last = {};    // sound -> when it last played
  }

  toggle() {
    this.muted = !this.muted;
    if (this.muted) fs.writeFileSync(this.muteFile, "");
    else { fs.rmSync(this.muteFile, { force: true }); this.play("done"); } // so you hear that it is on
  }

  update(sessions, now = Date.now()) {
    const next = new Map();
    let needsYou = false, done = false;
    for (const s of sessions) {
      const was = this.known?.get(s.key);
      const is = { state: s.state, turn: s.turn ?? was?.turn };
      if (s.state === "attention") {
        const fresh = was?.state !== "attention" || was.since !== s.since; // a new prompt right after the last one counts
        is.since = s.since;
        is.waiting = fresh ? now : was.waiting;
        is.reminded = !fresh && was.reminded;
        if (fresh) needsYou = true;
        else if (!is.reminded && now - is.waiting >= REMIND) { is.reminded = true; needsYou = true; }
      } else if (s.state === "done" && was && was.state !== "done" && was.state !== "idle") {
        if (was.turn && s.changed - was.turn >= LONG_ENOUGH) done = true;
      }
      next.set(s.key, is);
    }
    const first = !this.known;
    this.known = next;
    if (first || this.muted) return;
    const sound = needsYou ? "needsYou" : done ? "done" : null;
    if (!sound || now - (this.last[sound] ?? -Infinity) < GAP) return;
    if (sound === "done" && now - (this.last.needsYou ?? -Infinity) < GAP) return;
    this.last[sound] = now;
    this.play(sound);
  }
}

export function drawMute(muted) {
  const c = muted ? "#6B707A" : "#FFFFFF";
  const line = `fill="none" stroke="${c}" stroke-width="8" stroke-linecap="round"`;
  return key(`<path d="M34 60 L50 60 L72 40 L72 104 L50 84 L34 84 Z" fill="${c}" stroke="${c}" stroke-width="6" stroke-linejoin="round"/>${muted ? `<path d="M90 60 L114 84 M114 60 L90 84" ${line}/>` : `<path d="M88 58 A20 20 0 0 1 88 86" ${line}/><path d="M101 45 A38 38 0 0 1 101 99" ${line}/>`}`);
}
