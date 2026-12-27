# MessageManager

**Bulk-delete, edit and export your Discord messages without leaving Discord.**

A [Vencord](https://github.com/Vendicated/Vencord) / [Vesktop](https://github.com/Vencord/Vesktop) userplugin inspired by Discrub. Jobs run in the background, so you can keep chatting while it works.

> [!WARNING]
> **Use this at your own risk.** Automating a user account can break Discord's Terms of Service and may get your account limited or banned. The pacing below lowers that risk; it does not remove it. Deleted messages cannot be recovered, so export first and try **Dry Run**.

[Install](#install) · [Features](#features) · [Delete speeds](#delete-speeds) · [How it works](#how-it-works)

## Features

**Delete and edit**
- Purge your messages from a DM, group DM, channel or server, with pause, resume and stop.
- Filter by author, text, regex or attachments before you act.
- Simulate a purge with **Dry Run**, or overwrite messages before deleting them.
- Bulk edit with find and replace, overwrite, prefix/suffix or redact, with a before/after preview.

**Export**
- Save one chat or all your DMs as HTML, JSON, CSV or TXT, or as a ZIP with media.
- Browse HTML exports in a Discord-style viewer with search, themes, a media gallery and a voice message player.

**Find and analyze**
- Find closed DMs that Discord no longer lists.
- Open your official Discord Data Package `.zip` and search it locally.
- See top authors, channels and words, plus activity by hour, weekday and month.

## Install

Userplugins need a Vencord build from source. You need Git, Node.js 22 or newer, and [pnpm](https://pnpm.io/installation).

1. Get Vencord and this plugin:

   ```bash
   git clone https://github.com/Vendicated/Vencord.git
   git clone https://github.com/Omar-Ayman-Ali/vencord-message-manager.git
   mkdir -p Vencord/src/userplugins
   cp -r vencord-message-manager/messageManager Vencord/src/userplugins/
   ```

   Copy the folder instead of symlinking it, or Vencord's imports may not resolve.

2. Build Vencord:

   ```bash
   cd Vencord
   pnpm install
   pnpm build
   ```

3. Load your build:
   - **Vesktop:** go to **Settings → Vesktop Settings → Developer Options → Vencord Location** and select the `Vencord/dist` folder.
   - **Discord desktop:** run `pnpm inject` and pick your Discord installation.

4. Restart the app and enable **MessageManager** in **Settings → Vencord → Plugins**.

To update, pull both repositories, copy the folder again and rebuild.

## Open it

| Where | What it does |
| --- | --- |
| Chat bar button | Opens MessageManager for the current chat |
| `Shift` + click or right-click the button | Starts a background purge of your messages, after a confirmation |
| Right-click a channel, DM, server, user or message | Opens it already filtered to that target |
| `/messagemanager` | Opens it, with optional `query` and `author` |

You can turn the confirmation off with `confirmBeforeMassAction`. Leave it on unless you are sure.

## Delete speeds

| Preset | Delay per message | Random extra delay | Rest break |
| --- | --- | --- | --- |
| Fast | 1.0s | up to 120 ms | None |
| **Safe (default)** | **1.5s** | **up to 200 ms** | **15s every 150 messages** |
| Slower | 2.5s | up to 350 ms | 30s every 80 messages |
| Ultra-Safe | 5.0s | up to 750 ms | 45s every 50 messages |

You can set custom values, but never a delay under 1 second. When Discord returns a rate limit, the plugin waits for the time Discord asks for, then retries.

## How it works

<details>
<summary>How closed DMs are found</summary>

1. **Local data:** reads DMs that your Discord client already has cached.
2. **Background scan:** checks known channels and friends, then searches your message timeline. It stops if Discord asks for a CAPTCHA or verification.
3. **Data Package:** reads historical DM IDs from `messages/index.json` or the full `.zip`.
4. **Manual IDs:** resolves user or channel IDs that you paste. If a user ID can't be found by lookup, this may open a DM with that user, up to 8 per batch.

</details>

<details>
<summary>Run the tests</summary>

The tests cover the logic that doesn't depend on Discord. They use the dependencies of a Vencord checkout:

```bash
NODE_PATH="/path/to/Vencord/node_modules" /path/to/Vencord/node_modules/.bin/tsx --test tests/*.test.ts
```

</details>

## Related plugins

- [DMArchive](https://github.com/Omar-Ayman-Ali/vesktop-dm-archive): find and browse closed DMs
- [FastSearch](https://github.com/Omar-Ayman-Ali/vesktop-fast-search): faster message search with filters

## Feedback

Found a bug or missing something? [Open an issue](https://github.com/Omar-Ayman-Ali/vencord-message-manager/issues).

## License

GPL-3.0-or-later. See [LICENSE](LICENSE). Not affiliated with Discord, Vencord or Discrub.
