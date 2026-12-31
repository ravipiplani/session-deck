// Receives Claude's approval prompts through its PermissionRequest hook and sends back the button you press.
// Claude shows its own prompt at the same time; whichever is answered first counts.
// Nothing here ever answers by itself: letting go of a request sends an empty reply, which leaves the prompt as it was.
import http from "node:http";

export const PORT = Number(process.env.SESSION_DECK_PORT) || 47831; // the hook in the README uses 47831
const UNCONFIRMED = 5000; // a request whose session never shows as waiting is let go, so unattended runs don't hang
const MAX = 4 * 1024 * 1024;

export class Requests {
  constructor({ onChange = () => {}, log = () => {} } = {}) {
    this.onChange = onChange; this.log = log;
    this.list = []; this.next = 1;
    this.server = http.createServer((q, r) => this.receive(q, r));
    this.server.requestTimeout = 0;
    this.server.on("error", (e) => log(`approvals off: ${e.message}`));
  }
  listen(port = PORT) { this.server.listen(port, "127.0.0.1"); return this; }

  receive(q, r) {
    // Claude never sends an Origin; a web page always does. Pages must not be able to put prompts on the deck.
    const host = (q.headers.host || "").replace(/:\d+$/, "");
    if (q.method !== "POST" || q.url !== "/permission" || q.headers.origin || host !== "127.0.0.1") { r.writeHead(403).end(); return; }
    let body = "", size = 0;
    q.setEncoding("utf8");
    q.on("data", (c) => { size += c.length; if (size > MAX) q.destroy(); else body += c; });
    q.on("end", () => {
      let d;
      try { d = JSON.parse(body); } catch { /* handled below */ }
      if (d?.hook_event_name !== "PermissionRequest" || !d.session_id || !d.tool_name) { r.writeHead(200).end(); return; }
      const req = { id: this.next++, session: d.session_id, tool: d.tool_name, input: d.tool_input || {}, suggestions: d.permission_suggestions || [], at: Date.now(), res: r };
      this.list.push(req);
      r.on("close", () => this.remove(req));
      this.onChange();
    });
  }
  remove(req) {
    const i = this.list.indexOf(req);
    if (i >= 0) { this.list.splice(i, 1); this.onChange(); }
  }
  release(req) { req.res.writeHead(200).end(); this.remove(req); }

  // Claude doesn't say when a prompt was answered on the Mac, but the session stops waiting (or waits for something newer).
  sync(sessions, now = Date.now()) {
    for (const req of [...this.list]) {
      const s = sessions.find((x) => x.id === req.session && x.state === "attention");
      if (s) {
        req.stamp ??= s.changed;
        if (req.stamp !== s.changed) this.release(req);
      } else if (req.stamp || now - req.at > UNCONFIRMED) this.release(req);
    }
  }
  forSession(s) { return s && this.list.find((r) => r.session === s.id); }
  byId(id) { return this.list.find((r) => r.id === id); }

  answer(id, decision) {
    const req = this.byId(id);
    if (!req) return false;
    req.res.writeHead(200, { "content-type": "application/json" });
    req.res.end(JSON.stringify({ hookSpecificOutput: { hookEventName: "PermissionRequest", decision } }));
    this.remove(req);
    return true;
  }
}

// Rules Claude itself suggests for "don't ask again". Changes of permission mode are left to the Mac.
export const alwaysRules = (req) => req.suggestions.filter((s) => (s.type === "addRules" && s.behavior === "allow") || s.type === "addDirectories");

const ruleText = (rules) => rules.flatMap((s) => (s.type === "addRules" ? s.rules.map((r) => r.ruleContent || `all ${toolName(r.toolName)}`) : s.directories.map((d) => d.split("/").pop()))).join(", ");

export function toolName(t) {
  const m = /^mcp__.+?__(.+)$/.exec(t);
  return (m ? m[1] : t).replace(/_/g, " ");
}

function subject({ tool, input }) {
  if (tool === "ExitPlanMode") return input.plan || "Plan ready";
  const main = input.command ?? input.file_path ?? input.notebook_path ?? input.url ?? input.query ?? input.path;
  return typeof main === "string" ? main : JSON.stringify(input);
}

// What the keys show for one request: up to four buttons, a heading and the text being asked about.
export function buttons(req, answers = {}) {
  if (req.tool === "AskUserQuestion") {
    const qs = Array.isArray(req.input.questions) ? req.input.questions : [];
    const q = qs.find((x) => !(x.question in answers));
    // Picking several options, or more than fit, is easier on the Mac.
    if (!q || qs.some((x) => x.multiSelect || !x.options?.length || x.options.length > 4)) return null;
    return {
      title: qs.length > 1 ? `Question ${qs.indexOf(q) + 1}/${qs.length}` : "Question", body: q.question,
      choices: q.options.map((o) => {
        const all = { ...answers, [q.question]: o.label };
        const last = qs.every((x) => x.question in all);
        return { style: "option", label: o.label, ...(last ? { decision: { behavior: "allow", updatedInput: { ...req.input, answers: all } } } : { answers: all }) };
      }),
    };
  }
  if (req.tool === "ExitPlanMode") {
    return {
      title: "Plan", body: subject(req),
      choices: [
        { style: "allow", label: "Approve", decision: { behavior: "allow", updatedInput: req.input } },
        { style: "deny", label: "Keep planning", decision: { behavior: "deny", message: "The user wants to keep planning." } },
      ],
    };
  }
  const rules = alwaysRules(req);
  return {
    title: toolName(req.tool), body: subject(req),
    choices: [
      { style: "allow", label: "Allow", decision: { behavior: "allow" } },
      ...(rules.length ? [{ style: "always", label: "Always", note: ruleText(rules), decision: { behavior: "allow", updatedPermissions: rules } }] : []),
      { style: "deny", label: "Deny", decision: { behavior: "deny", message: "The user denied this." } },
    ],
  };
}
