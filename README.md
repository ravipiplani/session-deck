# Session Deck

[![CI](https://github.com/ravipiplani/session-deck/actions/workflows/ci.yml/badge.svg)](https://github.com/ravipiplani/session-deck/actions/workflows/ci.yml)

A Stream Deck plugin for [Claude Code](https://code.claude.com). See what each session is doing, get told when one needs you, and answer it from the keys.

![Sessions on the left, answer buttons on the right, and the Neo's small screen below](docs/preview.png)

> Unofficial. Not made or endorsed by Anthropic, Elgato or Conductor.

## What it does

- **Session keys** show which sessions are working, done, stuck or waiting for you, and for how long.
- **Flashing red** means a session needs you. Hold the key to open it and get **Allow**, **Always**, **Deny**, or the answers to its question.
- **An alert key** sums up everything on one key, for your main page.
- **Sounds** play when a session needs you, and when one that ran for over a minute finishes. A key turns them off.
- **The Stream Deck Neo's small screen** shows sessions, the time, and how much of your Claude limits you've used.

| | Press | Hold |
|---|---|---|
| Session, waiting for you | Open it | Open it and show the answer buttons |
| Session, done | Open it | Clear it without opening |
| Any other session | Open it | |
| Alert | Open the session that needs you | The same if one is waiting, otherwise clear all finished ones |
| Sound | Turn sounds on or off | |

## Install

You need macOS 13 or later, Stream Deck 7.6 or later, and Claude Code.

### Let Claude do it

Paste this into a Claude Code session on your Mac:

```text
Install Session Deck, a Stream Deck plugin for Claude Code, on this Mac.
Download the instructions with curl and read all of them before you start:
https://raw.githubusercontent.com/ravipiplani/session-deck/main/docs/agent-install.md
Follow them step by step, and ask me before you change any settings.
```

Claude installs the plugin, offers to turn on the answer buttons, and tells you how to place the keys. You can [read the instructions](docs/agent-install.md) it follows first.

### Do it yourself

1. Download `io.github.ravipiplani.session-deck.streamDeckPlugin` from the [latest release](https://github.com/ravipiplani/session-deck/releases/latest) and open it.
2. In the Stream Deck app, find **Session Deck** in the list of actions. Drag **Session** onto as many keys as you like: each key shows one session. Add **Alert** and **Sound** wherever you want them.
3. For the answer buttons, add this to `~/.claude/settings.json`. If you already have a `hooks` section, add `PermissionRequest` inside it.

   ```json
   {
     "hooks": {
       "PermissionRequest": [
         {
           "hooks": [
             { "type": "http", "url": "http://127.0.0.1:47831/permission", "timeout": 43200 }
           ]
         }
       ]
     }
   }
   ```

   Restart any open sessions so they pick it up. Everything except the answer buttons works without this step.

The answer buttons need at least five Session keys on the same page, and look best with eight.

## Good to know

- Claude's own prompt stays on your Mac. Whichever you answer first counts.
- If Stream Deck isn't running, prompts work as usual.
- Long commands are cut off with "…" on the keys. Read those on your Mac before you allow them.
- Some prompts can only be answered on your Mac: cards drawn by the Claude app (such as computer access), questions where you can pick several answers, and network access for sandboxed commands.
- Sessions that run with nobody to ask may pause for about 5 seconds before a blocked action is refused.
- Pressing a key opens the exact session in the Claude app, Conductor and Terminal. In other apps it brings the app forward.

## Privacy and safety

Session Deck sends nothing over the internet and has no analytics. It reads these files on your Mac:

| File | Why |
|---|---|
| `~/.claude/sessions/` | Which sessions exist and what they're doing |
| `~/.claude/projects/` | When a session was last active, and whether an access card is open |
| `~/.claude.json` | Your last known Claude usage |
| The Claude app's session list | Whether a finished session was archived |
| Conductor's database (read only) | Which chat to open |

Approval requests arrive on port 47831, which only your own Mac can reach. Requests from web pages are refused. The plugin never decides anything itself: it only passes on the button you press, and ignores presses in the first half second after the buttons appear.

## If it stops working

Most of this relies on files and links that Claude Code, the Claude app and Conductor don't document, so an update to any of them can break something. Please [open an issue](https://github.com/ravipiplani/session-deck/issues/new/choose).

## Contributing

Bug reports, ideas and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
