/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { buildViewerScript } from "./clientScript";
import { buildViewerCss } from "./styles";

export interface ArchiveViewerAttachment {
    filename: string;
    sizeLabel: string;
    src: string;
    kind: "image" | "video" | "audio" | "file";
    isVoice: boolean;
    duration: string;
}

export interface ArchiveViewerEmbed {
    title: string;
    description: string;
    url: string;
    authorName: string;
    footerText: string;
    color: string;
}

export interface ArchiveViewerReaction {
    name: string;
    count: number;
}

export interface ArchiveViewerMessage {
    id: string;
    channelId: string;
    channelName: string;
    authorId: string;
    authorName: string;
    authorHandle: string;
    authorAvatar: string;
    content: string;
    timestamp: string;
    edited: boolean;
    pinned: boolean;
    replyId: string;
    attachments: ArchiveViewerAttachment[];
    embeds: ArchiveViewerEmbed[];
    reactions: ArchiveViewerReaction[];
}

export interface ArchiveViewerChat {
    id: string;
    name: string;
    messageCount: number;
    skippedReason: string;
    filename: string;
    preview: string;
    messages: ArchiveViewerMessage[];
}

export interface ArchiveViewerData {
    title: string;
    scopeLabel: string;
    exportedAt: string;
    totalMessages: number;
    chats: ArchiveViewerChat[];
}

export interface ArchiveViewerShellParts {
    prefix: string;
    suffix: string;
}

export interface StandaloneStaticUpgrade {
    css: string;
    js: string;
}

