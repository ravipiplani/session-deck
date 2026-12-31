// Brings a session to the front in whichever app it runs in.
import { execFile } from "node:child_process";
import { conductorLink } from "./conductor.js";
const run = (cmd, args) => new Promise((ok, no) => execFile(cmd, args, { timeout: 15000 }, (e, out) => (e ? no(e) : ok(out))));

export async function plan(s, ps = (pid) => run("/bin/ps", ["-o", "ppid=,tty=,comm=", "-p", String(pid)])) {
  if (s.host && /^local_[\w-]+$/.test(s.host)) return { kind: "desktop", url: `claude://code/continue?session=${s.host}` };
  let pid = s.pid, tty = null;
  for (let i = 0; i < 15 && pid > 1; i++) {
    const m = /^\s*(\d+)\s+(\S+)\s+(.*)$/.exec((await ps(pid)).trim());
    if (!m) break;
    if (!tty && /^ttys\d+$/.test(m[2])) tty = m[2];
    const app = /^(\/.*?\.app)\/Contents\/MacOS\//.exec(m[3]);
    if (app && Number(m[1]) <= 1) return { kind: "app", app: app[1], tty };
    pid = Number(m[1]);
  }
  return null;
}

export async function openSession(s) {
  const p = await plan(s);
  if (!p) throw new Error("no app found for this session");
  if (p.kind === "desktop") return run("/usr/bin/open", ["-b", "com.anthropic.claudefordesktop", p.url]);
  if (p.app.endsWith("/Conductor.app")) {
    const link = await conductorLink(s.id); // if the chat can't be found, still bring Conductor forward
    if (link) return run("/usr/bin/open", ["-a", p.app, link]);
  }
  await run("/usr/bin/open", ["-a", p.app]);
  if (p.tty && p.app.endsWith("/Terminal.app")) {
    await run("/usr/bin/osascript", ["-e", `tell application "Terminal"
repeat with w in windows
repeat with t in tabs of w
if tty of t is "/dev/${p.tty}" then
set selected of t to true
set index of w to 1
return
end if
end repeat
end repeat
end tell`]);
  }
}
