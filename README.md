# MessageManager (Vencord Userplugin)

A Discrub-inspired Discord message manager built natively as a self-contained **Vencord** userplugin (`messageManager/`), featuring strict anti-ban rate-limit safety, persistent background jobs, 4-layer closed-DM discovery beyond Discord's ~100 open-DM cap, and interactive offline Discord-style HTML/ZIP exports.

## Features

- **One-Click Loading & `@Someone` Filtering**
  - Click **Load All Messages** to scan the full active channel or DM history automatically.
  - Switch the **From:** filter between **Everyone**, **Only Me**, and **`@Someone`** (pick a server/chat member or paste any User ID / `<@mention>`) to fetch messages from just one user without loading everyone else's history.
- **Persistent Background Jobs & Corner Progress Card**
  - Loading, Mass Delete, Bulk Edit, Closed-DM discovery, and All-DM exports continue running when you close the modal so you can freely switch DMs and keep chatting.
  - Right-click any DM, Group DM, or channel for **"Purge My Messages (Background)"**, or `Shift+Click` the Chat Bar button to start immediately with a live Pause / Resume / Stop corner widget.
- **Safe Rate-Limited Mass Deletion (Purge)**
  - **Safe default cadence: 1 message per 1,500 ms** (`1.5s`), plus a hard `1,000 ms` floor so deletions cannot fire at unsafe speeds.
  - **Randomized delay jitter** (`0–350 ms` by default) to avoid uniform request timing.
  - **Automatic HTTP 429 backoff** reading Discord's `retry_after` with safety buffer and exponential backoff, plus HTTP `202` search index warm-up handling.
  - **Periodic rest breaks** (default `30s` pause every `100` operations, with live countdown & *Skip Break*).
  - Presets: **Safe Standard (1.5s)**, **Slower (2.5s)**, **Ultra-Safe (5.0s)**, or custom settings.
  - Extras: **Only my messages** safety guard, **Attachments only**, **Edit before delete**, **Dry Run** simulation mode, and live **Pause / Resume / Cancel**.
- **Instant Client-Side Refinement & Bulk Edit**
  - Filter loaded messages offline with plain text, **Regex**, case sensitivity, and **Unicode font normalization** (matches stylized mathematical bold/italic/script/fullwidth text).
  - Bulk Edit supports *Find & Replace* (literal or regex), *Overwrite Content*, *Add Prefix / Suffix*, and *Redact Characters* with a live Before/After preview and Discord's 2,000-character guard.
- **Read All DMs & Export Everything Into One Big Discord-Style HTML or ZIP**
  - **Read All DMs Here** or export into **One Big File** (`.html`, `.txt`, `.json`, `.csv`) or a **ZIP Archive** with per-channel transcripts and bundled offline media.
  - Embeds **images, `<video>` clips, and Discord `<audio>` voice messages** for offline viewing.
  - Interactive offline Discord-style HTML viewer (shared by both single-chat and multi-chat exports) with 4 themes (`dark`, `midnight`, `light`, `sepia`), `cozy`/`compact` density, Arabic/RTL bidi typography, lazy indexing and chunked rendering for 256k+ messages, paginated sidebar sorting/favorites, **"All Chats Combined"** view, resolved reply previews with curved spine & jump-to-message, safe Markdown & click-to-reveal spoilers, custom 32-bar voice/audio player (`1×–2×` speed & scrubbing), gallery lightbox with zoom & keyboard nav, 4-tab Info/Media/Files/Saved drawer, `Ctrl+K` quick switcher, `<mark>` search stepping, and `← Back to Search`.
- **4-Layer Closed-DM Discovery (Beyond Discord's ~100 Open-DM Cap)**
  - **Local Flux Store Scan:** merges open and cached DMs across `ChannelStore`, `PrivateChannelSortStore`, `MessageRequestStore`, `RelationshipStore`, and `UserAffinitiesStore`.
  - **Read-Only Background Scanner (`Find Closed DMs`):** checks uncached `ReadStateStore` non-guild channels (`GET /channels/{id}`), friend/blocked/affinity lookups (`GET /users/@me/dms/{userId}`), and sweeps your account timeline via `POST /users/@me/messages/search/tabs` (`Fast`, `Deep`, and `Exhaustive` depths) while aborting immediately on verification/CAPTCHA prompts.
  - **Discord Data Package DM-ID Importer:** extracts all historical DM & Group DM channel IDs in-browser from `messages/index.json` or a full `.zip` (skipping huge message files) so **Export All DMs** can fetch both sides and media live via the API.
  - **Manual Bulk Add by ID:** paste User IDs, `@mentions`, or closed DM Channel IDs to resolve and persist them in local storage.
- **Analytics & Offline Discord Data Package Viewer**
  - KPI cards, top authors, top channels, hourly/weekday UTC activity histograms, monthly counts, top words, and top mentions.
  - Drag-and-drop your official Discord Data Package `.zip` (modern `messages.json` and legacy `messages.csv`) to inspect and export offline.
- **Native Vencord Entry Points**
  - Chat Bar button (`Click` to open, `Shift+Click` for quick background purge on the active chat).
  - Context menus on Channels, Group DMs, Servers, Users, and Messages (*Manage Messages by Author*).
  - `/messagemanager` built-in slash command.

---

## Installation (Vencord & Vesktop)

Vencord userplugins are compiled from a Vencord source checkout under `src/userplugins/`.

1. **Clone Vencord & install dependencies** (Node >= 22 and `pnpm`):
   ```bash
   git clone https://github.com/Vendicated/Vencord.git
   cd Vencord
   pnpm install
   ```
2. **Copy `messageManager/`** into `src/userplugins/messageManager` *(copy rather than symlinking outside the repo so Vencord's esbuild resolves `@webpack/common` and `fflate` cleanly)*:
   ```bash
   mkdir -p src/userplugins
   cp -r /path/to/messageManager src/userplugins/messageManager
   ```
3. **Build Vencord**:
   ```bash
   pnpm build
   ```
4. **Use in Desktop Discord or Vesktop**:
   - **Discord Desktop:** run `pnpm inject` and pick your Discord installation.
   - **Vesktop:** open **Settings -> Vesktop Settings -> Vencord Location**, select your built `Vencord/dist` directory, enable **MessageManager** under **User Settings -> Vencord -> Plugins**, and restart Vesktop.

---

## Development & Testing

Pure modules under [`messageManager/utils/`](messageManager/utils/) are decoupled from Discord/Vencord runtime globals and covered by **37 unit tests across 8 suites** in [`tests/`](tests/).

With a Vencord checkout providing `fflate` and `tsx` dependencies:

```bash
NODE_PATH="/path/to/Vencord/node_modules" /path/to/Vencord/node_modules/.bin/tsx --test tests/*.test.ts
```
