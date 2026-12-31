import assert from "node:assert/strict";
import { test } from "node:test";
import { answerKeys, flow } from "../io.github.ravipiplani.session-deck.sdPlugin/bin/answer.js";
import { Requests, buttons, toolName } from "../io.github.ravipiplani.session-deck.sdPlugin/bin/requests.js";

const bash = { hook_event_name: "PermissionRequest", session_id: "s1", tool_name: "Bash", tool_input: { command: "ls" } };

async function start(t) {
  const requests = new Requests();
  requests.listen(0);
  await new Promise((r) => requests.server.once("listening", r));
  t.after(() => { requests.server.closeAllConnections(); requests.server.close(); });
  const url = `http://127.0.0.1:${requests.server.address().port}/permission`;
  const post = (body, headers = {}) => fetch(url, { method: "POST", body: JSON.stringify(body), headers });
  const arrived = async () => { while (!requests.list.length) await new Promise((r) => setTimeout(r, 5)); return requests.list[0]; };
  return { requests, post, arrived };
}
const waiting = (changed = 1) => [{ id: "s1", state: "attention", changed }];

test("sends back the decision that was pressed", async (t) => {
  const { requests, post, arrived } = await start(t);
  const reply = post(bash);
  const req = await arrived();
  assert.equal(requests.forSession({ id: "s1" }), req);
  assert.equal(requests.answer(req.id, { behavior: "deny" }), true);
  assert.deepEqual((await (await reply).json()).hookSpecificOutput, { hookEventName: "PermissionRequest", decision: { behavior: "deny" } });
  assert.equal(requests.answer(req.id, { behavior: "allow" }), false, "a request is answered once");
});

test("lets go without a decision when the prompt is answered elsewhere", async (t) => {
  const { requests, post, arrived } = await start(t);
  const reply = post(bash);
  await arrived();
  requests.sync(waiting());
  assert.equal(requests.list.length, 1);
  requests.sync([{ id: "s1", state: "working", changed: 2 }]);
  assert.equal(await (await reply).text(), "");
});

test("lets go when the session moves on to a newer prompt, or never shows as waiting", async (t) => {
  const { requests, post, arrived } = await start(t);
  let reply = post(bash);
  await arrived();
  requests.sync(waiting(1));
  requests.sync(waiting(2));
  assert.equal(await (await reply).text(), "");
  reply = post(bash);
  await arrived();
  requests.sync([], Date.now() + 1000);
  assert.equal(requests.list.length, 1);
  requests.sync([], Date.now() + 6000);
  assert.equal(await (await reply).text(), "");
});

test("refuses web pages and ignores anything that isn't a permission request", async (t) => {
  const { requests, post } = await start(t);
  assert.equal((await post(bash, { origin: "https://example.com" })).status, 403);
  assert.equal((await post({ ...bash, hook_event_name: "Stop" })).status, 200);
  assert.equal(requests.list.length, 0);
});

const request = (tool, input = {}, suggestions = []) => ({ tool, input, suggestions });

test("Always only appears with a rule Claude suggested, and never changes the permission mode", () => {
  const rule = { type: "addRules", behavior: "allow", rules: [{ toolName: "Bash", ruleContent: "ls" }] };
  const labels = (r) => buttons(r).choices.map((c) => c.label);
  assert.deepEqual(labels(request("Bash", {}, [{ type: "setMode", mode: "acceptEdits" }])), ["Allow", "Deny"]);
  const view = buttons(request("Bash", { command: "ls" }, [rule, { type: "setMode", mode: "acceptEdits" }]));
  assert.deepEqual(view.choices.map((c) => c.label), ["Allow", "Always", "Deny"]);
  assert.deepEqual(view.choices[1].decision.updatedPermissions, [rule]);
  assert.equal(view.choices[1].note, "ls");
});

test("questions are asked one at a time and sent together", () => {
  const q = (question, ...labels) => ({ question, options: labels.map((label) => ({ label })) });
  const req = request("AskUserQuestion", { questions: [q("Which?", "A", "B"), q("When?", "Now", "Later")] });
  const second = buttons(req, buttons(req).choices[1].answers);
  assert.equal(second.body, "When?");
  assert.deepEqual(second.choices[0].decision.updatedInput.answers, { "Which?": "B", "When?": "Now" });
  req.input.questions[1].multiSelect = true;
  assert.equal(buttons(req), null);
});

test("plans can be approved or sent back", () => {
  const { choices } = buttons(request("ExitPlanMode", { plan: "Do it" }));
  assert.deepEqual(choices.map((c) => c.decision.behavior), ["allow", "deny"]);
  assert.deepEqual(choices[0].decision.updatedInput, { plan: "Do it" });
});

test("answer keys always show what is being asked, with Back last", () => {
  const view = buttons(request("Bash", { command: "rm -rf build" }));
  const keys = answerKeys(view, "Session", 8);
  assert.equal(keys.length, 8);
  assert.equal(keys.at(-1).back, true);
  assert.ok(keys.some((k) => !k.choice && k.svg.includes("rm -rf")));
  assert.equal(answerKeys(view, "Session", 3), null);
});

test("long text is cut visibly and hidden characters are shown", () => {
  assert.ok(flow("word ".repeat(50), 17, 126, 5).at(-1).endsWith("…"));
  assert.ok(flow("a\u202Eb", 17, 126, 1)[0].includes("\uFFFD"));
  assert.equal(toolName("mcp__server__do_thing"), "do thing");
});
