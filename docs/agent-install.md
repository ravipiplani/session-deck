# Installing Session Deck for someone

These steps are for a coding agent, such as Claude Code, that was asked to install Session Deck. People can follow them too.

Work on the person's own Mac. Ask before you change their settings, change nothing that isn't listed here, and stop and explain if a step fails. If a permission is refused, don't look for a way around it: tell the person what you were about to do, so they can allow it or do it themselves.

## 1. Check the Mac

```bash
sw_vers -productVersion
defaults read "/Applications/Elgato Stream Deck.app/Contents/Info" CFBundleShortVersionString
claude --version
```

It needs macOS 13 or later, Stream Deck 7.6 or later, and Claude Code. If the Stream Deck app is missing or too old, ask the person to get it from <https://www.elgato.com/downloads>, then carry on.

If `claude` isn't found, Claude Code may still be running inside the Claude desktop app or Conductor. Ask whether they use one of those, rather than installing it.

## 2. Install the plugin

Check which version is installed, if any, and which is the latest:

```bash
grep '"Version": "[0-9]*\.' "$HOME/Library/Application Support/com.elgato.StreamDeck/Plugins/io.github.ravipiplani.session-deck.sdPlugin/manifest.json"
curl -fsSLI -o /dev/null -w '%{url_effective}\n' https://github.com/ravipiplani/session-deck/releases/latest
```

- **Nothing is installed:** install it, as below.
- **The latest version is installed:** go to step 3.
- **An older version is installed:** ask whether to update it. If they say no, go to step 3.

To install or update, run this as a single command:

```bash
dir=$(mktemp -d) &&
curl -fL -o "$dir/session-deck.streamDeckPlugin" https://github.com/ravipiplani/session-deck/releases/latest/download/io.github.ravipiplani.session-deck.streamDeckPlugin &&
open "$dir/session-deck.streamDeckPlugin"
```

The Stream Deck app may ask the person to confirm. Tell them to choose **Install**, then run the `grep` command above again until it prints the latest version. If it hasn't after about a minute, ask them what the Stream Deck app shows. Don't keep reopening the file.

If the download fails, check <https://github.com/ravipiplani/session-deck/releases>. A new release can take a while to get its installer. Don't download it from anywhere else.

## 3. Turn on the answer buttons

This step is optional. Explain it and ask first: it sends Claude Code's approval prompts to the plugin on this Mac (`127.0.0.1`), so the person can answer them from the keys. The normal prompt still appears, and nothing is approved without a key press.

If they agree:

1. Read `~/.claude/settings.json`. If it doesn't exist, start from `{}` and skip the backup. If it isn't valid JSON, stop and tell them.
2. If a `PermissionRequest` hook already uses `http://127.0.0.1:47831/permission`, don't add another. Go to item 5.
3. Copy the file to `~/.claude/settings.json.before-session-deck`. If that copy already exists, add the date and time to the new name instead of replacing it.
4. Add this as another item in the `hooks.PermissionRequest` list, creating `hooks` or the list if needed. Keep every other setting and hook exactly as it is.

   ```json
   {
     "hooks": [
       { "type": "http", "url": "http://127.0.0.1:47831/permission", "timeout": 43200 }
     ]
   }
   ```

5. Only if the file has an `allowedHttpHookUrls` list: Claude Code runs an HTTP hook only when its address matches an entry there. If none matches, tell them, and add `http://127.0.0.1:47831/permission` to the list if they agree.
6. Read the file again. Check that it is valid JSON and differs from the original only by what you added.

## 4. Help them place the keys

The plugin does nothing until its actions are on the deck. Unless you have a tool that controls the Stream Deck app and they want you to use it, ask them to do this in the app:

1. Find **Session Deck** in the list of actions on the right.
2. Drag **Session** onto as many keys as they like. The answer buttons need at least five on one page, and eight works best.
3. Drag **Alert** and **Sound** wherever they want them. On a Stream Deck Neo, **Summary** goes on the small screen.

## 5. Check that it works

Once a key is placed, check that the plugin is listening:

```bash
lsof -nP -iTCP:47831 -sTCP:LISTEN
```

This should show one `node` process. Check that it is Session Deck, using its process ID:

```bash
ps -o command= -p PROCESS_ID
```

The path should contain `io.github.ravipiplani.session-deck`. If nothing is listening, ask them to restart the Stream Deck app and check again. If it's another program, tell them: the answer buttons can't work while it uses that port.

## 6. Finish

Tell them:

- what you installed and changed, and where the backup is
- anything still left for them to do, such as placing keys

If they turned on the answer buttons, also tell them to restart any open Claude Code sessions, and how to try it: ask Claude for something that needs approval. That session's key flashes red. Hold it for about a second and the buttons appear.

## Undo

Take what you added in step 3 out of `~/.claude/settings.json`, including the address in `allowedHttpHookUrls` if you added it, and restart open Claude Code sessions. The backup shows how the file looked before, but don't copy it back over newer changes. Then uninstall Session Deck in the Stream Deck app's plugin settings.