function escapeHtmlText(value: string): string {
    return value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

export function escapeEmbeddedJson(value: unknown): string {
    return JSON.stringify(value)
        .replace(/</g, "\\u003c")
        .replace(/\u2028/g, "\\u2028")
        .replace(/\u2029/g, "\\u2029");
}

function svgIcon(paths: string, size = 16): string {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
}

const ICONS = {
    archive: svgIcon('<rect x="3" y="4" width="18" height="4" rx="1"></rect><path d="M5 8v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8"></path><path d="M10 12h4"></path>', 16),
    panelLeft: svgIcon('<rect x="3" y="3" width="18" height="18" rx="2"></rect><path d="M9 3v18"></path>', 16),
    panelRight: svgIcon('<rect x="3" y="3" width="18" height="18" rx="2"></rect><path d="M15 3v18"></path>', 16),
    search: svgIcon('<circle cx="11" cy="11" r="7"></circle><path d="m20 20-3.5-3.5"></path>', 15),
    command: svgIcon('<path d="M18 3a3 3 0 0 0-3 3v12a3 3 0 0 0 3 3 3 3 0 0 0 3-3 3 3 0 0 0-3-3H6a3 3 0 0 0-3 3 3 3 0 0 0 3 3 3 3 0 0 0 3-3V6a3 3 0 0 0-3-3 3 3 0 0 0-3 3 3 3 0 0 0 3 3h12a3 3 0 0 0 3-3 3 3 0 0 0-3-3z"></path>', 15),
    filter: svgIcon('<line x1="4" y1="6" x2="20" y2="6"></line><line x1="7" y1="12" x2="17" y2="12"></line><line x1="10" y1="18" x2="14" y2="18"></line>', 16),
    theme: svgIcon('<circle cx="12" cy="12" r="4"></circle><path d="M12 2v2"></path><path d="M12 20v2"></path><path d="m4.93 4.93 1.41 1.41"></path><path d="m17.66 17.66 1.41 1.41"></path><path d="M2 12h2"></path><path d="M20 12h2"></path><path d="m6.34 17.66-1.41 1.41"></path><path d="m19.07 4.93-1.41 1.41"></path>', 16),
    settings: svgIcon('<circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09c-.66 0-1.25.4-1.51 1z"></path>', 15),
    keyboard: svgIcon('<rect x="2" y="5" width="20" height="14" rx="2"></rect><path d="M6 9h.01"></path><path d="M10 9h.01"></path><path d="M14 9h.01"></path><path d="M18 9h.01"></path><path d="M7 13h.01"></path><path d="M11 13h.01"></path><path d="M15 13h.01"></path><path d="M8 16h8"></path>', 15),
    externalLink: svgIcon('<path d="M15 3h6v6"></path><path d="M10 14 21 3"></path><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>', 13),
    chevronUp: svgIcon('<path d="m18 15-6-6-6 6"></path>', 14),
    chevronDown: svgIcon('<path d="m6 9 6 6 6-6"></path>', 14),
    chevronLeft: svgIcon('<path d="m15 18-6-6 6-6"></path>', 20),
    chevronRight: svgIcon('<path d="m9 18 6-6-6-6"></path>', 20),
    arrowLeft: svgIcon('<path d="m12 19-7-7 7-7"></path><path d="M19 12H5"></path>', 13),
    arrowUp: svgIcon('<path d="m5 12 7-7 7 7"></path><path d="M12 19V5"></path>', 15),
    arrowDown: svgIcon('<path d="M12 5v14"></path><path d="m19 12-7 7-7-7"></path>', 15),
    close: svgIcon('<path d="M18 6 6 18"></path><path d="m6 6 12 12"></path>', 16),
    closeSm: svgIcon('<path d="M18 6 6 18"></path><path d="m6 6 12 12"></path>', 13),
    calendar: svgIcon('<rect x="3" y="4" width="18" height="18" rx="2"></rect><path d="M16 2v4"></path><path d="M8 2v4"></path><path d="M3 10h18"></path>', 15),
    zoomIn: svgIcon('<circle cx="11" cy="11" r="7"></circle><path d="m20 20-3.5-3.5"></path><path d="M11 8v6"></path><path d="M8 11h6"></path>', 16),
    download: svgIcon('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><path d="m7 10 5 5 5-5"></path><path d="M12 15V3"></path>', 16),
    locate: svgIcon('<circle cx="12" cy="12" r="7"></circle><circle cx="12" cy="12" r="2"></circle><path d="M12 2v3"></path><path d="M12 19v3"></path><path d="M2 12h3"></path><path d="M19 12h3"></path>', 14),
    star: svgIcon('<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>', 13),
    rotateCcw: svgIcon('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"></path><path d="M3 3v5h5"></path>', 13),
};

export function buildViewerShellParts(
    title: string,
    initialTheme: "dark" | "light" = "dark"
): ArchiveViewerShellParts {
    const themeAttr = initialTheme === "light" ? "light" : "dark";
    const css = buildViewerCss();
    const script = buildViewerScript();

    const prefix = `<!DOCTYPE html>
<html lang="en" data-theme="${themeAttr}" data-density="cozy" data-dir="auto" data-font="14" data-time="24h">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtmlText(title)}</title>
<style>
${css}
</style>
</head>
<body>
<div class="app">
  <div id="sidebarBackdrop" class="mobile-backdrop" aria-hidden="true"></div>
  <aside id="sidebar" class="sidebar" aria-label="Chats">
    <div class="sb-top">
      <div class="sb-brand">
        <div class="sb-brand-mark" aria-hidden="true">${ICONS.archive}</div>
        <div class="sb-brand-copy">
          <div id="archiveTitle" class="sb-title">Discord Archive</div>
          <div id="archiveMeta" class="sb-meta"></div>
        </div>
        <button id="sidebarCloseBtn" class="icon-btn mobile-only" type="button" title="Close sidebar" aria-label="Close sidebar">${ICONS.close}</button>
      </div>
      <div class="sb-search-wrap">
        <span class="sb-search-icon" aria-hidden="true">${ICONS.search}</span>
        <input id="chatSearch" type="search" placeholder="Find a chat..." aria-label="Filter chats" autocomplete="off" />
        <button id="quickSwitcherBtn" class="icon-btn" type="button" title="Quick switcher (Ctrl+K)" aria-label="Quick switcher">${ICONS.command}</button>
      </div>
      <div class="sb-toolbar">
        <select id="chatSort" aria-label="Sort chats">
          <option value="count">Most msgs</option>
          <option value="recent">Recent</option>
          <option value="name">Name</option>
          <option value="media">Media</option>
        </select>
        <button id="hideSkippedBtn" class="chip-toggle" type="button" aria-pressed="false" title="Hide skipped chats">No skipped</button>
        <button id="favoritesOnlyBtn" class="chip-toggle" type="button" aria-pressed="false" title="Show starred chats only">${ICONS.star}<span>Starred</span></button>
      </div>
    </div>
    <div id="singleChatPanel" class="sb-single-panel"></div>
    <div id="chatList" class="sb-list" role="navigation" aria-label="Conversation list"></div>
    <button id="sidebarLoadMore" class="sb-load-more" type="button" style="display:none">Load more chats</button>
    <div class="sb-footer">
      <button id="shortcutsBtn" class="icon-btn-label" type="button" title="Keyboard shortcuts (?)" aria-label="Keyboard shortcuts">${ICONS.keyboard}<span>Keys</span></button>
      <button id="settingsBtn" class="icon-btn-label" type="button" title="Display settings" aria-label="Display settings" aria-haspopup="true" aria-expanded="false">${ICONS.settings}<span>Display</span></button>
      <button id="themeCycleBtn" class="icon-btn-label" type="button" title="Cycle theme" aria-label="Cycle theme">${ICONS.theme}<span>Theme</span></button>
    </div>
  </aside>
  <section class="main">
    <header class="topbar">
      <div class="tb-left">
        <button id="sidebarToggleBtn" class="icon-btn" type="button" title="Toggle sidebar (B)" aria-label="Toggle sidebar">${ICONS.panelLeft}</button>
        <div class="tb-heading">
          <div id="activeChatName" class="tb-title">Select a chat</div>
          <div id="activeChatMeta" class="tb-sub"></div>
        </div>
        <a id="standaloneLink" class="btn-ghost" target="_blank" rel="noopener noreferrer" style="display:none" title="Open standalone transcript">${ICONS.externalLink}<span>Standalone</span></a>
      </div>
      <div class="tb-right">
        <button id="backToSearchBtn" class="pill pill-accent" type="button" style="display:none">${ICONS.arrowLeft}<span>Back to Search</span></button>
        <div class="tb-search-group">
          <span class="tb-search-icon" aria-hidden="true">${ICONS.search}</span>
          <input id="msgSearch" type="search" placeholder="Search messages... (/)" aria-label="Search messages" autocomplete="off" />
          <span id="matchCounter" class="match-counter" aria-live="polite"></span>
          <button id="prevMatchBtn" class="icon-btn-sm" type="button" title="Previous match (Shift+Enter)" aria-label="Previous match">${ICONS.chevronUp}</button>
          <button id="nextMatchBtn" class="icon-btn-sm" type="button" title="Next match (Enter)" aria-label="Next match">${ICONS.chevronDown}</button>
          <button id="clearSearchBtn" class="icon-btn-sm" type="button" title="Clear search" aria-label="Clear search">${ICONS.closeSm}</button>
        </div>
        <button id="filterToggleBtn" class="icon-btn" type="button" title="Toggle filters" aria-label="Toggle filters" aria-expanded="false">${ICONS.filter}</button>
        <button id="drawerToggleBtn" class="icon-btn" type="button" title="Toggle info panel (D)" aria-label="Toggle info panel" aria-expanded="false">${ICONS.panelRight}</button>
        <button id="themeQuickBtn" class="icon-btn" type="button" title="Cycle theme" aria-label="Cycle theme">${ICONS.theme}</button>
      </div>
    </header>
    <div id="filterBar" class="filter-bar">
      <div class="filter-pills" role="group" aria-label="Filter messages by type">
        <button class="pill active" type="button" data-kind="all">All</button>
        <button class="pill" type="button" data-kind="image">Images</button>
        <button class="pill" type="button" data-kind="video">Videos</button>
        <button class="pill" type="button" data-kind="audio">Voice</button>
        <button class="pill" type="button" data-kind="file">Files</button>
        <button class="pill" type="button" data-kind="link">Links</button>
        <button class="pill" type="button" data-kind="pinned">Pinned</button>
        <button class="pill" type="button" data-kind="reply">Replies</button>
        <button class="pill" type="button" data-kind="starred">Starred</button>
      </div>
      <div class="filter-extras">
        <select id="authorFilter" aria-label="Filter by author">
          <option value="">All authors</option>
        </select>
        <input id="dateFrom" type="date" aria-label="Start date" title="From date" />
        <input id="dateTo" type="date" aria-label="End date" title="To date" />
        <button id="sortOrderBtn" class="pill" type="button" title="Toggle chronological order">Oldest first</button>
        <button id="resetFiltersBtn" class="btn-ghost-sm" type="button">${ICONS.rotateCcw}<span>Reset</span></button>
      </div>
    </div>
    <div class="feed-wrap">
      <div id="stickyDate" class="sticky-date" aria-hidden="true"></div>
      <div id="feed" class="feed" role="log" aria-label="Messages"></div>
      <div id="feedFab" class="feed-fab">
        <button id="jumpTopBtn" class="fab-btn" type="button" title="Jump to top" aria-label="Jump to top">${ICONS.arrowUp}</button>
        <button id="jumpDateBtn" class="fab-btn" type="button" title="Jump to date" aria-label="Jump to date">${ICONS.calendar}</button>
        <input id="jumpDateInput" class="fab-date-input" type="date" tabindex="-1" aria-hidden="true" />
        <button id="jumpBottomBtn" class="fab-btn" type="button" title="Jump to bottom" aria-label="Jump to bottom">${ICONS.arrowDown}</button>
      </div>
    </div>
  </section>
  <aside id="drawer" class="drawer" aria-label="Chat information">
    <div class="drawer-head">
      <div id="drawerTitle" class="drawer-title">Chat Info</div>
      <button id="drawerCloseBtn" class="icon-btn" type="button" title="Close info panel" aria-label="Close info panel">${ICONS.close}</button>
    </div>
    <div class="drawer-tabs" role="tablist" aria-label="Info sections">
      <button class="drawer-tab active" type="button" role="tab" aria-selected="true" data-tab="overview">Overview</button>
      <button class="drawer-tab" type="button" role="tab" aria-selected="false" data-tab="media">Media</button>
      <button class="drawer-tab" type="button" role="tab" aria-selected="false" data-tab="files">Files</button>
      <button class="drawer-tab" type="button" role="tab" aria-selected="false" data-tab="saved">Saved</button>
    </div>
    <div id="drawerBody" class="drawer-body"></div>
  </aside>
</div>
<div id="lightbox" class="lightbox" role="dialog" aria-modal="true" aria-label="Media viewer">
  <div class="lb-topbar">
    <div class="lb-topbar-left">
      <span id="lbCounter" class="lb-counter"></span>
      <span id="lbTitle" class="lb-title"></span>
    </div>
    <div class="lb-topbar-actions">
      <button id="lbJumpBtn" class="icon-btn-label" type="button" title="Jump to message" aria-label="Jump to message">${ICONS.locate}<span>Jump</span></button>
      <button id="lbZoomBtn" class="icon-btn" type="button" title="Toggle zoom (Z)" aria-label="Toggle zoom">${ICONS.zoomIn}</button>
      <a id="lbDownloadLink" class="icon-btn" target="_blank" rel="noopener noreferrer" download title="Open or download" aria-label="Download">${ICONS.download}</a>
      <button id="lbCloseBtn" class="icon-btn" type="button" title="Close (Esc)" aria-label="Close">${ICONS.close}</button>
    </div>
  </div>
  <div class="lb-stage">
    <button id="lbPrevBtn" class="icon-btn lb-nav lb-prev" type="button" title="Previous media (Left arrow)" aria-label="Previous media">${ICONS.chevronLeft}</button>
    <div id="lbContent" class="lb-content"></div>
    <button id="lbNextBtn" class="icon-btn lb-nav lb-next" type="button" title="Next media (Right arrow)" aria-label="Next media">${ICONS.chevronRight}</button>
  </div>
  <div class="lb-footer">
    <div id="lbCaption" class="lb-caption"></div>
    <div id="lbMeta" class="lb-meta"></div>
  </div>
</div>
<div id="quickModal" class="modal-overlay" role="dialog" aria-modal="true" aria-label="Quick switcher">
  <div class="modal-card qs-card">
    <div class="qs-input-wrap">
      <span class="qs-search-icon" aria-hidden="true">${ICONS.search}</span>
      <input id="qsInput" type="search" placeholder="Jump to a chat or run a command..." aria-label="Quick switcher search" autocomplete="off" />
    </div>
    <div id="qsList" class="qs-list" role="listbox"></div>
    <div class="qs-hint">Arrow keys to navigate · Enter to select · Esc to close</div>
  </div>
</div>
<div id="settingsPopover" class="popover" role="dialog" aria-label="Display settings">
  <div class="pop-section">
    <div class="pop-label">Theme</div>
    <div class="theme-swatches">
      <button type="button" class="theme-swatch" data-theme-opt="dark"><span class="swatch-dot swatch-dark"></span>Dark</button>
      <button type="button" class="theme-swatch" data-theme-opt="midnight"><span class="swatch-dot swatch-midnight"></span>Midnight</button>
      <button type="button" class="theme-swatch" data-theme-opt="light"><span class="swatch-dot swatch-light"></span>Light</button>
      <button type="button" class="theme-swatch" data-theme-opt="sepia"><span class="swatch-dot swatch-sepia"></span>Sepia</button>
    </div>
  </div>
  <div class="pop-section">
    <div class="pop-label">Density</div>
    <div class="seg-group">
      <button type="button" class="seg-btn" data-density-opt="cozy">Cozy</button>
      <button type="button" class="seg-btn" data-density-opt="compact">Compact</button>
    </div>
  </div>
  <div class="pop-section">
    <div class="pop-label">Font Size</div>
    <div class="seg-group">
      <button type="button" class="seg-btn" data-font-opt="13">13px</button>
      <button type="button" class="seg-btn" data-font-opt="14">14px</button>
      <button type="button" class="seg-btn" data-font-opt="15">15px</button>
      <button type="button" class="seg-btn" data-font-opt="16">16px</button>
    </div>
  </div>
  <div class="pop-section">
    <div class="pop-label">Text Direction</div>
    <div class="seg-group">
      <button type="button" class="seg-btn" data-dir-opt="auto">Auto</button>
      <button type="button" class="seg-btn" data-dir-opt="ltr">LTR</button>
      <button type="button" class="seg-btn" data-dir-opt="rtl">RTL</button>
    </div>
  </div>
  <div class="pop-section">
    <div class="pop-label">Time Format</div>
    <div class="seg-group">
      <button type="button" class="seg-btn" data-time-opt="24h">24-hour</button>
      <button type="button" class="seg-btn" data-time-opt="12h">12-hour</button>
    </div>
  </div>
  <div class="pop-section pop-footer">
    <button id="resetPrefsBtn" class="btn-ghost-sm" type="button">${ICONS.rotateCcw}<span>Reset preferences</span></button>
  </div>
</div>
<div id="shortcutsModal" class="modal-overlay" role="dialog" aria-modal="true" aria-label="Keyboard shortcuts">
  <div class="modal-card sc-card">
    <div class="sc-head">
      <div class="sc-title">Keyboard Shortcuts</div>
      <button id="shortcutsCloseBtn" class="icon-btn" type="button" aria-label="Close shortcuts">${ICONS.close}</button>
    </div>
    <div class="sc-list">
      <div class="sc-row"><span>Quick switcher</span><span class="sc-keys"><kbd class="sc-kbd">Ctrl</kbd><kbd class="sc-kbd">K</kbd></span></div>
      <div class="sc-row"><span>Search messages</span><span class="sc-keys"><kbd class="sc-kbd">/</kbd></span></div>
      <div class="sc-row"><span>Next / previous match</span><span class="sc-keys"><kbd class="sc-kbd">Enter</kbd><kbd class="sc-kbd">Shift+Enter</kbd></span></div>
      <div class="sc-row"><span>Toggle sidebar</span><span class="sc-keys"><kbd class="sc-kbd">B</kbd></span></div>
      <div class="sc-row"><span>Toggle info drawer</span><span class="sc-keys"><kbd class="sc-kbd">D</kbd></span></div>
      <div class="sc-row"><span>Lightbox navigate</span><span class="sc-keys"><kbd class="sc-kbd">Left</kbd><kbd class="sc-kbd">Right</kbd></span></div>
      <div class="sc-row"><span>Lightbox zoom</span><span class="sc-keys"><kbd class="sc-kbd">Z</kbd></span></div>
      <div class="sc-row"><span>Close overlay</span><span class="sc-keys"><kbd class="sc-kbd">Esc</kbd></span></div>
      <div class="sc-row"><span>Show shortcuts</span><span class="sc-keys"><kbd class="sc-kbd">?</kbd></span></div>
    </div>
  </div>
</div>
<div id="toast" class="toast" role="status" aria-live="polite"></div>
<script id="mm-archive-data" type="application/json">`;

    const suffix = `</script>
<script>
${script}
</script>
</body>
</html>`;

    return { prefix, suffix };
}

export function buildArchiveHtml(
    data: ArchiveViewerData,
    initialTheme: "dark" | "light" = "dark"
): string {
    const { prefix, suffix } = buildViewerShellParts(
        `${data.title} — Discord Chat Archive`,
        initialTheme
    );
    return `${prefix}${escapeEmbeddedJson(data)}${suffix}`;
}

export function buildStandaloneStaticUpgrade(): StandaloneStaticUpgrade {
    const css = `
  :root,
  html[data-theme="dark"] {
    color-scheme: dark;
    --bg: #1e2024;
    --bg-alt: #18191d;
    --bg-hover: rgba(255, 255, 255, 0.045);
    --text: #e2e4e9;
    --text-strong: #f6f7f9;
    --muted: #9aa0ab;
    --border: rgba(255, 255, 255, 0.09);
    --accent: #5865f2;
    --accent-soft: rgba(88, 101, 242, 0.18);
    --chip: #272a30;
    --link: #5eb0ff;
    --warn: #f0b232;
    --shadow: 0 8px 28px rgba(0, 0, 0, 0.4);
  }
  html[data-theme="midnight"] {
    color-scheme: dark;
    --bg: #07080a;
    --bg-alt: #0e1014;
    --bg-hover: rgba(255, 255, 255, 0.05);
    --text: #e4e7ed;
    --text-strong: #ffffff;
    --muted: #8b929f;
    --border: rgba(255, 255, 255, 0.1);
    --accent: #6875ff;
    --accent-soft: rgba(104, 117, 255, 0.2);
    --chip: #161920;
    --link: #6ab7ff;
    --warn: #f5b942;
    --shadow: 0 10px 32px rgba(0, 0, 0, 0.72);
  }
  html[data-theme="light"] {
    color-scheme: light;
    --bg: #ffffff;
    --bg-alt: #f4f6f8;
    --bg-hover: rgba(15, 23, 42, 0.035);
    --text: #272b33;
    --text-strong: #0d1117;
    --muted: #5f6672;
    --border: rgba(15, 23, 42, 0.1);
    --accent: #4f5be8;
    --accent-soft: rgba(79, 91, 232, 0.12);
    --chip: #ebedf2;
    --link: #0b63d1;
    --warn: #b47708;
    --shadow: 0 8px 24px rgba(15, 23, 42, 0.1);
  }
  html[data-theme="sepia"] {
    color-scheme: light;
    --bg: #f4efe6;
    --bg-alt: #ece5d8;
    --bg-hover: rgba(68, 49, 25, 0.055);
    --text: #3a3026;
    --text-strong: #1f1912;
    --muted: #766654;
    --border: rgba(68, 49, 25, 0.14);
    --accent: #8c5a2b;
    --accent-soft: rgba(140, 90, 43, 0.14);
    --chip: #e4dbc9;
    --link: #2f6396;
    --warn: #9a6412;
    --shadow: 0 8px 24px rgba(58, 48, 38, 0.12);
  }
  * { box-sizing: border-box; }
  html { scroll-behavior: smooth; }
  body {
    margin: 0;
    font-family: "gg sans", "Inter", "IBM Plex Sans Arabic", "Noto Sans Arabic", "Segoe UI", "Noto Sans", system-ui, sans-serif;
    background: var(--bg);
    color: var(--text);
    line-height: 1.5;
    font-size: 14px;
    -webkit-font-smoothing: antialiased;
  }
  header {
    position: sticky;
    top: 0;
    z-index: 20;
    background: var(--bg-alt);
    border-bottom: 1px solid var(--border);
    padding: 12px 20px;
    backdrop-filter: blur(12px);
  }
  .header-top {
    max-width: 960px;
    margin: 0 auto 10px;
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
  }
  h1 {
    margin: 0;
    font-size: 17px;
    font-weight: 700;
    color: var(--text-strong);
    unicode-bidi: plaintext;
    text-align: start;
  }
  .meta-line { font-size: 12px; color: var(--muted); }
  .controls {
    max-width: 960px;
    margin: 0 auto;
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
  }
  input, select, button {
    background: var(--bg);
    color: var(--text-strong);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 7px 11px;
    font: inherit;
    font-size: 13px;
    transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease;
  }
  input:focus-visible, select:focus-visible, button:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 1px;
  }
  input { flex: 1; min-width: 200px; }
  button { cursor: pointer; background: var(--accent); color: #fff; border-color: transparent; font-weight: 600; }
  button:hover { filter: brightness(1.06); }
  button.secondary { background: var(--chip); color: var(--text-strong); border-color: var(--border); }
  button.secondary:hover { background: var(--accent-soft); border-color: var(--accent); filter: none; }
  main { max-width: 960px; margin: 0 auto; padding: 14px 16px 64px; }
  .count-banner {
    font-size: 12px;
    color: var(--muted);
    margin: 0 0 12px;
    padding: 6px 10px;
    border-radius: 8px;
    background: var(--bg-alt);
    border: 1px solid var(--border);
    display: inline-block;
  }
  .msg {
    display: flex;
    gap: 14px;
    padding: 8px 12px;
    border-radius: 10px;
    transition: background-color 120ms ease;
  }
  .msg:hover { background: var(--bg-hover); }
  .msg-left { flex-shrink: 0; padding-top: 2px; }
  .avatar, .avatar-fallback {
    width: 38px;
    height: 38px;
    border-radius: 50%;
    object-fit: cover;
  }
  .avatar-fallback {
    background: var(--accent);
    color: #fff;
    font-weight: 700;
    font-size: 13px;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .msg-body { flex: 1; min-width: 0; }
  .msg-meta { display: flex; flex-wrap: wrap; align-items: baseline; gap: 6px; margin-bottom: 3px; }
  .author { font-weight: 650; color: var(--text-strong); unicode-bidi: plaintext; }
  .handle, .ts, .edited { font-size: 12px; color: var(--muted); direction: ltr; unicode-bidi: isolate; }
  .channel-badge, .pin-badge {
    font-size: 11px;
    padding: 1px 7px;
    border-radius: 999px;
    background: var(--chip);
    color: var(--muted);
    border: 1px solid var(--border);
  }
  .pin-badge { color: var(--warn); }
  .jump-btn {
    display: none;
    align-items: center;
    margin-left: auto;
    padding: 2px 9px;
    font-size: 11px;
    border-radius: 6px;
    background: var(--chip);
    color: var(--text-strong);
    border: 1px solid var(--border);
  }
  .jump-btn:hover { background: var(--accent); color: #fff; border-color: var(--accent); filter: none; }
  body.is-filtering .jump-btn { display: inline-flex; }
  .reply-ref {
    font-size: 12px;
    color: var(--muted);
    margin-bottom: 4px;
    padding-left: 8px;
    border-left: 2px solid var(--border);
    direction: ltr;
    unicode-bidi: isolate;
  }
  .reply-jump { cursor: pointer; }
  .reply-jump:hover { color: var(--text-strong); border-left-color: var(--accent); }
  @keyframes msgJumpFlash {
    0% { background: var(--accent-soft); box-shadow: inset 3px 0 0 var(--accent); }
    100% { background: transparent; box-shadow: inset 3px 0 0 transparent; }
  }
  .msg-jump-highlight { animation: msgJumpFlash 2.2s ease-out; }
  .content {
    white-space: pre-wrap;
    word-break: break-word;
    unicode-bidi: plaintext;
    text-align: start;
    line-height: 1.55;
  }
  .muted-empty { color: var(--muted); }
  .attachments, .embeds, .reactions { margin-top: 8px; display: flex; flex-wrap: wrap; gap: 8px; }
  .att-image-wrap, .att-video-wrap { display: flex; flex-direction: column; gap: 4px; max-width: 440px; }
  .att-image {
    max-width: 380px;
    max-height: 290px;
    border-radius: 10px;
    cursor: zoom-in;
    object-fit: contain;
    background: var(--chip);
    border: 1px solid var(--border);
    transition: transform 140ms ease;
  }
  .att-image:hover { transform: scale(1.01); }
  .att-video { max-width: 440px; max-height: 320px; border-radius: 10px; background: #000; border: 1px solid var(--border); }
  .att-voice {
    display: flex;
    flex-direction: column;
    gap: 6px;
    background: var(--bg-alt);
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 9px 12px;
    max-width: 380px;
    width: 100%;
  }
  .att-voice-head { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; font-size: 12px; color: var(--muted); }
  .voice-badge { font-weight: 700; color: var(--text-strong); }
  .voice-dur {
    font-family: ui-monospace, "JetBrains Mono", "SFMono-Regular", monospace;
    font-size: 11px;
    color: var(--text-strong);
    background: var(--chip);
    padding: 1px 6px;
    border-radius: 5px;
    direction: ltr;
    unicode-bidi: isolate;
  }
  .att-audio { width: 100%; height: 34px; }
  .att-caption, .att-file {
    font-size: 12px;
    color: var(--muted);
    background: var(--chip);
    border: 1px solid var(--border);
    padding: 6px 10px;
    border-radius: 8px;
    direction: ltr;
    unicode-bidi: isolate;
  }
  .att-caption a, .att-file a, .att-voice-head a, .embed-title a { color: var(--link); text-decoration: none; }
  .att-caption a:hover, .att-file a:hover, .att-voice-head a:hover, .embed-title a:hover { text-decoration: underline; }
  .embed {
    background: var(--bg-alt);
    border: 1px solid var(--border);
    border-left: 4px solid var(--accent);
    border-radius: 6px;
    padding: 10px 14px;
    max-width: 540px;
    width: 100%;
  }
  .embed-author, .embed-footer { font-size: 11px; color: var(--muted); unicode-bidi: plaintext; text-align: start; }
  .embed-footer { margin-top: 6px; }
  .embed-title { font-weight: 650; color: var(--text-strong); margin: 2px 0 4px; unicode-bidi: plaintext; text-align: start; }
  .embed-desc { font-size: 13px; white-space: pre-wrap; unicode-bidi: plaintext; text-align: start; }
  .reaction {
    font-size: 12px;
    padding: 2px 9px;
    border-radius: 999px;
    background: var(--chip);
    border: 1px solid var(--border);
    color: var(--text);
  }
  #lightbox {
    display: none;
    position: fixed;
    inset: 0;
    background: rgba(6, 7, 10, 0.92);
    z-index: 100;
    align-items: center;
    justify-content: center;
    flex-direction: column;
    gap: 12px;
    padding: 24px;
    backdrop-filter: blur(8px);
  }
  #lightbox.open { display: flex; }
  #lightbox img { max-width: 92vw; max-height: 82vh; border-radius: 10px; box-shadow: var(--shadow); cursor: zoom-in; }
  #lightbox.zoomed { overflow: auto; justify-content: flex-start; }
  #lightbox.zoomed img { max-width: none; max-height: none; cursor: zoom-out; }
  #lightbox-caption { color: #f1f5f9; font-size: 13px; direction: ltr; unicode-bidi: isolate; text-align: center; }
  @media (max-width: 640px) {
    header { padding: 10px 12px; }
    main { padding: 10px 8px 48px; }
    .msg { gap: 10px; padding: 8px; }
    .att-image { max-width: 100%; }
  }
  @media (prefers-reduced-motion: reduce) {
    html { scroll-behavior: auto; }
    .msg, .att-image, input, select, button { transition: none; }
    .msg-jump-highlight { animation: none; background: var(--accent-soft); }
  }
`.trim();

    const js = `
(function () {
  var THEMES = ["dark", "midnight", "light", "sepia"];
  var PREF_KEY = "mm_viewer_prefs_v2";
  var savedFilterState = null;
  var highlightTimer = null;
  var galleryImgs = [];
  var galleryIdx = -1;

  function loadTheme() {
    try {
      var raw = localStorage.getItem(PREF_KEY);
      if (!raw) return;
      var parsed = JSON.parse(raw);
      if (parsed && THEMES.indexOf(parsed.theme) !== -1) {
        document.documentElement.setAttribute("data-theme", parsed.theme);
      }
    } catch (_e) {}
  }

  function saveTheme(theme) {
    try {
      var raw = localStorage.getItem(PREF_KEY);
      var parsed = raw ? JSON.parse(raw) : {};
      if (!parsed || typeof parsed !== "object") parsed = {};
      parsed.theme = theme;
      localStorage.setItem(PREF_KEY, JSON.stringify(parsed));
    } catch (_e) {}
  }

  window.toggleTheme = function () {
    var root = document.documentElement;
    var cur = root.getAttribute("data-theme") || "dark";
    var idx = THEMES.indexOf(cur);
    var next = THEMES[(idx + 1) % THEMES.length];
    root.setAttribute("data-theme", next);
    saveTheme(next);
  };

  function collectGallery() {
    galleryImgs = Array.prototype.slice.call(document.querySelectorAll("#list img.att-image"));
  }

  function showGalleryAt(idx) {
    if (!galleryImgs.length) return;
    if (idx < 0) idx = galleryImgs.length - 1;
    if (idx >= galleryImgs.length) idx = 0;
    galleryIdx = idx;
    var img = galleryImgs[idx];
    var lb = document.getElementById("lightbox");
    document.getElementById("lightbox-img").src = img.getAttribute("src") || "";
    document.getElementById("lightbox-caption").textContent =
      (img.getAttribute("alt") || "") + " (" + (idx + 1) + " / " + galleryImgs.length + ")";
    lb.classList.remove("zoomed");
    lb.classList.add("open");
  }

  window.openLightbox = function (src, caption) {
    collectGallery();
    var idx = -1;
    for (var i = 0; i < galleryImgs.length; i++) {
      if (galleryImgs[i].src === src || galleryImgs[i].getAttribute("src") === src) {
        idx = i;
        break;
      }
    }
    var lb = document.getElementById("lightbox");
    document.getElementById("lightbox-img").src = src;
    if (idx !== -1) {
      galleryIdx = idx;
      document.getElementById("lightbox-caption").textContent =
        (caption || "") + " (" + (idx + 1) + " / " + galleryImgs.length + ")";
    } else {
      galleryIdx = -1;
      document.getElementById("lightbox-caption").textContent = caption || "";
    }
    lb.classList.remove("zoomed");
    lb.classList.add("open");
  };

  window.closeLightbox = function () {
    var lb = document.getElementById("lightbox");
    lb.classList.remove("open");
    lb.classList.remove("zoomed");
  };

  window.applyFilters = function (keepSaved) {
    var q = document.getElementById("q").value.trim().toLowerCase();
    var author = document.getElementById("authorFilter").value;
    var channel = document.getElementById("channelFilter").value;
    var isFiltering = Boolean(q || author || channel);
    document.body.classList.toggle("is-filtering", isFiltering);
    if (!keepSaved) {
      savedFilterState = null;
      document.getElementById("backToSearchBtn").style.display = "none";
    }
    var nodes = document.querySelectorAll("#list .msg");
    var shown = 0;
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      var ok = (!author || el.getAttribute("data-author") === author)
        && (!channel || el.getAttribute("data-channel") === channel)
        && (!q || (el.getAttribute("data-search") || "").indexOf(q) !== -1);
      el.style.display = ok ? "flex" : "none";
      if (ok) shown++;
    }
    document.getElementById("countBanner").textContent =
      "Showing " + shown.toLocaleString() + " of " + nodes.length.toLocaleString() + " messages";
  };

  window.jumpToMessage = function (msgId, saveSearch) {
    var qEl = document.getElementById("q");
    var authorEl = document.getElementById("authorFilter");
    var channelEl = document.getElementById("channelFilter");
    var q = qEl.value;
    var author = authorEl.value;
    var channel = channelEl.value;
    if (saveSearch && (q.trim() || author || channel)) {
      savedFilterState = { q: q, author: author, channel: channel };
    }
    qEl.value = "";
    authorEl.value = "";
    channelEl.value = "";
    window.applyFilters(true);
    document.getElementById("backToSearchBtn").style.display = savedFilterState ? "inline-flex" : "none";
    var target = document.getElementById("msg-" + msgId);
    if (!target) return;
    target.scrollIntoView({ behavior: "smooth", block: "center" });
    target.classList.remove("msg-jump-highlight");
    void target.offsetWidth;
    target.classList.add("msg-jump-highlight");
    if (highlightTimer) clearTimeout(highlightTimer);
    highlightTimer = setTimeout(function () {
      target.classList.remove("msg-jump-highlight");
    }, 2300);
  };

  window.restoreSearch = function () {
    if (!savedFilterState) return;
    document.getElementById("q").value = savedFilterState.q;
    document.getElementById("authorFilter").value = savedFilterState.author;
    document.getElementById("channelFilter").value = savedFilterState.channel;
    window.applyFilters(false);
    document.getElementById("backToSearchBtn").style.display = "none";
  };

  var lbImg = document.getElementById("lightbox-img");
  if (lbImg) {
    lbImg.addEventListener("click", function (e) {
      e.stopPropagation();
      document.getElementById("lightbox").classList.toggle("zoomed");
    });
  }

  document.addEventListener("keydown", function (e) {
    var lb = document.getElementById("lightbox");
    var lbOpen = lb && lb.classList.contains("open");
    if (lbOpen) {
      if (e.key === "Escape") {
        window.closeLightbox();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        showGalleryAt(galleryIdx + 1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        showGalleryAt(galleryIdx - 1);
      } else if (e.key === "z" || e.key === "Z") {
        lb.classList.toggle("zoomed");
      }
      return;
    }
    var tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : "";
    if (tag === "input" || tag === "textarea" || tag === "select") return;
    if (e.key === "/") {
      e.preventDefault();
      var qEl = document.getElementById("q");
      if (qEl) qEl.focus();
    }
  });

  loadTheme();
})();
`.trim();

    return { css, js };
}
