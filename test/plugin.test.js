// Runs the real plugin against a pretend Stream Deck, with its own home folder and port.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { test } from "node:test";
import { WebSocketServer } from "ws";
import { PLUGIN, tempDir, writeSession } from "./helpers.js";

const ID = "io.github.ravipiplani.session-deck";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(check, what) {
  for (let i = 0; i < 150; i++) { const v = await check(); if (v) return v; await wait(50); }
  assert.fail(`timed out: ${what}`);
}
const freePort = () => new Promise((r) => { const s = net.createServer().listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => r(port)); }); });

async function deck(t) {
  const home = tempDir(t);
  const sessions = path.join(home, ".claude/sessions");
  fs.mkdirSync(sessions, { recursive: true });
  fs.writeFileSync(path.join(home, ".claude-deck-muted"), "");
  const port = await freePort();
  const server = new WebSocketServer({ port: 0, host: "127.0.0.1" });
  await new Promise((r) => server.once("listening", r));
  const image = {};
  const events = [];
  let send;
  const ready = new Promise((r) => server.on("connection", (c) => {
    send = (m) => c.send(JSON.stringify(m));
    c.on("message", (d) => {
      const m = JSON.parse(d);
      if (m.event === "setImage") image[m.context] = decodeURIComponent(m.payload.image);
      else events.push(m);
      if (m.event === "registerPlugin") r();
    });
  }));
  const child = spawn(process.execPath, [path.join(PLUGIN, "bin/plugin.js"), "-port", String(server.address().port), "-pluginUUID", "X", "-registerEvent", "registerPlugin", "-info", "{}"], { stdio: "inherit", env: { ...process.env, HOME: home, SESSION_DECK_PORT: String(port) } });
  t.after(() => { child.kill(); server.close(); });
  await ready;
  const show = (action, context, row, column) => send({ event: "willAppear", action: `${ID}.${action}`, context, payload: { coordinates: { row, column } } });
  for (let i = 0; i < 8; i++) show("slot", `k${i}`, i >> 2, i % 4);
  return {
    home, image, events,
    // pid 1 is always alive and belongs to no app, so nothing is opened on this computer
    status: (status, at) => writeSession(sessions, 1, { sessionId: "s1", name: "Demo", status, statusUpdatedAt: at }),
    ask: (tool_input = { command: "ls" }) => fetch(`http://127.0.0.1:${port}/permission`, { method: "POST", body: JSON.stringify({ hook_event_name: "PermissionRequest", session_id: "s1", tool_name: "Bash", tool_input }) }),
    press: async (context, ms = 50) => { send({ event: "keyDown", context, payload: {} }); await wait(ms); send({ event: "keyUp", context, payload: {} }); },
  };
}

test("a waiting session flashes, a hold shows the buttons, and Allow answers Claude", { timeout: 30_000 }, async (t) => {
  const d = await deck(t);
  d.status("waiting", 1000);
  await until(() => d.image.k0?.includes("#E5231B"), "red key");
  await until(() => d.image.k0?.includes("#4A0B09"), "dark red key");
  const reply = d.ask();
  await wait(100);

  await d.press("k0", 700);
  await until(() => d.image.k0.includes("Allow") && d.image.k1.includes("Deny"), "answer keys");
  assert.ok(Object.values(d.image).some((svg) => svg.includes(">ls<")), "the command is shown");

  await wait(550);
  await d.press("k7");
  await until(() => d.image.k0.includes("Demo"), "back to the sessions");

  await d.press("k0", 700);
  await until(() => d.image.k0.includes("Allow"), "answer keys again");
  await wait(550);
  await d.press("k0");
  assert.deepEqual((await (await reply).json()).hookSpecificOutput.decision, { behavior: "allow" });
  d.status("busy", Date.now());
  await until(() => d.image.k0.includes("Demo") && !d.image.k0.includes("#E5231B") && !d.image.k0.includes("#4A0B09"), "calm key");
});

test("the buttons go away when the prompt is answered on the Mac", { timeout: 30_000 }, async (t) => {
  const d = await deck(t);
  d.status("waiting", 1000);
  await until(() => d.image.k0?.includes("Demo"), "session key");
  const reply = d.ask();
  await wait(100);
  await d.press("k0", 700);
  await until(() => d.image.k0.includes("Allow"), "answer keys");
  d.status("busy", Date.now());
  await until(() => d.image.k0.includes("Demo"), "sessions again");
  assert.equal(await (await reply).text(), "");
});

