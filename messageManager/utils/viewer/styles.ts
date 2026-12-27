/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

const VIEWER_CSS = String.raw`
/* ==========================================================================
   Discord Archive Viewer — Theme Tokens & Base
   Zero external requests. Offline-first. Full Arabic/RTL bidi support.
   ========================================================================== */

:root,
html[data-theme="dark"] {
  color-scheme: dark;

  --bg-app: #141519;
  --bg-sidebar: #16171b;
  --bg-feed: #1e2025;
  --bg-topbar: rgba(24, 25, 30, 0.90);
  --bg-drawer: #191a1f;
  --bg-surface: #25272e;
  --bg-surface-2: #2d3039;
  --bg-surface-3: #363a45;
  --bg-elevated: #23252c;
  --bg-hover: rgba(255, 255, 255, 0.05);
  --bg-active: rgba(104, 117, 245, 0.16);
  --bg-msg-hover: rgba(255, 255, 255, 0.028);
  --bg-overlay: rgba(8, 9, 12, 0.72);
  --bg-lightbox: rgba(7, 8, 11, 0.94);

  --border-subtle: rgba(255, 255, 255, 0.06);
  --border: rgba(255, 255, 255, 0.10);
  --border-strong: rgba(255, 255, 255, 0.18);

  --text: #dcdee5;
  --text-strong: #f3f4f8;
  --text-muted: #9fa4b3;
  --text-faint: #767c8e;
  --text-inverse: #ffffff;

  --accent: #6875f5;
  --accent-hover: #7b87f7;
  --accent-soft: rgba(104, 117, 245, 0.16);
  --accent-border: rgba(104, 117, 245, 0.42);
  --link: #6cb6ff;

  --star: #f0b429;
  --star-soft: rgba(240, 180, 41, 0.14);
  --pin: #38bdf8;
  --pin-soft: rgba(56, 189, 248, 0.12);
  --danger: #f26b6b;
  --success: #3fb97a;

  --code-bg: #14161b;
  --code-head-bg: #1b1d24;
  --quote-bar: #4f5565;
  --spoiler-bg: #111216;

  --hit-bg: rgba(240, 180, 41, 0.28);
  --hit-text: #fff3c4;
  --hit-active-bg: rgba(240, 180, 41, 0.56);
  --match-row-bg: rgba(104, 117, 245, 0.07);
  --match-active-bg: rgba(240, 180, 41, 0.13);
  --jump-flash-start: rgba(104, 117, 245, 0.30);
  --jump-flash-mid: rgba(104, 117, 245, 0.12);

  --scroll-thumb: rgba(255, 255, 255, 0.14);
  --scroll-thumb-hover: rgba(255, 255, 255, 0.26);

  --shadow-sm: 0 1px 2px rgba(0, 0, 0, 0.32);
  --shadow-md: 0 6px 20px rgba(0, 0, 0, 0.40);
  --shadow-lg: 0 18px 48px rgba(0, 0, 0, 0.56);
  --shadow-float: 0 4px 14px rgba(0, 0, 0, 0.42), 0 0 0 1px var(--border);
}

html[data-theme="midnight"] {
  color-scheme: dark;

  --bg-app: #000000;
  --bg-sidebar: #07080a;
  --bg-feed: #0b0c10;
  --bg-topbar: rgba(7, 8, 10, 0.92);
  --bg-drawer: #07080a;
  --bg-surface: #0e1014;
  --bg-surface-2: #161920;
  --bg-surface-3: #1f232d;
  --bg-elevated: #111319;
  --bg-hover: rgba(255, 255, 255, 0.055);
  --bg-active: rgba(115, 128, 255, 0.16);
  --bg-msg-hover: rgba(255, 255, 255, 0.03);
  --bg-overlay: rgba(0, 0, 0, 0.80);
  --bg-lightbox: rgba(2, 2, 4, 0.96);

  --border-subtle: rgba(255, 255, 255, 0.07);
  --border: rgba(255, 255, 255, 0.11);
  --border-strong: rgba(255, 255, 255, 0.20);

  --text: #d7dae2;
  --text-strong: #f4f6fa;
  --text-muted: #9298a8;
  --text-faint: #676d7d;
  --text-inverse: #ffffff;

  --accent: #7380ff;
  --accent-hover: #8995ff;
  --accent-soft: rgba(115, 128, 255, 0.16);
  --accent-border: rgba(115, 128, 255, 0.44);
  --link: #70bdff;

  --star: #f5b93a;
  --star-soft: rgba(245, 185, 58, 0.15);
  --pin: #38bdf8;
  --pin-soft: rgba(56, 189, 248, 0.13);
  --danger: #f47272;
  --success: #46c382;

  --code-bg: #050608;
  --code-head-bg: #0d0f14;
  --quote-bar: #3d4354;
  --spoiler-bg: #050608;

  --hit-bg: rgba(245, 185, 58, 0.28);
  --hit-text: #fff4c9;
  --hit-active-bg: rgba(245, 185, 58, 0.56);
  --match-row-bg: rgba(115, 128, 255, 0.08);
  --match-active-bg: rgba(245, 185, 58, 0.14);
  --jump-flash-start: rgba(115, 128, 255, 0.34);
  --jump-flash-mid: rgba(115, 128, 255, 0.13);

  --scroll-thumb: rgba(255, 255, 255, 0.13);
  --scroll-thumb-hover: rgba(255, 255, 255, 0.25);

  --shadow-sm: 0 1px 2px rgba(0, 0, 0, 0.55);
  --shadow-md: 0 8px 24px rgba(0, 0, 0, 0.65);
  --shadow-lg: 0 20px 56px rgba(0, 0, 0, 0.80);
  --shadow-float: 0 6px 18px rgba(0, 0, 0, 0.72), 0 0 0 1px var(--border);
}

html[data-theme="light"] {
  color-scheme: light;

  --bg-app: #eceef3;
  --bg-sidebar: #f3f4f7;
  --bg-feed: #ffffff;
  --bg-topbar: rgba(255, 255, 255, 0.92);
  --bg-drawer: #f7f8fa;
  --bg-surface: #f4f5f8;
  --bg-surface-2: #e9ecf2;
  --bg-surface-3: #dde1ea;
  --bg-elevated: #ffffff;
  --bg-hover: rgba(15, 23, 42, 0.045);
  --bg-active: rgba(76, 88, 212, 0.11);
  --bg-msg-hover: rgba(15, 23, 42, 0.028);
  --bg-overlay: rgba(15, 23, 42, 0.44);
  --bg-lightbox: rgba(14, 17, 24, 0.92);

  --border-subtle: rgba(15, 23, 42, 0.07);
  --border: rgba(15, 23, 42, 0.12);
  --border-strong: rgba(15, 23, 42, 0.22);

  --text: #222630;
  --text-strong: #0e1118;
  --text-muted: #525969;
  --text-faint: #6c7486;
  --text-inverse: #ffffff;

  --accent: #4c58d4;
  --accent-hover: #3f4bc0;
  --accent-soft: rgba(76, 88, 212, 0.10);
  --accent-border: rgba(76, 88, 212, 0.34);
  --link: #0b63ce;

  --star: #c27803;
  --star-soft: rgba(217, 119, 6, 0.12);
  --pin: #0369a1;
  --pin-soft: rgba(2, 132, 199, 0.10);
  --danger: #c62828;
  --success: #16794a;

  --code-bg: #f1f3f7;
  --code-head-bg: #e5e8ef;
  --quote-bar: #b8c0d0;
  --spoiler-bg: #222630;

  --hit-bg: rgba(250, 204, 21, 0.42);
  --hit-text: #1c1917;
  --hit-active-bg: rgba(245, 158, 11, 0.62);
  --match-row-bg: rgba(76, 88, 212, 0.055);
  --match-active-bg: rgba(245, 158, 11, 0.13);
  --jump-flash-start: rgba(76, 88, 212, 0.22);
  --jump-flash-mid: rgba(76, 88, 212, 0.08);

  --scroll-thumb: rgba(15, 23, 42, 0.18);
  --scroll-thumb-hover: rgba(15, 23, 42, 0.30);

  --shadow-sm: 0 1px 2px rgba(15, 23, 42, 0.07);
  --shadow-md: 0 8px 24px rgba(15, 23, 42, 0.10);
  --shadow-lg: 0 20px 50px rgba(15, 23, 42, 0.18);
  --shadow-float: 0 4px 12px rgba(15, 23, 42, 0.10), 0 0 0 1px var(--border);
}

html[data-theme="sepia"] {
  color-scheme: light;

  --bg-app: #e4dccd;
  --bg-sidebar: #ece5d8;
  --bg-feed: #f4efe6;
  --bg-topbar: rgba(244, 239, 230, 0.93);
  --bg-drawer: #ede6da;
  --bg-surface: #e8e0d1;
  --bg-surface-2: #dfd6c4;
  --bg-surface-3: #d3c8b3;
  --bg-elevated: #f8f4ec;
  --bg-hover: rgba(66, 46, 26, 0.055);
  --bg-active: rgba(130, 83, 41, 0.13);
  --bg-msg-hover: rgba(66, 46, 26, 0.032);
  --bg-overlay: rgba(44, 32, 20, 0.48);
  --bg-lightbox: rgba(26, 20, 14, 0.93);

  --border-subtle: rgba(66, 46, 26, 0.09);
  --border: rgba(66, 46, 26, 0.15);
  --border-strong: rgba(66, 46, 26, 0.26);

  --text: #2f261d;
  --text-strong: #1c150f;
  --text-muted: #655543;
  --text-faint: #7d6c58;
  --text-inverse: #fdfaf5;

  --accent: #825329;
  --accent-hover: #6d4420;
  --accent-soft: rgba(130, 83, 41, 0.12);
  --accent-border: rgba(130, 83, 41, 0.36);
  --link: #265985;

  --star: #a16207;
  --star-soft: rgba(161, 98, 7, 0.13);
  --pin: #1e5f7c;
  --pin-soft: rgba(30, 95, 124, 0.11);
  --danger: #9e2d2d;
  --success: #2a6a42;

  --code-bg: #ebe3d4;
  --code-head-bg: #dfd5c2;
  --quote-bar: #b2a089;
  --spoiler-bg: #3b3024;

  --hit-bg: rgba(217, 155, 38, 0.32);
  --hit-text: #1c150f;
  --hit-active-bg: rgba(202, 126, 22, 0.50);
  --match-row-bg: rgba(130, 83, 41, 0.06);
  --match-active-bg: rgba(202, 126, 22, 0.14);
  --jump-flash-start: rgba(130, 83, 41, 0.24);
  --jump-flash-mid: rgba(130, 83, 41, 0.09);

  --scroll-thumb: rgba(66, 46, 26, 0.20);
  --scroll-thumb-hover: rgba(66, 46, 26, 0.34);

  --shadow-sm: 0 1px 2px rgba(44, 32, 20, 0.08);
  --shadow-md: 0 8px 24px rgba(44, 32, 20, 0.12);
  --shadow-lg: 0 20px 50px rgba(44, 32, 20, 0.22);
  --shadow-float: 0 4px 12px rgba(44, 32, 20, 0.12), 0 0 0 1px var(--border);
}

html[data-theme="midnight"] .reply-spine {
  color: rgba(255, 255, 255, 0.30);
}

/* Global Metrics & Preferences */
:root {
  --font-sans: "gg sans", "Inter", "IBM Plex Sans Arabic", "Noto Sans Arabic", "Segoe UI", "Noto Sans", system-ui, -apple-system, sans-serif;
  --font-mono: "JetBrains Mono", "Cascadia Code", "SFMono-Regular", ui-monospace, Menlo, Consolas, monospace;

  --font-size: 14px;
  --line-height: 1.54;
  --sidebar-w: 300px;
  --drawer-w: 340px;
  --topbar-h: 56px;
  --feed-max-w: 960px;

  --msg-px: 20px;
  --msg-py: 3px;
  --msg-group-mt: 14px;
  --msg-gutter-w: 44px;
  --avatar-size: 40px;

  --radius-xs: 4px;
  --radius-sm: 6px;
  --radius-md: 10px;
  --radius-lg: 14px;
  --radius-pill: 999px;

  --ease: cubic-bezier(0.2, 0.7, 0.2, 1);
}

html[data-font="13"] { --font-size: 13px; }
html[data-font="14"] { --font-size: 14px; }
html[data-font="15"] { --font-size: 15px; }
html[data-font="16"] { --font-size: 16px; }

html[data-density="compact"] {
  --line-height: 1.42;
  --msg-py: 1.5px;
  --msg-group-mt: 6px;
  --msg-gutter-w: 36px;
  --avatar-size: 30px;
}

/* Reset & Document */
*, *::before, *::after {
  box-sizing: border-box;
}

html, body {
  margin: 0;
  padding: 0;
  height: 100%;
  width: 100%;
  overflow: hidden;
  background: var(--bg-app);
  color: var(--text);
  font-family: var(--font-sans);
  font-size: var(--font-size);
  line-height: var(--line-height);
  -webkit-font-smoothing: antialiased;
  text-rendering: optimizeLegibility;
}

button, input, select, textarea {
  font: inherit;
  color: inherit;
}

button {
  cursor: pointer;
  background: transparent;
  border: 0;
  padding: 0;
}

button:disabled {
  opacity: 0.42;
  cursor: not-allowed;
}

a {
  color: var(--link);
  text-decoration: none;
}

a:hover {
  text-decoration: underline;
}

img, video {
  max-width: 100%;
  display: block;
}

svg {
  flex-shrink: 0;
}

[hidden] {
  display: none !important;
}

:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

/* Custom Subtle Scrollbars */
* {
  scrollbar-width: thin;
  scrollbar-color: var(--scroll-thumb) transparent;
}

*::-webkit-scrollbar {
  width: 8px;
  height: 8px;
}

*::-webkit-scrollbar-track {
  background: transparent;
}

*::-webkit-scrollbar-thumb {
  background: var(--scroll-thumb);
  border-radius: var(--radius-pill);
  border: 2px solid transparent;
  background-clip: content-box;
}

*::-webkit-scrollbar-thumb:hover {
  background: var(--scroll-thumb-hover);
  border: 2px solid transparent;
  background-clip: content-box;
}

/* Bidi & Arabic/RTL Typography */
.msg-text,
.embed-desc,
.reply-snippet,
.chat-name,
.chat-prev,
.tb-title,
.saved-item-text,
.qs-item-name {
  direction: ltr;
  unicode-bidi: plaintext;
  text-align: left;
}

html[data-dir="ltr"] .msg-text,
html[data-dir="ltr"] .embed-desc,
html[data-dir="ltr"] .reply-snippet,
html[data-dir="ltr"] .saved-item-text {
  direction: ltr;
  unicode-bidi: isolate;
  text-align: left;
}

html[data-dir="rtl"] .msg-text,
html[data-dir="rtl"] .embed-desc,
html[data-dir="rtl"] .reply-snippet,
html[data-dir="rtl"] .saved-item-text {
  direction: rtl;
  unicode-bidi: isolate;
  text-align: right;
}

.msg-ts,
.msg-mini-ts,
.md-code-block,
.md-inline-code,
.voice-time,
.msg-handle,
.msg-text a,
.embed-title a,
.att-file-size,
.att-file-dl,
.link-row,
.link-row a,
.match-counter,
.stat-value,
.chat-count,
.chat-date,
.sc-kbd {
  direction: ltr;
  unicode-bidi: isolate;
}

.mobile-only {
  display: none;
}

/* ==========================================================================
   3-Column App Shell
   ========================================================================== */

.app {
  display: flex;
  flex-direction: row;
  width: 100%;
  height: 100vh;
  height: 100dvh;
  overflow: hidden;
  background: var(--bg-app);
  position: relative;
  direction: ltr;
}

.mobile-backdrop {
  position: fixed;
  inset: 0;
  z-index: 65;
  background: var(--bg-overlay);
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.2s var(--ease);
}

/* ==========================================================================
   Left Sidebar
   ========================================================================== */

.sidebar {
  width: var(--sidebar-w);
  min-width: var(--sidebar-w);
  height: 100%;
  display: flex;
  flex-direction: column;
  background: var(--bg-sidebar);
  border-right: 1px solid var(--border-subtle);
  z-index: 20;
  transition: width 0.22s var(--ease), min-width 0.22s var(--ease), opacity 0.18s var(--ease), transform 0.24s var(--ease);
  overflow: hidden;
}

.app.sidebar-collapsed .sidebar {
  width: 0;
  min-width: 0;
  border-right-width: 0;
  opacity: 0;
  pointer-events: none;
}

.sb-top {
  padding: 12px 12px 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  border-bottom: 1px solid var(--border-subtle);
  flex-shrink: 0;
}

.sb-brand {
  width: 100%;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 10px;
}

.sb-brand-mark {
  width: 32px;
  height: 32px;
  border-radius: var(--radius-sm);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--accent-soft);
  border: 1px solid var(--accent-border);
  color: var(--accent);
  flex-shrink: 0;
}

.sb-brand-copy {
  min-width: 0;
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.sb-title {
  font-size: 14.5px;
  font-weight: 700;
  color: var(--text-strong);
  line-height: 1.3;
  letter-spacing: -0.01em;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  unicode-bidi: plaintext;
}

.sb-meta {
  font-size: 11.5px;
  color: var(--text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.sb-search-wrap {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 6px;
  position: relative;
  flex-shrink: 0;
}

.sb-search-icon {
  position: absolute;
  left: 10px;
  top: 50%;
  transform: translateY(-50%);
  display: inline-flex;
  align-items: center;
  color: var(--text-faint);
  pointer-events: none;
}

#chatSearch {
  flex: 1;
  min-width: 0;
  height: 34px;
  padding: 0 10px 0 32px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: var(--bg-surface);
  color: var(--text-strong);
  font-size: 13px;
  transition: border-color 0.15s var(--ease), background 0.15s var(--ease), box-shadow 0.15s var(--ease);
}

#chatSearch::placeholder {
  color: var(--text-faint);
}

#chatSearch:focus {
  outline: none;
  border-color: var(--accent-border);
  background: var(--bg-surface-2);
  box-shadow: 0 0 0 3px var(--accent-soft);
}

.sb-toolbar {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  flex-shrink: 0;
}

#chatSort {
  flex: 1;
  min-width: 88px;
  height: 28px;
  padding: 0 8px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: var(--bg-surface);
  color: var(--text);
  font-size: 12px;
  cursor: pointer;
}

#chatSort:focus {
  outline: none;
  border-color: var(--accent-border);
}

.chip-toggle {
  height: 28px;
  padding: 0 9px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: var(--bg-surface);
  color: var(--text-muted);
  font-size: 11.5px;
  font-weight: 500;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
  transition: background 0.14s var(--ease), color 0.14s var(--ease), border-color 0.14s var(--ease);
}

.chip-toggle:hover {
  background: var(--bg-surface-2);
  color: var(--text-strong);
}

.chip-toggle.active,
.chip-toggle[aria-pressed="true"] {
  background: var(--accent-soft);
  border-color: var(--accent-border);
  color: var(--text-strong);
}

/* Single-Chat Sidebar Mode */
.sb-single-panel {
  display: none;
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 12px;
  flex-direction: column;
  gap: 14px;
}

.app.single-chat .sb-single-panel {
  display: flex;
}

.app.single-chat .sb-search-wrap,
.app.single-chat .sb-toolbar,
.app.single-chat .sb-list,
.app.single-chat .sb-load-more {
  display: none;
}

/* Chat List */
.sb-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.chat-item {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 9px;
  border-radius: var(--radius-sm);
  border: 1px solid transparent;
  background: transparent;
  text-align: left;
  position: relative;
  transition: background 0.12s var(--ease), border-color 0.12s var(--ease);
}

.chat-item:hover {
  background: var(--bg-hover);
}

.chat-item.active {
  background: var(--bg-active);
  border-color: var(--accent-border);
}

.chat-item.is-skipped {
  opacity: 0.62;
}

.chat-item.is-skipped:hover,
.chat-item.is-skipped.active {
  opacity: 0.92;
}

.chat-av {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  font-weight: 700;
  color: #fff;
  background: var(--accent);
  overflow: hidden;
  letter-spacing: 0.01em;
}

.chat-av img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.chat-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.chat-name-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  min-width: 0;
}

.chat-name {
  flex: 1;
  min-width: 0;
  font-size: 13px;
  font-weight: 600;
  color: var(--text-strong);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.chat-item.active .chat-name {
  color: var(--text-strong);
}

.chat-count {
  font-size: 11px;
  font-weight: 600;
  font-family: var(--font-mono);
  color: var(--text-muted);
  background: var(--bg-surface-2);
  padding: 1px 6px;
  border-radius: var(--radius-pill);
  flex-shrink: 0;
}

.chat-item.active .chat-count {
  background: var(--accent);
  color: var(--text-inverse);
}

.chat-meta-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
  font-size: 11.5px;
  color: var(--text-muted);
}

.chat-prev {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--text-muted);
}

.chat-date {
  font-size: 10.5px;
  color: var(--text-faint);
  flex-shrink: 0;
}

.chat-star-btn {
  width: 24px;
  height: 24px;
  border-radius: var(--radius-xs);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--text-faint);
  opacity: 0;
  flex-shrink: 0;
  transition: opacity 0.12s var(--ease), color 0.12s var(--ease), background 0.12s var(--ease);
}

.chat-star-btn svg {
  width: 14px;
  height: 14px;
}

.chat-item:hover .chat-star-btn,
.chat-item:focus-within .chat-star-btn,
.chat-item.is-fav .chat-star-btn {
  opacity: 1;
}

.chat-star-btn:hover {
  background: var(--bg-surface-2);
  color: var(--star);
}

.chat-item.is-fav .chat-star-btn {
  color: var(--star);
}

.sb-load-more {
  margin: 4px 10px 8px;
  height: 32px;
  border-radius: var(--radius-sm);
  border: 1px dashed var(--border-strong);
  background: var(--bg-surface);
  color: var(--text-muted);
  font-size: 12px;
  font-weight: 500;
  flex-shrink: 0;
  transition: background 0.14s var(--ease), color 0.14s var(--ease), border-color 0.14s var(--ease);
}

.sb-load-more:hover {
  background: var(--bg-surface-2);
  color: var(--text-strong);
  border-color: var(--accent-border);
}

.sb-footer {
  padding: 8px 10px;
  border-top: 1px solid var(--border-subtle);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  flex-shrink: 0;
  background: var(--bg-sidebar);
}

/* Shared Buttons */
.icon-btn,
.icon-btn-sm,
.icon-btn-label {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  border-radius: var(--radius-sm);
  color: var(--text-muted);
  transition: background 0.14s var(--ease), color 0.14s var(--ease), border-color 0.14s var(--ease);
  flex-shrink: 0;
}

.icon-btn {
  width: 32px;
  height: 32px;
}

.icon-btn svg {
  width: 17px;
  height: 17px;
}

.icon-btn-sm {
  width: 24px;
  height: 24px;
}

.icon-btn-sm svg {
  width: 14px;
  height: 14px;
}

.icon-btn-label {
  flex: 1;
  min-width: 0;
  height: 32px;
  padding: 0 8px;
  font-size: 11.5px;
  font-weight: 500;
  white-space: nowrap;
}

.icon-btn-label svg {
  width: 15px;
  height: 15px;
}

.icon-btn:hover,
.icon-btn-sm:hover,
.icon-btn-label:hover {
  background: var(--bg-hover);
  color: var(--text-strong);
}

.icon-btn.active,
.icon-btn[aria-pressed="true"],
.icon-btn[aria-expanded="true"],
.icon-btn-label.active {
  background: var(--accent-soft);
  color: var(--accent);
}

.btn-ghost {
  height: 28px;
  padding: 0 10px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: transparent;
  color: var(--text-muted);
  font-size: 12px;
  font-weight: 500;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  white-space: nowrap;
  flex-shrink: 0;
  transition: background 0.14s var(--ease), color 0.14s var(--ease), border-color 0.14s var(--ease);
}

.btn-ghost:hover {
  background: var(--bg-hover);
  border-color: var(--border-strong);
  color: var(--text-strong);
  text-decoration: none;
}

.btn-ghost-sm {
  height: 26px;
  padding: 0 9px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: transparent;
  color: var(--text-muted);
  font-size: 11.5px;
  font-weight: 500;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
  transition: background 0.14s var(--ease), color 0.14s var(--ease), border-color 0.14s var(--ease);
}

.btn-ghost-sm:hover {
  background: var(--bg-hover);
  border-color: var(--border-strong);
  color: var(--text-strong);
}

/* Pills */
.pill {
  height: 27px;
  padding: 0 11px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--border);
  background: var(--bg-surface);
  color: var(--text-muted);
  font-size: 12px;
  font-weight: 500;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  white-space: nowrap;
  flex-shrink: 0;
  transition: background 0.14s var(--ease), color 0.14s var(--ease), border-color 0.14s var(--ease);
}

.pill:hover {
  background: var(--bg-surface-2);
  color: var(--text-strong);
  border-color: var(--border-strong);
}

.pill.active,
.pill[aria-pressed="true"] {
  background: var(--accent);
  border-color: var(--accent);
  color: var(--text-inverse);
}

.pill-accent {
  background: var(--accent-soft);
  border-color: var(--accent-border);
  color: var(--text-strong);
}

.pill-accent:hover {
  background: var(--accent);
  border-color: var(--accent);
  color: var(--text-inverse);
}

/* ==========================================================================
   Main Column, Topbar & Filter Bar
   ========================================================================== */

.main {
  flex: 1;
  min-width: 0;
  height: 100%;
  display: flex;
  flex-direction: column;
  background: var(--bg-feed);
  overflow: hidden;
  position: relative;
}

.topbar {
  height: var(--topbar-h);
  min-height: var(--topbar-h);
  padding: 0 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  background: var(--bg-topbar);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border-bottom: 1px solid var(--border-subtle);
  z-index: 15;
  flex-shrink: 0;
}

.tb-left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  flex: 1;
}

.tb-heading {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.tb-title {
  font-size: 15px;
  font-weight: 700;
  color: var(--text-strong);
  line-height: 1.2;
  letter-spacing: -0.01em;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tb-sub {
  font-size: 11.5px;
  color: var(--text-muted);
  line-height: 1.2;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tb-right {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.tb-search-group {
  display: flex;
  align-items: center;
  gap: 4px;
  height: 32px;
  padding: 0 5px 0 9px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: var(--bg-surface);
  transition: border-color 0.15s var(--ease), box-shadow 0.15s var(--ease), background 0.15s var(--ease);
}

.tb-search-icon {
  display: inline-flex;
  align-items: center;
  color: var(--text-faint);
  flex-shrink: 0;
}

.tb-search-group:focus-within {
  border-color: var(--accent-border);
  background: var(--bg-surface-2);
  box-shadow: 0 0 0 3px var(--accent-soft);
}

#msgSearch {
  width: 190px;
  min-width: 90px;
  background: transparent;
  border: 0;
  outline: none;
  color: var(--text-strong);
  font-size: 13px;
  padding: 0;
}

#msgSearch::placeholder {
  color: var(--text-faint);
}

.match-counter {
  font-size: 11px;
  font-family: var(--font-mono);
  color: var(--text-muted);
  padding: 0 5px;
  white-space: nowrap;
}

/* Filter Bar */
.filter-bar {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 8px 14px;
  background: var(--bg-topbar);
  border-bottom: 1px solid var(--border-subtle);
  flex-shrink: 0;
  z-index: 14;
}

.filter-bar.collapsed {
  display: none;
}

.filter-pills {
  display: flex;
  align-items: center;
  gap: 6px;
  overflow-x: auto;
  padding-bottom: 1px;
  scrollbar-width: none;
}

.filter-pills::-webkit-scrollbar {
  display: none;
}

.filter-extras {
  display: none;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  padding-top: 4px;
  border-top: 1px dashed var(--border-subtle);
}

.filter-bar.advanced-open .filter-extras {
  display: flex;
}

#authorFilter,
#dateFrom,
#dateTo {
  height: 28px;
  padding: 0 9px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: var(--bg-surface);
  color: var(--text-strong);
  font-size: 12px;
  max-width: 210px;
}

#authorFilter:focus,
#dateFrom:focus,
#dateTo:focus {
  outline: none;
  border-color: var(--accent-border);
  box-shadow: 0 0 0 2px var(--accent-soft);
}

/* ==========================================================================
   Feed Container, Sticky Date & FAB
   ========================================================================== */

.feed-wrap {
  flex: 1;
  min-height: 0;
  position: relative;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.feed {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  padding: 12px 0 88px;
  scroll-behavior: auto;
}

.sticky-date {
  position: absolute;
  top: 6px;
  left: 50%;
  transform: translateX(-50%) translateY(-8px);
  z-index: 12;
  padding: 2px 10px;
  border-radius: var(--radius-pill);
  background: var(--bg-topbar);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  border: 1px solid var(--border);
  box-shadow: var(--shadow-sm);
  color: var(--text-strong);
  font-size: 11px;
  font-weight: 600;
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.16s var(--ease), transform 0.16s var(--ease);
}

.sticky-date.visible {
  opacity: 0.94;
  transform: translateX(-50%) translateY(0);
}

.load-more-bar {
  max-width: var(--feed-max-w);
  margin: 8px auto 12px;
  padding: 0 var(--msg-px);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 10px;
  font-size: 12px;
  color: var(--text-muted);
}

.load-more-bar button,
.load-more-btn {
  height: 34px;
  padding: 0 18px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--border);
  background: var(--bg-surface);
  color: var(--text-strong);
  font-size: 12.5px;
  font-weight: 500;
  transition: background 0.14s var(--ease), border-color 0.14s var(--ease);
}

.load-more-bar button:hover,
.load-more-btn:hover {
  background: var(--bg-surface-2);
  border-color: var(--accent-border);
}

.date-sep {
  max-width: var(--feed-max-w);
  margin: 18px auto 10px;
  padding: 0 var(--msg-px);
  display: flex;
  align-items: center;
  gap: 12px;
  color: var(--text-muted);
  font-size: 11.5px;
  font-weight: 600;
  letter-spacing: 0.01em;
}

.date-sep::before,
.date-sep::after {
  content: "";
  flex: 1;
  height: 1px;
  background: var(--border-subtle);
}

.empty {
  max-width: 420px;
  margin: 72px auto;
  padding: 28px 24px;
  text-align: center;
  color: var(--text-muted);
  font-size: 13.5px;
  background: var(--bg-surface);
  border: 1px dashed var(--border-strong);
  border-radius: var(--radius-lg);
}

/* Floating Action Buttons */
.feed-fab {
  position: absolute;
  right: 18px;
  bottom: 18px;
  z-index: 12;
  display: flex;
  flex-direction: column;
  gap: 6px;
  opacity: 0;
  transform: translateY(8px);
  pointer-events: none;
  transition: opacity 0.18s var(--ease), transform 0.18s var(--ease);
}

.feed-fab.visible {
  opacity: 1;
  transform: translateY(0);
  pointer-events: auto;
}

.fab-btn {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  color: var(--text-strong);
  box-shadow: var(--shadow-float);
  position: relative;
  transition: background 0.14s var(--ease), transform 0.14s var(--ease), border-color 0.14s var(--ease);
}

.fab-btn svg {
  width: 16px;
  height: 16px;
}

.fab-btn:hover {
  background: var(--bg-surface-2);
  border-color: var(--accent-border);
  transform: translateY(-1px);
}

#jumpDateInput {
  position: absolute;
  width: 1px;
  height: 1px;
  opacity: 0;
  pointer-events: none;
  overflow: hidden;
  border: 0;
  padding: 0;
}

/* ==========================================================================
   Message Rows
   ========================================================================== */

.msg {
  max-width: var(--feed-max-w);
  margin: 0 auto;
  padding: var(--msg-py) var(--msg-px);
  display: flex;
  align-items: flex-start;
  gap: 12px;
  position: relative;
  border-radius: var(--radius-xs);
  border-left: 3px solid transparent;
  transition: background 0.12s var(--ease);
}

.msg.group-start {
  margin-top: var(--msg-group-mt);
  padding-top: 5px;
}

.msg:hover {
  background: var(--bg-msg-hover);
}

.msg.is-starred {
  border-left-color: var(--star);
  background: linear-gradient(90deg, var(--star-soft) 0%, transparent 120px);
}

.msg.is-pinned {
  border-left-color: var(--pin);
}

.msg.is-starred.is-pinned {
  border-left-color: var(--star);
}

.msg.is-match {
  background: var(--match-row-bg);
}

.msg.is-match-active {
  background: var(--match-active-bg);
  border-left-color: var(--star);
}

.msg.is-search-result {
  margin-top: 6px;
  padding-top: 8px;
  padding-bottom: 8px;
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-left: 3px solid var(--border-strong);
  border-radius: var(--radius-sm);
}

.msg.is-search-result:hover {
  border-color: var(--border);
  background: var(--bg-surface-2);
}

.msg.msg-jump-highlight {
  animation: mmJumpPulse 2.2s var(--ease) both;
}

@keyframes mmJumpPulse {
  0% { background: var(--jump-flash-start); border-left-color: var(--accent); }
  45% { background: var(--jump-flash-mid); border-left-color: var(--accent); }
  100% { background: transparent; }
}

/* Gutter (Avatar / Fallback / Mini Timestamp) */
.msg-gutter {
  width: var(--msg-gutter-w);
  min-width: var(--msg-gutter-w);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-start;
  padding-top: 2px;
  flex-shrink: 0;
}

.msg-av {
  width: var(--avatar-size);
  height: var(--avatar-size);
  border-radius: 50%;
  object-fit: cover;
  background: var(--bg-surface-2);
  flex-shrink: 0;
}

.msg-av-fb {
  width: var(--avatar-size);
  height: var(--avatar-size);
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  font-weight: 700;
  color: #ffffff;
  background: var(--accent);
  user-select: none;
  flex-shrink: 0;
  letter-spacing: 0.02em;
}

html[data-density="compact"] .msg-av-fb {
  font-size: 11px;
}

.msg-mini-ts {
  font-size: 10px;
  font-family: var(--font-mono);
  color: var(--text-faint);
  line-height: var(--line-height);
  padding-top: 3px;
  opacity: 0;
  user-select: none;
  white-space: nowrap;
  transition: opacity 0.12s var(--ease);
}

.msg:hover .msg-mini-ts,
.msg:focus-within .msg-mini-ts {
  opacity: 1;
}

.msg.group-start .msg-mini-ts {
  display: none;
}

/* Message Body */
.msg-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

/* Reply Preview Row with Curved Spine */
.msg-reply-row {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 2px;
  min-width: 0;
  position: relative;
}

.reply-spine {
  width: 30px;
  height: 14px;
  margin-left: -34px;
  margin-top: 6px;
  color: var(--border-strong);
  flex-shrink: 0;
  pointer-events: none;
}

html[data-density="compact"] .reply-spine {
  width: 24px;
  margin-left: -28px;
}

.reply-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 100%;
  min-width: 0;
  padding: 2px 6px 2px 2px;
  border-radius: var(--radius-xs);
  color: var(--text-muted);
  font-size: 12px;
  text-align: left;
  transition: background 0.12s var(--ease), color 0.12s var(--ease);
}

.reply-btn:hover {
  background: var(--bg-hover);
  color: var(--text-strong);
}

.reply-av-mini {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  object-fit: cover;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 8.5px;
  font-weight: 700;
  color: #fff;
  background: var(--accent);
  flex-shrink: 0;
}

.reply-author {
  font-weight: 600;
  color: var(--text);
  white-space: nowrap;
  flex-shrink: 0;
}

.reply-snippet {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--text-muted);
}

/* Message Header */
.msg-head {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 4px 8px;
  line-height: 1.3;
}

.msg-author {
  font-size: 0.96em;
  font-weight: 700;
  color: var(--text-strong);
  unicode-bidi: plaintext;
}

.msg-handle {
  font-size: 11.5px;
  color: var(--text-faint);
  font-weight: 400;
}

.msg-chat-badge {
  font-size: 10.5px;
  font-weight: 600;
  color: var(--accent);
  background: var(--accent-soft);
  border: 1px solid var(--accent-border);
  padding: 0 6px;
  border-radius: var(--radius-pill);
  white-space: nowrap;
}

.msg-ts {
  font-size: 11px;
  color: var(--text-faint);
  white-space: nowrap;
}

.msg-edited {
  font-size: 10.5px;
  color: var(--text-faint);
  font-style: italic;
}

.msg-pin-badge,
.msg-star-badge {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 10.5px;
  font-weight: 600;
  padding: 0 6px;
  border-radius: var(--radius-pill);
  white-space: nowrap;
}

.msg-pin-badge {
  color: var(--pin);
  background: var(--pin-soft);
}

.msg-star-badge {
  color: var(--star);
  background: var(--star-soft);
}

/* Message Text & Markdown */
.msg-text {
  color: var(--text);
  word-wrap: break-word;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
  line-height: var(--line-height);
}

.msg-text strong {
  color: var(--text-strong);
  font-weight: 700;
}

.msg-text a {
  color: var(--link);
  text-decoration: none;
  word-break: break-all;
}

.msg-text a:hover {
  text-decoration: underline;
}

.md-inline-code {
  font-family: var(--font-mono);
  font-size: 0.86em;
  background: var(--code-bg);
  border: 1px solid var(--border-subtle);
  padding: 1px 5px;
  border-radius: var(--radius-xs);
  color: var(--text-strong);
  white-space: pre-wrap;
}

.md-code-block {
  margin: 6px 0;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: var(--code-bg);
  overflow: hidden;
  max-width: 100%;
  text-align: left;
  white-space: normal;
}

.md-code-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 5px 10px;
  background: var(--code-head-bg);
  border-bottom: 1px solid var(--border-subtle);
}

.md-code-lang {
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 600;
  color: var(--text-muted);
  text-transform: lowercase;
}

.md-copy-code {
  height: 22px;
  padding: 0 8px;
  border-radius: var(--radius-xs);
  border: 1px solid var(--border);
  background: var(--bg-surface);
  color: var(--text-muted);
  font-size: 11px;
  font-weight: 500;
  transition: background 0.12s var(--ease), color 0.12s var(--ease), border-color 0.12s var(--ease);
}

.md-copy-code:hover {
  background: var(--bg-surface-2);
  color: var(--text-strong);
  border-color: var(--border-strong);
}

.md-code-block pre {
  margin: 0;
  padding: 10px 12px;
  overflow-x: auto;
  font-family: var(--font-mono);
  font-size: 0.85em;
  line-height: 1.5;
  color: var(--text-strong);
  white-space: pre;
}

.md-code-block code {
  font-family: inherit;
  font-size: inherit;
}

.md-quote {
  display: block;
  width: fit-content;
  max-width: 100%;
  margin: 3px 0;
  padding: 2px 12px;
  border-inline-start: 3px solid var(--quote-bar);
  color: var(--text-muted);
  background: var(--bg-hover);
  border-start-end-radius: var(--radius-xs);
  border-end-end-radius: var(--radius-xs);
  unicode-bidi: plaintext;
}

html[data-dir="rtl"] .md-quote {
  unicode-bidi: isolate;
}

.md-spoiler {
  display: inline;
  background: var(--spoiler-bg);
  color: transparent;
  border-radius: var(--radius-xs);
  padding: 0 4px;
  cursor: pointer;
  user-select: none;
  filter: blur(5px);
  transition: filter 0.16s var(--ease), background 0.16s var(--ease), color 0.16s var(--ease);
}

.md-spoiler:hover {
  filter: blur(3.5px);
}

.md-spoiler.revealed {
  background: var(--bg-surface-2);
  color: var(--text);
  filter: none;
  user-select: text;
}

mark.search-hit {
  background: var(--hit-bg);
  color: var(--hit-text);
  border-radius: 3px;
  padding: 0 2px;
  font-weight: 600;
}

.msg.is-match-active mark.search-hit {
  background: var(--hit-active-bg);
}

/* Hover Floating Action Toolbar */
.msg-actions {
  position: absolute;
  top: -14px;
  right: 16px;
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 3px;
  border-radius: var(--radius-sm);
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  box-shadow: var(--shadow-float);
  opacity: 0;
  pointer-events: none;
  transform: translateY(3px);
  transition: opacity 0.12s var(--ease), transform 0.12s var(--ease);
  z-index: 6;
}

.msg:hover .msg-actions,
.msg:focus-within .msg-actions {
  opacity: 1;
  pointer-events: auto;
  transform: translateY(0);
}

.msg-action-btn {
  width: 26px;
  height: 26px;
  border-radius: var(--radius-xs);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--text-muted);
  transition: background 0.12s var(--ease), color 0.12s var(--ease);
}

.msg-action-btn svg {
  width: 14px;
  height: 14px;
}

.msg-action-btn:hover {
  background: var(--bg-surface-2);
  color: var(--text-strong);
}

.msg-action-btn.active,
.msg-action-btn[aria-pressed="true"] {
  color: var(--star);
  background: var(--star-soft);
}

/* ==========================================================================
   Attachments: Images, Videos, Voice Notes, Files
   ========================================================================== */

.atts {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  margin-top: 4px;
  max-width: 100%;
}

.att-image-card {
  position: relative;
  display: inline-flex;
  flex-direction: column;
  border-radius: var(--radius-md);
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  overflow: hidden;
  max-width: min(460px, 100%);
  cursor: zoom-in;
  box-shadow: var(--shadow-sm);
  transition: border-color 0.15s var(--ease), box-shadow 0.15s var(--ease);
}

.att-image-card:hover {
  border-color: var(--border-strong);
  box-shadow: var(--shadow-md);
}

.att-img {
  max-width: 100%;
  max-height: 360px;
  width: auto;
  height: auto;
  object-fit: contain;
  transition: transform 0.24s var(--ease);
}

.att-image-card:hover .att-img {
  transform: scale(1.015);
}

.att-video-card {
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-width: min(520px, 100%);
  width: 100%;
  border-radius: var(--radius-md);
  border: 1px solid var(--border);
  background: var(--bg-surface);
  overflow: hidden;
  box-shadow: var(--shadow-sm);
}

.att-vid {
  width: 100%;
  max-height: 380px;
  background: #000;
  display: block;
}

/* Custom Voice Message Card */
.att-voice {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  width: min(390px, 100%);
  padding: 10px 13px;
  border-radius: var(--radius-md);
  border: 1px solid var(--border);
  background: var(--bg-surface);
  box-shadow: var(--shadow-sm);
  transition: border-color 0.15s var(--ease), background 0.15s var(--ease);
}

.att-voice:hover {
  border-color: var(--border-strong);
}

.att-voice > audio {
  display: none;
}

.att-voice.fallback > audio,
.att-voice > audio[data-fallback="true"] {
  display: block;
  width: 100%;
  height: 34px;
  margin-top: 6px;
}

.voice-play-btn {
  width: 38px;
  height: 38px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--accent);
  color: var(--text-inverse);
  flex-shrink: 0;
  box-shadow: var(--shadow-sm);
  transition: background 0.14s var(--ease), transform 0.12s var(--ease);
}

.voice-play-btn svg {
  width: 16px;
  height: 16px;
}

.voice-play-btn:hover {
  background: var(--accent-hover);
  transform: scale(1.04);
}

.voice-play-btn:active {
  transform: scale(0.97);
}

.voice-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.voice-wave {
  display: flex;
  align-items: center;
  gap: 2.5px;
  height: 30px;
  width: 100%;
  cursor: pointer;
  user-select: none;
  touch-action: none;
}

.voice-bar {
  flex: 1;
  min-width: 2px;
  max-width: 4px;
  min-height: 4px;
  border-radius: var(--radius-pill);
  background: var(--bg-surface-3);
  transition: background 0.08s linear, transform 0.1s var(--ease);
}

.voice-wave:hover .voice-bar {
  background: var(--text-faint);
}

.voice-bar.played {
  background: var(--accent);
}

.voice-wave:hover .voice-bar.played {
  background: var(--accent-hover);
}

.voice-meta-row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  font-size: 11px;
  color: var(--text-muted);
}

.voice-time {
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 500;
  color: var(--text-strong);
  white-space: nowrap;
  flex-shrink: 0;
}

.voice-speed-btn {
  height: 19px;
  padding: 0 6px;
  border-radius: var(--radius-xs);
  border: 1px solid var(--border);
  background: var(--bg-surface-2);
  color: var(--text);
  font-family: var(--font-mono);
  font-size: 10.5px;
  font-weight: 600;
  white-space: nowrap;
  flex-shrink: 0;
  transition: background 0.12s var(--ease), border-color 0.12s var(--ease), color 0.12s var(--ease);
}

.voice-speed-btn:hover {
  border-color: var(--accent-border);
  color: var(--text-strong);
}

.voice-filename {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--text-faint);
}

.voice-dl-link {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  color: var(--link);
  font-size: 11px;
  font-weight: 500;
  white-space: nowrap;
  flex-shrink: 0;
  margin-left: auto;
}

.voice-dl-link svg {
  width: 13px;
  height: 13px;
}

/* Generic File Attachment Card */
.att-file-card {
  display: flex;
  align-items: center;
  gap: 11px;
  width: min(410px, 100%);
  padding: 10px 12px;
  border-radius: var(--radius-md);
  border: 1px solid var(--border);
  background: var(--bg-surface);
  transition: border-color 0.14s var(--ease), background 0.14s var(--ease);
}

.att-file-card:hover {
  border-color: var(--border-strong);
  background: var(--bg-surface-2);
}

.att-file-icon {
  width: 38px;
  height: 38px;
  border-radius: var(--radius-sm);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--accent-soft);
  color: var(--accent);
  font-family: var(--font-mono);
  font-size: 10.5px;
  font-weight: 700;
  text-transform: uppercase;
  flex-shrink: 0;
}

.att-file-icon svg {
  width: 18px;
  height: 18px;
}

.att-file-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.att-file-name {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-strong);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.att-file-size {
  font-size: 11px;
  font-family: var(--font-mono);
  color: var(--text-muted);
}

.att-file-dl {
  height: 28px;
  padding: 0 10px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: var(--bg-elevated);
  color: var(--text-strong);
  font-size: 11.5px;
  font-weight: 500;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  flex-shrink: 0;
  white-space: nowrap;
  transition: background 0.12s var(--ease), border-color 0.12s var(--ease), color 0.12s var(--ease);
}

.att-file-dl:hover {
  border-color: var(--accent-border);
  color: var(--accent);
  text-decoration: none;
}

.att-file-dl svg {
  width: 13px;
  height: 13px;
}

/* ==========================================================================
   Embeds & Reactions
   ========================================================================== */

.embeds {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 4px;
  max-width: min(520px, 100%);
}

.embed {
  padding: 10px 14px;
  border-radius: var(--radius-xs) var(--radius-sm) var(--radius-sm) var(--radius-xs);
  border: 1px solid var(--border-subtle);
  border-left: 4px solid var(--accent);
  background: var(--bg-surface);
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.embed-author {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-strong);
}

.embed-title {
  font-size: 13.5px;
  font-weight: 700;
  color: var(--text-strong);
  line-height: 1.35;
  overflow-wrap: anywhere;
}

.embed-title a {
  color: var(--link);
}

.embed-desc {
  font-size: 13px;
  color: var(--text);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  line-height: 1.48;
}

.embed-footer {
  margin-top: 3px;
  padding-top: 4px;
  border-top: 1px solid var(--border-subtle);
  font-size: 11px;
  color: var(--text-muted);
}

.reacts {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-top: 5px;
}

.react {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 24px;
  padding: 0 8px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--border);
  background: var(--bg-surface);
  color: var(--text);
  font-size: 12px;
  transition: border-color 0.12s var(--ease), background 0.12s var(--ease);
}

.react:hover {
  background: var(--bg-surface-2);
  border-color: var(--border-strong);
}

.react-emoji {
  font-size: 13.5px;
  line-height: 1;
}

.react-count {
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 600;
  color: var(--text-muted);
}

/* ==========================================================================
   Right Info Drawer
   ========================================================================== */

.drawer {
  width: 0;
  min-width: 0;
  height: 100%;
  display: flex;
  flex-direction: column;
  background: var(--bg-drawer);
  border-left: 0 solid var(--border-subtle);
  opacity: 0;
  overflow: hidden;
  pointer-events: none;
  z-index: 25;
  transition: width 0.22s var(--ease), min-width 0.22s var(--ease), opacity 0.18s var(--ease), transform 0.24s var(--ease);
}

.app.drawer-open .drawer {
  width: var(--drawer-w);
  min-width: var(--drawer-w);
  border-left-width: 1px;
  opacity: 1;
  pointer-events: auto;
}

.drawer-head {
  height: var(--topbar-h);
  min-height: var(--topbar-h);
  padding: 0 12px 0 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  border-bottom: 1px solid var(--border-subtle);
  flex-shrink: 0;
}

.drawer-title {
  font-size: 14px;
  font-weight: 700;
  color: var(--text-strong);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.drawer-tabs {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 6px 10px 0;
  border-bottom: 1px solid var(--border-subtle);
  flex-shrink: 0;
}

.drawer-tab {
  flex: 1;
  height: 34px;
  padding: 0 6px;
  border-bottom: 2px solid transparent;
  color: var(--text-muted);
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
  transition: color 0.14s var(--ease), border-color 0.14s var(--ease);
}

.drawer-tab:hover {
  color: var(--text-strong);
}

.drawer-tab.active {
  color: var(--accent);
  border-bottom-color: var(--accent);
}

.drawer-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

/* Stats, Overview & Reusable Single-Chat Widgets */
.stat-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.stat-card {
  padding: 10px 11px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.stat-value {
  font-size: 17px;
  font-weight: 700;
  font-family: var(--font-mono);
  color: var(--text-strong);
  line-height: 1.25;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.stat-label {
  font-size: 11px;
  color: var(--text-muted);
}

.drawer-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.drawer-section-title {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: var(--text-muted);
}

.spark-chart {
  display: flex;
  align-items: flex-end;
  gap: 3px;
  height: 76px;
  padding: 10px 8px 6px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
}

.spark-bar {
  flex: 1;
  min-width: 4px;
  min-height: 3px;
  border-radius: 3px 3px 1px 1px;
  background: var(--accent);
  opacity: 0.82;
  transition: opacity 0.12s var(--ease), background 0.12s var(--ease);
}

.spark-bar:hover {
  opacity: 1;
  background: var(--accent-hover);
}

.author-bars {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.author-bar-row {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 6px 8px;
  border-radius: var(--radius-sm);
  background: var(--bg-surface);
  border: 1px solid transparent;
  text-align: left;
  transition: background 0.12s var(--ease), border-color 0.12s var(--ease);
}

button.author-bar-row:hover,
.author-bar-row[role="button"]:hover,
.author-bar-row.clickable:hover {
  background: var(--bg-surface-2);
  border-color: var(--accent-border);
  cursor: pointer;
}

.author-bar-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
  color: var(--text-strong);
  min-width: 0;
}

.author-bar-head > :first-child {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  unicode-bidi: plaintext;
}

.author-bar-head > :last-child {
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--text-muted);
  flex-shrink: 0;
}

.author-bar-track {
  width: 100%;
  height: 5px;
  border-radius: var(--radius-pill);
  background: var(--bg-surface-3);
  overflow: hidden;
}

.author-bar-fill {
  height: 100%;
  border-radius: var(--radius-pill);
  background: var(--accent);
}

.breakdown-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.breakdown-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  color: var(--text);
  font-size: 12px;
}

.emoji-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.emoji-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 9px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  font-size: 12.5px;
  color: var(--text);
}

/* Drawer Media Grid */
.drawer-sub-pills {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.media-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
}

.media-tile {
  position: relative;
  aspect-ratio: 1 / 1;
  border-radius: var(--radius-sm);
  overflow: hidden;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  cursor: pointer;
}

.media-tile img,
.media-tile video {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.2s var(--ease);
}

.media-tile:hover img,
.media-tile:hover video {
  transform: scale(1.06);
}

.media-tile-badge {
  position: absolute;
  left: 5px;
  bottom: 5px;
  padding: 1px 6px;
  border-radius: var(--radius-xs);
  background: rgba(0, 0, 0, 0.72);
  color: #fff;
  font-size: 9.5px;
  font-weight: 700;
  text-transform: uppercase;
  pointer-events: none;
}

.media-tile-jump {
  position: absolute;
  top: 5px;
  right: 5px;
  width: 24px;
  height: 24px;
  border-radius: var(--radius-xs);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.72);
  color: #fff;
  opacity: 0;
  transition: opacity 0.14s var(--ease), background 0.14s var(--ease);
}

.media-tile-jump svg {
  width: 13px;
  height: 13px;
}

.media-tile:hover .media-tile-jump,
.media-tile:focus-within .media-tile-jump {
  opacity: 1;
}

.media-tile-jump:hover {
  background: var(--accent);
}

/* Drawer Files, Saved & Links */
.file-list,
.link-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.file-row,
.link-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 10px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  color: var(--text);
  font-size: 12px;
  min-width: 0;
  transition: background 0.12s var(--ease), border-color 0.12s var(--ease);
}

.file-row:hover,
.link-row:hover {
  background: var(--bg-surface-2);
  border-color: var(--border);
}

.file-row .att-voice {
  width: 100%;
  border: 0;
  padding: 0;
  background: transparent;
  box-shadow: none;
}

.link-row a {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--link);
}

.saved-item {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 9px 10px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  text-align: left;
  cursor: pointer;
  transition: background 0.12s var(--ease), border-color 0.12s var(--ease);
}

.saved-item:hover {
  background: var(--bg-surface-2);
  border-color: var(--accent-border);
}

.saved-item-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 11.5px;
  font-weight: 600;
  color: var(--text-strong);
}

.saved-item-text {
  font-size: 12px;
  color: var(--text-muted);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

/* ==========================================================================
   Overlays: Lightbox, Quick Switcher, Shortcuts, Settings Popover, Toast
   ========================================================================== */

.lightbox {
  position: fixed;
  inset: 0;
  z-index: 100;
  display: none;
  flex-direction: column;
  background: var(--bg-lightbox);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  color: #f3f4f8;
}

.lightbox.open {
  display: flex;
  animation: mmFadeIn 0.16s var(--ease);
}

.lb-topbar {
  height: 54px;
  min-height: 54px;
  padding: 0 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  background: rgba(0, 0, 0, 0.42);
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  flex-shrink: 0;
}

.lb-topbar-left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  flex: 1;
}

.lb-topbar-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

#lbJumpBtn {
  flex: 0 0 auto;
  padding: 0 10px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  color: rgba(255, 255, 255, 0.88);
}

#lbJumpBtn:hover {
  background: rgba(255, 255, 255, 0.12);
  color: #ffffff;
}

#lbCounter {
  font-family: var(--font-mono);
  font-size: 12px;
  color: rgba(255, 255, 255, 0.72);
  white-space: nowrap;
  flex-shrink: 0;
}

#lbTitle {
  flex: 1;
  min-width: 0;
  font-size: 13.5px;
  font-weight: 600;
  color: #ffffff;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lb-topbar .icon-btn,
.lb-topbar .btn-ghost {
  color: rgba(255, 255, 255, 0.85);
  border-color: rgba(255, 255, 255, 0.18);
}

.lb-topbar .icon-btn:hover,
.lb-topbar .btn-ghost:hover {
  background: rgba(255, 255, 255, 0.12);
  color: #ffffff;
}

.lb-stage {
  flex: 1;
  min-height: 0;
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  padding: 16px 64px;
}

.lightbox.zoomed .lb-stage {
  overflow: auto;
  align-items: flex-start;
  justify-content: flex-start;
  padding: 20px;
}

#lbContent {
  display: flex;
  align-items: center;
  justify-content: center;
  max-width: 100%;
  max-height: 100%;
}

#lbContent img,
#lbContent video {
  max-width: calc(100vw - 140px);
  max-height: calc(100vh - 140px);
  object-fit: contain;
  border-radius: var(--radius-sm);
  box-shadow: var(--shadow-lg);
  cursor: zoom-in;
}

.lightbox.zoomed #lbContent {
  max-width: none;
  max-height: none;
  margin: auto;
}

.lightbox.zoomed #lbContent img {
  max-width: none;
  max-height: none;
  width: auto;
  height: auto;
  min-width: min(1400px, 150vw);
  cursor: zoom-out;
}

#lbPrevBtn,
#lbNextBtn {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  width: 42px;
  height: 42px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: rgba(255, 255, 255, 0.10);
  border: 1px solid rgba(255, 255, 255, 0.16);
  color: #ffffff;
  z-index: 4;
  transition: background 0.14s var(--ease), transform 0.14s var(--ease);
}

#lbPrevBtn { left: 14px; }
#lbNextBtn { right: 14px; }

#lbPrevBtn:hover,
#lbNextBtn:hover {
  background: rgba(255, 255, 255, 0.22);
}

.lb-footer {
  padding: 10px 18px 14px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  background: rgba(0, 0, 0, 0.42);
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  text-align: center;
  flex-shrink: 0;
}

#lbCaption {
  font-size: 13px;
  color: #f3f4f8;
  max-width: 780px;
  unicode-bidi: plaintext;
}

#lbMeta {
  font-size: 11.5px;
  color: rgba(255, 255, 255, 0.66);
}

/* Modal Overlay (Quick Switcher & Shortcuts) */
.modal-overlay {
  position: fixed;
  inset: 0;
  z-index: 90;
  display: none;
  align-items: flex-start;
  justify-content: center;
  padding: 10vh 16px 24px;
  background: var(--bg-overlay);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
}

.modal-overlay.open {
  display: flex;
  animation: mmFadeIn 0.14s var(--ease);
}

.modal-card {
  width: min(560px, 100%);
  max-height: 76vh;
  display: flex;
  flex-direction: column;
  border-radius: var(--radius-lg);
  border: 1px solid var(--border);
  background: var(--bg-elevated);
  box-shadow: var(--shadow-lg);
  overflow: hidden;
  animation: mmPopIn 0.16s var(--ease);
}

.qs-input-wrap {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 16px;
  border-bottom: 1px solid var(--border-subtle);
  flex-shrink: 0;
}

.qs-search-icon {
  display: inline-flex;
  align-items: center;
  color: var(--text-faint);
  flex-shrink: 0;
}

.qs-card #qsInput {
  flex: 1;
  min-width: 0;
  height: 50px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--text-strong);
  font-size: 15px;
  outline: none;
}

.qs-card #qsInput::placeholder {
  color: var(--text-faint);
}

.qs-list {
  flex: 1;
  min-height: 0;
  max-height: 400px;
  overflow-y: auto;
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.qs-group-label {
  padding: 8px 10px 4px;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--text-faint);
}

.qs-item {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 11px;
  border-radius: var(--radius-sm);
  color: var(--text);
  font-size: 13.5px;
  text-align: left;
  transition: background 0.1s var(--ease), color 0.1s var(--ease);
}

.qs-item:hover,
.qs-item.active {
  background: var(--accent-soft);
  color: var(--text-strong);
}

.qs-item.active {
  box-shadow: inset 2px 0 0 var(--accent);
}

.qs-item-meta {
  font-size: 11.5px;
  font-family: var(--font-mono);
  color: var(--text-muted);
  white-space: nowrap;
  flex-shrink: 0;
}

.qs-hint {
  padding: 8px 14px;
  border-top: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  font-size: 11.5px;
  color: var(--text-muted);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

/* Shortcuts Modal */
.sc-card {
  width: min(460px, 100%);
  padding: 0;
}

.sc-card-head,
.sc-head {
  padding: 14px 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid var(--border-subtle);
  font-weight: 700;
  color: var(--text-strong);
}

.sc-list {
  padding: 12px 16px 16px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.sc-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 5px 2px;
  font-size: 13px;
  color: var(--text);
  border-bottom: 1px solid var(--border-subtle);
}

.sc-row:last-child {
  border-bottom: 0;
}

.sc-keys {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.sc-kbd {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 7px;
  border-radius: var(--radius-xs);
  border: 1px solid var(--border-strong);
  background: var(--bg-surface);
  box-shadow: 0 1px 0 var(--border);
  color: var(--text-strong);
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;
}

/* Settings Popover */
.popover {
  position: fixed;
  left: 12px;
  bottom: 52px;
  z-index: 80;
  width: 276px;
  max-width: calc(100vw - 24px);
  padding: 14px;
  border-radius: var(--radius-lg);
  border: 1px solid var(--border);
  background: var(--bg-elevated);
  box-shadow: var(--shadow-lg);
  display: none;
  flex-direction: column;
  gap: 13px;
}

.popover.open {
  display: flex;
  animation: mmPopIn 0.14s var(--ease);
}

.pop-section {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.pop-label {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: var(--text-muted);
}

.theme-swatches {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}

.theme-swatch {
  height: 34px;
  padding: 0 9px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: var(--bg-surface);
  color: var(--text);
  font-size: 12px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  transition: border-color 0.12s var(--ease), background 0.12s var(--ease);
}

.theme-swatch .swatch-dot {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  flex-shrink: 0;
  border: 1px solid rgba(128, 128, 128, 0.35);
}

.swatch-dark {
  background: linear-gradient(135deg, #1e2025 50%, #6875f5 50%);
}

.swatch-midnight {
  background: linear-gradient(135deg, #07080a 50%, #7380ff 50%);
}

.swatch-light {
  background: linear-gradient(135deg, #ffffff 50%, #4c58d4 50%);
}

.swatch-sepia {
  background: linear-gradient(135deg, #f4efe6 50%, #825329 50%);
}

.pop-footer {
  padding-top: 8px;
  border-top: 1px solid var(--border-subtle);
}

.pop-footer .btn-ghost-sm {
  width: 100%;
  justify-content: center;
}

.theme-swatch:hover {
  border-color: var(--border-strong);
  background: var(--bg-surface-2);
}

.theme-swatch.active,
.theme-swatch[aria-pressed="true"] {
  border-color: var(--accent);
  background: var(--accent-soft);
  color: var(--text-strong);
}

.seg-group {
  display: flex;
  padding: 3px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  gap: 2px;
}

.seg-btn {
  flex: 1;
  height: 26px;
  border-radius: var(--radius-xs);
  font-size: 11.5px;
  font-weight: 600;
  color: var(--text-muted);
  transition: background 0.12s var(--ease), color 0.12s var(--ease), box-shadow 0.12s var(--ease);
}

.seg-btn:hover {
  color: var(--text-strong);
}

.seg-btn.active,
.seg-btn[aria-pressed="true"] {
  background: var(--bg-elevated);
  color: var(--text-strong);
  box-shadow: var(--shadow-sm);
}

/* Toast Notification */
.toast {
  position: fixed;
  left: 50%;
  bottom: 24px;
  transform: translateX(-50%) translateY(14px);
  z-index: 120;
  padding: 9px 16px;
  border-radius: var(--radius-pill);
  background: var(--text-strong);
  color: var(--bg-feed);
  font-size: 12.5px;
  font-weight: 600;
  box-shadow: var(--shadow-lg);
  opacity: 0;
  pointer-events: none;
  white-space: nowrap;
  max-width: calc(100vw - 32px);
  overflow: hidden;
  text-overflow: ellipsis;
  transition: opacity 0.16s var(--ease), transform 0.18s var(--ease);
}

.toast.show {
  opacity: 1;
  transform: translateX(-50%) translateY(0);
}

.lightbox.open ~ .toast {
  bottom: 78px;
}

/* Animations */
@keyframes mmFadeIn {
  from { opacity: 0; }
  to { opacity: 1; }
}

@keyframes mmPopIn {
  from { opacity: 0; transform: translateY(6px) scale(0.98); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}

/* ==========================================================================
   Responsive Layout
   ========================================================================== */

@media (max-width: 1080px) {
  .drawer {
    position: fixed;
    top: 0;
    right: 0;
    bottom: 0;
    z-index: 68;
    width: min(var(--drawer-w), 92vw);
    min-width: 0;
    border-left: 1px solid var(--border);
    box-shadow: var(--shadow-lg);
    transform: translateX(100%);
    opacity: 1;
    pointer-events: none;
  }

  .app.drawer-open .drawer {
    width: min(var(--drawer-w), 92vw);
    min-width: 0;
    transform: translateX(0);
    pointer-events: auto;
  }
}

@media (max-width: 900px) {
  #msgSearch {
    width: 136px;
  }

  #standaloneLink {
    display: none !important;
  }
}

@media (max-width: 720px) {
  :root {
    --msg-px: 12px;
    --msg-gutter-w: 36px;
    --avatar-size: 34px;
    --topbar-h: 52px;
  }

  .mobile-only {
    display: inline-flex;
  }

  .sidebar {
    position: fixed;
    top: 0;
    left: 0;
    bottom: 0;
    z-index: 70;
    width: min(312px, 88vw);
    min-width: 0;
    transform: translateX(-100%);
    box-shadow: var(--shadow-lg);
    border-right: 1px solid var(--border);
  }

  .app.sidebar-collapsed .sidebar {
    width: min(312px, 88vw);
    min-width: 0;
    opacity: 1;
    border-right-width: 1px;
    transform: translateX(-100%);
    pointer-events: none;
  }

  .app.mobile-sidebar-open .sidebar {
    transform: translateX(0);
    opacity: 1;
    pointer-events: auto;
  }

  .app.mobile-sidebar-open .mobile-backdrop {
    opacity: 1;
    pointer-events: auto;
  }

  .topbar {
    padding: 0 8px;
    gap: 6px;
  }

  .tb-left {
    gap: 6px;
    min-width: 0;
    flex: 1;
  }

  .tb-heading {
    min-width: 64px;
    flex: 1;
  }

  .tb-title {
    font-size: 13.5px;
  }

  .tb-sub {
    display: none;
  }

  .tb-right {
    gap: 2px;
  }

  .tb-search-group {
    height: 30px;
    padding: 0 3px 0 7px;
    gap: 2px;
  }

  .tb-search-icon {
    display: none;
  }

  #msgSearch {
    width: 68px;
    min-width: 44px;
    font-size: 12px;
  }

  .match-counter {
    display: none;
  }

  #themeQuickBtn {
    display: none;
  }

  .filter-bar {
    padding: 7px 10px;
  }

  .msg {
    gap: 9px;
  }

  .reply-spine {
    width: 22px;
    margin-left: -26px;
  }

  .msg-actions {
    top: -12px;
    right: 8px;
  }

  .feed-fab {
    right: 8px;
    bottom: 10px;
    gap: 5px;
  }

  .fab-btn {
    width: 32px;
    height: 32px;
    opacity: 0.88;
  }

  .fab-btn:hover {
    opacity: 1;
  }

  .fab-btn svg {
    width: 14px;
    height: 14px;
  }

  .lb-stage {
    padding: 12px 10px;
  }

  #lbContent img,
  #lbContent video {
    max-width: calc(100vw - 20px);
    max-height: calc(100vh - 150px);
  }

  #lbPrevBtn,
  #lbNextBtn {
    width: 36px;
    height: 36px;
  }

  #lbPrevBtn { left: 8px; }
  #lbNextBtn { right: 8px; }

  .popover {
    left: 50%;
    transform: translateX(-50%);
    bottom: 16px;
    width: calc(100vw - 24px);
  }
}

/* Reduced Motion */
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
}
`;

export function buildViewerCss(): string {
    return VIEWER_CSS.trim();
}
