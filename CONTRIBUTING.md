# Contributing

## Set up

You need macOS, Node.js 24 and the Stream Deck app.

```bash
npm ci
npm test
npx streamdeck link io.github.ravipiplani.session-deck.sdPlugin
```

`link` makes the Stream Deck app run the plugin from your copy. After a change, run `npx streamdeck restart io.github.ravipiplani.session-deck`.

The plugin has no runtime dependencies and no build step for its code: `bin/` is what runs. Please keep it that way. `npm run build` puts an installer in `dist/`.

| File in `bin/` | What it does |
|---|---|
| `plugin.js` | Talks to the Stream Deck app |
| `sessions.js`, `activity.js`, `desktop.js` | Work out each session's state |
| `requests.js`, `answer.js` | Receive approval prompts and draw the answer buttons |
| `open.js`, `conductor.js` | Open a session in its app |
| `theme.js`, `strip.js` | Draw keys and the Neo's small screen |
| `sounds.js`, `press.js`, `demo.js` | Sounds, long presses, and made-up sessions for photos |

The tests never touch your real sessions. `test/plugin.test.js` runs the whole plugin against a pretend Stream Deck.

For photos or design work, `touch ~/.claude-deck-demo` shows made-up sessions for two hours. Delete the file to go back.

## Pull requests

1. Work on a branch and open a pull request to `main`.
2. Start the title with a type. It becomes the commit message and decides the next version:

   | Title | Example | Next version |
   |---|---|---|
   | `fix:` | `fix: clear buttons after a restart` | 1.0.**1** |
   | `feat:` | `feat: support iTerm tabs` | 1.**1**.0 |
   | Any type with `!` | `feat!: change the hook address` | **2**.0.0 |
   | `docs:` `test:` `refactor:` `perf:` `build:` `ci:` `chore:` | `docs: explain the hook` | No release on its own |

3. CI must pass. Pull requests are squashed when merged.

Anything that touches approvals needs extra care: the plugin must never answer a prompt without a key press, and the keys must always show what is being approved.

## Releases

Each merge to `main` updates a pull request titled `chore(main): release x.y.z`, with the changelog. GitHub holds CI on that pull request until a maintainer chooses **Approve workflows to run**. Once it passes and the maintainer merges it, GitHub tags the version, publishes a release and attaches the installer. Nobody edits version numbers by hand.
