import { Tracker, layout, draw, summarize, drawAlert } from "./sessions.js";
import { openSession } from "./open.js";
import { Presses } from "./press.js";
import { Requests, buttons } from "./requests.js";
import { answerKeys } from "./answer.js";
import { Sounds, drawMute } from "./sounds.js";
import { Usage, drawStrip } from "./strip.js";
import { demoOn, demoSessions, demoUsage } from "./demo.js";

const arg = (n) => process.argv[process.argv.indexOf(n) + 1];
const ws = new WebSocket(`ws://127.0.0.1:${arg("-port")}`);
const send = (m) => ws.readyState === WebSocket.OPEN && ws.send(JSON.stringify(m));
const log = (message) => send({ event: "logMessage", payload: { message } });
const ALERT = "io.github.ravipiplani.session-deck.alert";
const SOUND = "io.github.ravipiplani.session-deck.sound";
const SUMMARY = "io.github.ravipiplani.session-deck.summary";
const keys = new Map(); // context -> { order, alert, last, session }
const strips = new Map(); // context -> { last }, the Neo small screen
const tracker = new Tracker();
const usage = new Usage();
const sounds = new Sounds();
const mutes = new Map(); // context -> { context, last }, the sound on/off keys
let frame = 0; // four a second, so alerts can flash
let sessions = [];
let demo = false;
let asking = null; // the request the keys are showing answers for: { id, name, answers, shown }
const requests = new Requests({ log, onChange: () => render(false) });
const ASK_FOR = 2 * 60 * 1000; // go back to the sessions if nothing is pressed
const SETTLE = 500;            // ignore presses right after the buttons appear or change

async function open(context, session) {
  try { await openSession(session); } catch (e) { log(`open failed: ${e.message}`); send({ event: "showAlert", context }); }
}

function choose(context, { choice, back, id, down }) {
  if (!asking || asking.id !== id || down - asking.shown < SETTLE) return;
  if (back) asking = null;
  else if (choice?.answers) asking = { ...asking, answers: choice.answers, shown: Date.now() };
  else if (choice?.decision) {
    asking = null;
    send({ event: requests.answer(id, choice.decision) ? "showOk" : "showAlert", context });
  }
  render();
}

const presses = new Presses({
  async onShort(context, data) {
    if (data.answer) return choose(context, data.answer);
    const { session } = data;
    if (!session || session.demo) return;
    tracker.markSeen(session);
    render();
    await open(context, session);
  },
  // Waiting session: opens it and shows its answer buttons. Finished one: clears it without opening. Alert key: clears all finished ones.
  onLong(context, { session, alert, answer }) {
    if (answer) return choose(context, answer);
    if (session?.state === "attention") {
      if (demo) return;
      const req = requests.forSession(session);
      asking = req ? { id: req.id, name: session.name, answers: {}, shown: Date.now() } : null;
      render();
      return open(context, session);
    }
    const done = alert ? sessions.filter((s) => s.state === "done") : session?.state === "done" ? [session] : [];
    if (!done.length || demo) return;
    done.forEach((s) => tracker.markSeen(s));
    render();
    send({ event: "showOk", context });
  },
});

function paint(k, svg) {
  if (svg === k.last) return;
  k.last = svg;
  send({ event: "setImage", context: k.context, payload: { image: `data:image/svg+xml;charset=utf8,${encodeURIComponent(svg)}`, target: 0 } });
}

function render(fresh = true) {
  if (fresh) {
    demo = demoOn();
    sessions = demo ? demoSessions() : tracker.poll();
    if (!demo) { requests.sync(sessions); sounds.update(sessions); }
  }
  const at = demo ? 0 : frame; // hold still, at full brightness, for the camera
  for (const k of mutes.values()) paint(k, drawMute(sounds.muted));
  const all = [...keys.values()];
  const slots = all.filter((k) => !k.alert).sort((a, b) => a.order - b.order);
  const req = asking && requests.byId(asking.id);
  if (!req || Date.now() - asking.shown > ASK_FOR) asking = null;
  const view = asking && buttons(req, asking.answers);
  const answers = view && answerKeys(view, asking.name, slots.length);
  const shown = layout(sessions, slots.length);
  slots.forEach((k, i) => {
    k.answer = answers ? { choice: answers[i].choice, back: answers[i].back, id: asking.id } : null;
    k.session = answers ? undefined : shown[i];
    paint(k, answers ? answers[i].svg : draw(shown[i], at));
  });
  if (strips.size) {
    const svg = drawStrip(sessions, demo ? demoUsage() : usage.get());
    for (const [context, k] of strips) {
      if (svg === k.last) continue;
      k.last = svg;
      send({ event: "setFeedback", context, payload: { strip: `data:image/svg+xml;charset=utf8,${encodeURIComponent(svg)}` } });
    }
  }
  const sum = summarize(sessions);
  for (const k of all) if (k.alert) { k.session = sum.target; paint(k, drawAlert(sum, at)); }
}

ws.onopen = () => { requests.listen(); send({ event: arg("-registerEvent"), uuid: arg("-pluginUUID") }); };
ws.onclose = () => process.exit(0);
ws.onmessage = ({ data }) => {
  const m = JSON.parse(data);
  if (m.event === "willAppear" && m.action === SUMMARY) {
    send({ event: "setFeedbackLayout", context: m.context, payload: { layout: "layouts/summary.json" } });
    strips.set(m.context, {});
    render();
  } else if (m.event === "willAppear" && m.action === SOUND) {
    mutes.set(m.context, { context: m.context });
    render(false);
  } else if (m.event === "willAppear" && m.payload.coordinates) {
    const { row, column } = m.payload.coordinates;
    keys.set(m.context, { context: m.context, order: row * 100 + column, alert: m.action === ALERT });
    render();
  } else if (m.event === "willDisappear") { keys.delete(m.context); strips.delete(m.context); mutes.delete(m.context); presses.drop(m.context); }
  else if (m.event === "keyDown" && mutes.has(m.context)) { sounds.toggle(); render(false); }
  else if (m.event === "keyDown") {
    const k = keys.get(m.context);
    if (k) presses.down(m.context, { session: k.session, alert: k.alert, answer: k.answer && { ...k.answer, down: Date.now() } });
  } else if (m.event === "keyUp") presses.up(m.context);
};
setInterval(() => { frame++; render(frame % 4 === 0); }, 250);
