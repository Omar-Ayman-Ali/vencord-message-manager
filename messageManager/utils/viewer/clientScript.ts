/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

const VIEWER_SCRIPT = String.raw`(function () {
  "use strict";

  var dataEl = document.getElementById("mm-archive-data");
  var data = {};
  if (dataEl && dataEl.textContent) {
    try {
      data = JSON.parse(dataEl.textContent);
    } catch (_err) {
      data = {};
    }
  }

  var chats = Array.isArray(data.chats) ? data.chats : [];
  var COMBINED_ID = "__ALL__";
  var RENDER_BATCH = 300;
  var SIDEBAR_BATCH = 120;
  var DRAWER_BATCH = 120;
  var SAVED_BATCH = 100;
  var QS_LIMIT = 40;
  var GROUP_WINDOW_MS = 420000;
  var SPEEDS = [1, 1.25, 1.5, 2];
  var THEMES = ["dark", "midnight", "light", "sepia"];
  var AVATAR_COLORS = [
    "#5865f2", "#3ba55d", "#faa61a", "#eb459e", "#ed4245",
    "#00a8fc", "#9b59b6", "#1abc9c", "#e67e22", "#e91e63"
  ];

  // Bit flags for per-message indexed properties
  var F_IMAGE = 1;
  var F_VIDEO = 2;
  var F_AUDIO = 4;
  var F_FILE = 8;
  var F_VOICE = 16;
  var F_LINK = 32;
  var F_PINNED = 64;
  var F_REPLY = 128;

  var SVG_NS = "http://www.w3.org/2000/svg";
  var ICON_PATHS = {
    play: "M8 5v14l11-7z",
    pause: "M6 5h4v14H6zM14 5h4v14h-4z",
    download: "M12 3v12m0 0l-4-4m4 4l4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2",
    copy: "M9 9h10a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2zM5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1",
    check: "M20 6L9 17l-5-5",
    star: "M12 2l3.09 6.26L22 9.27l-5 4.87L18.18 22 12 18.27 5.82 22 7 14.14l-5-4.87 6.91-1.01L12 2z",
    hash: "M4 9h16M4 15h16M10 3L8 21M16 3l-2 18",
    jump: "M15 3h6v6M10 14L21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6",
    file: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6",
    pin: "M12 17v5M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16h14v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z",
    link: "M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71",
    chat: "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z",
    cmd: "M13 2L3 14h9l-1 8 10-12h-9l1-8z",
    external: "M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14L21 3",
    x: "M18 6L6 18M6 6l12 12",
    mic: "M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3zM19 10v2a7 7 0 0 1-14 0v-2M12 19v3",
    music: "M9 18V5l12-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM21 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z"
  };

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function makeIcon(name, size, filled) {
    var svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", String(size || 16));
    svg.setAttribute("height", String(size || 16));
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("fill", filled ? "currentColor" : "none");
    svg.setAttribute("stroke", filled ? "none" : "currentColor");
    svg.setAttribute("stroke-width", "1.85");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    var path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", ICON_PATHS[name] || ICON_PATHS.file);
    svg.appendChild(path);
    return svg;
  }

  function makeReplySpine() {
    var svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("class", "reply-spine");
    svg.setAttribute("viewBox", "0 0 34 18");
    svg.setAttribute("width", "34");
    svg.setAttribute("height", "18");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("fill", "none");
    var path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", "M12 18V9C12 5.686 14.686 3 18 3H34");
    path.setAttribute("stroke", "currentColor");
    path.setAttribute("stroke-width", "2");
    path.setAttribute("stroke-linecap", "round");
    svg.appendChild(path);
    return svg;
  }

  function hashStr(str) {
    var s = String(str || "");
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function avatarColor(seed) {
    return AVATAR_COLORS[hashStr(seed) % AVATAR_COLORS.length];
  }

  function getInitials(name) {
    var clean = String(name || "?").replace(/^(DM:|Group:)\s*/i, "").trim();
    if (!clean) return "?";
    var parts = clean.split(/\s+/).filter(Boolean);
    var result = "";
    if (parts.length >= 2) {
      var a = Array.from(parts[0])[0] || "";
      var b = Array.from(parts[1])[0] || "";
      result = a + b;
    } else {
      var chars = Array.from(parts[0]);
      result = (chars[0] || "") + (chars[1] || "");
    }
    return result.toUpperCase();
  }

  function isValidHexColor(color) {
    return typeof color === "string" && /^#[0-9a-fA-F]{3,8}$/.test(color.trim());
  }

  function safeExternalUrl(raw) {
    if (typeof raw !== "string") return "";
    var s = raw.trim();
    if (!s || s === "#" || /[\x00-\x1f\x7f]/.test(s)) return "";
    if (!/^https?:\/\//i.test(s)) return "";
    try {
      var parsed = new URL(s);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "";
      return parsed.href;
    } catch (_err) {
      return "";
    }
  }

  function safeMediaUrl(raw) {
    if (typeof raw !== "string") return "";
    var s = raw.trim();
    if (!s || s === "#" || /[\x00-\x1f\x7f\\]/.test(s)) return "";
    if (/^https?:\/\//i.test(s)) {
      return safeExternalUrl(s);
    }
    if (/^data:(image|video|audio)\/[a-zA-Z0-9.+\-]+(?:;[a-zA-Z0-9=+\-]+)*,/i.test(s)) {
      return s;
    }
    if (/^(\.\.?\/)?media\/[^?#]*$/i.test(s)) {
      var afterMedia = s.replace(/^(\.\.?\/)?media\//i, "");
      if (/(^|\/)\.\.(\/|$)/.test(afterMedia)) return "";
      return s;
    }
    return "";
  }

  function safeStandaloneUrl(raw) {
    if (typeof raw !== "string") return "";
    var s = raw.trim();
    if (!s || /[\x00-\x1f\x7f\\]/.test(s) || /^\/\//.test(s) || /^[a-zA-Z][a-zA-Z0-9+.\-]*:/.test(s)) {
      return "";
    }
    if (/(^|\/)\.\.(\/|$)/.test(s)) return "";
    if (!/\.html?$/i.test(s)) return "";
    return s;
  }

  function safeGet(key, fallback) {
    try {
      var v = window.localStorage.getItem(key);
      return v === null ? fallback : v;
    } catch (_err) {
      return fallback;
    }
  }

  function safeSet(key, val) {
    try {
      window.localStorage.setItem(key, val);
    } catch (_err) {
      // Ignore storage errors in restricted file:// contexts
    }
  }

  function safeRemove(key) {
    try {
      window.localStorage.removeItem(key);
    } catch (_err) {
      // Ignore storage errors
    }
  }

  function compareIds(a, b) {
    var sa = String(a || "");
    var sb = String(b || "");
    if (sa.length !== sb.length) return sa.length - sb.length;
    if (sa < sb) return -1;
    if (sa > sb) return 1;
    return 0;
  }

  function pad2(n) {
    return n < 10 ? "0" + n : String(n);
  }

  function computeDateKey(tsMs) {
    if (isNaN(tsMs)) return "";
    var d = new Date(tsMs);
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
  }

  function formatDuration(secs) {
    if (typeof secs !== "number" || !isFinite(secs) || secs < 0) return "0:00";
    var total = Math.floor(secs);
    var h = Math.floor(total / 3600);
    var m = Math.floor((total % 3600) / 60);
    var s = total % 60;
    if (h > 0) return h + ":" + pad2(m) + ":" + pad2(s);
    return m + ":" + pad2(s);
  }

  function parseDurationStr(val) {
    if (typeof val === "number" && isFinite(val) && val >= 0) return val;
    if (!val || typeof val !== "string") return 0;
    var trimmed = val.trim();
    if (!trimmed) return 0;
    if (/^\d+(?:\.\d+)?$/.test(trimmed)) return Number(trimmed);
    var parts = trimmed.split(":").map(Number);
    if (parts.some(function (n) { return isNaN(n) || n < 0; })) return 0;
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    return 0;
  }

  function formatShortDate(tsMs) {
    if (isNaN(tsMs)) return "";
    var d = new Date(tsMs);
    var now = new Date();
    var opts = d.getFullYear() === now.getFullYear()
      ? { month: "short", day: "numeric" }
      : { year: "numeric", month: "short", day: "numeric" };
    return d.toLocaleDateString(undefined, opts);
  }

  function formatDateHeading(tsMs, fallback) {
    if (isNaN(tsMs)) return fallback || "Unknown Date";
    return new Date(tsMs).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
  }

  function formatTime(tsMs) {
    if (isNaN(tsMs)) return "";
    return new Date(tsMs).toLocaleTimeString(undefined, {
      hour: "2-digit",
      minute: "2-digit",
      hour12: prefs.time === "12h"
    });
  }

  function formatDateTime(tsMs, fallback) {
    if (isNaN(tsMs)) return fallback || "";
    return new Date(tsMs).toLocaleString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: prefs.time === "12h"
    });
  }

  function copyToClipboard(text, toastMsg) {
    var value = String(text || "");
    function done() {
      if (toastMsg) showToast(toastMsg);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(value).then(done, function () {
        fallbackCopy(value);
        done();
      });
    } else {
      fallbackCopy(value);
      done();
    }
  }

  function fallbackCopy(text) {
    try {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      ta.style.top = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    } catch (_err) {
      // Ignore copy fallback failure
    }
  }

  var toastTimer = null;
  var toastEl = document.getElementById("toast");
  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.classList.remove("show");
    }, 2200);
  }

  // Archive-scoped and global persistence keys
  var PREFS_KEY = "mm-viewer-prefs-v1";
  var ARCH_KEY = "mm-viewer-arch:" + hashStr(data.title || "discord-archive") + ":";
  var FAV_KEY = ARCH_KEY + "favChats";
  var STAR_KEY = ARCH_KEY + "starredMsgs";

  var htmlEl = document.documentElement;
  var defaultTheme = htmlEl.getAttribute("data-theme") || "dark";
  if (THEMES.indexOf(defaultTheme) === -1) defaultTheme = "dark";

  var DEFAULT_PREFS = {
    theme: defaultTheme,
    density: "cozy",
    font: "14",
    dir: "auto",
    time: "24h"
  };

  function loadPrefs() {
    var saved = {};
    try {
      var raw = safeGet(PREFS_KEY, "");
      if (raw) saved = JSON.parse(raw) || {};
    } catch (_err) {
      saved = {};
    }
    return {
      theme: THEMES.indexOf(saved.theme) !== -1 ? saved.theme : DEFAULT_PREFS.theme,
      density: saved.density === "compact" ? "compact" : "cozy",
      font: ["13", "14", "15", "16"].indexOf(String(saved.font)) !== -1 ? String(saved.font) : DEFAULT_PREFS.font,
      dir: ["auto", "ltr", "rtl"].indexOf(saved.dir) !== -1 ? saved.dir : DEFAULT_PREFS.dir,
      time: saved.time === "12h" ? "12h" : "24h"
    };
  }

  var prefs = loadPrefs();

  function loadStringSet(key) {
    var set = new Set();
    try {
      var raw = safeGet(key, "");
      if (raw) {
        var arr = JSON.parse(raw);
        if (Array.isArray(arr)) {
          for (var i = 0; i < arr.length; i++) {
            if (typeof arr[i] === "string") set.add(arr[i]);
          }
        }
      }
    } catch (_err) {
      // ignore
    }
    return set;
  }

  function saveStringSet(key, set) {
    try {
      safeSet(key, JSON.stringify(Array.from(set)));
    } catch (_err) {
      // ignore
    }
  }

  var favChatIds = loadStringSet(FAV_KEY);
  var starredKeys = loadStringSet(STAR_KEY);

  function msgStarKey(chatId, msgId) {
    return (chatId || "") + ":" + (msgId || "");
  }

  // DOM references
  var appEl = document.querySelector(".app");
  var sidebarEl = document.getElementById("sidebar");
  var sidebarBackdropEl = document.getElementById("sidebarBackdrop");
  var sidebarToggleBtn = document.getElementById("sidebarToggleBtn");
  var sidebarCloseBtn = document.getElementById("sidebarCloseBtn");
  var archiveTitleEl = document.getElementById("archiveTitle");
  var archiveMetaEl = document.getElementById("archiveMeta");
  var chatSearchEl = document.getElementById("chatSearch");
  var quickSwitcherBtn = document.getElementById("quickSwitcherBtn");
  var chatSortEl = document.getElementById("chatSort");
  var hideSkippedBtn = document.getElementById("hideSkippedBtn");
  var favoritesOnlyBtn = document.getElementById("favoritesOnlyBtn");
  var singleChatPanelEl = document.getElementById("singleChatPanel");
  var chatListEl = document.getElementById("chatList");
  var sidebarLoadMoreEl = document.getElementById("sidebarLoadMore");
  var shortcutsBtn = document.getElementById("shortcutsBtn");
  var settingsBtn = document.getElementById("settingsBtn");
  var themeCycleBtn = document.getElementById("themeCycleBtn");

  var activeChatNameEl = document.getElementById("activeChatName");
  var activeChatMetaEl = document.getElementById("activeChatMeta");
  var standaloneLinkEl = document.getElementById("standaloneLink");
  var backToSearchBtn = document.getElementById("backToSearchBtn");
  var msgSearchEl = document.getElementById("msgSearch");
  var matchCounterEl = document.getElementById("matchCounter");
  var prevMatchBtn = document.getElementById("prevMatchBtn");
  var nextMatchBtn = document.getElementById("nextMatchBtn");
  var clearSearchBtn = document.getElementById("clearSearchBtn");
  var filterToggleBtn = document.getElementById("filterToggleBtn");
  var drawerToggleBtn = document.getElementById("drawerToggleBtn");
  var themeQuickBtn = document.getElementById("themeQuickBtn");

  var filterBarEl = document.getElementById("filterBar");
  var authorFilterEl = document.getElementById("authorFilter");
  var dateFromEl = document.getElementById("dateFrom");
  var dateToEl = document.getElementById("dateTo");
  var sortOrderBtn = document.getElementById("sortOrderBtn");
  var resetFiltersBtn = document.getElementById("resetFiltersBtn");

  var stickyDateEl = document.getElementById("stickyDate");
  var feedEl = document.getElementById("feed");
  var feedFabEl = document.getElementById("feedFab");
  var jumpTopBtn = document.getElementById("jumpTopBtn");
  var jumpDateBtn = document.getElementById("jumpDateBtn");
  var jumpDateInput = document.getElementById("jumpDateInput");
  var jumpBottomBtn = document.getElementById("jumpBottomBtn");

  var drawerEl = document.getElementById("drawer");
  var drawerTitleEl = document.getElementById("drawerTitle");
  var drawerCloseBtn = document.getElementById("drawerCloseBtn");
  var drawerBodyEl = document.getElementById("drawerBody");

  var lightboxEl = document.getElementById("lightbox");
  var lbCounterEl = document.getElementById("lbCounter");
  var lbTitleEl = document.getElementById("lbTitle");
  var lbJumpBtn = document.getElementById("lbJumpBtn");
  var lbZoomBtn = document.getElementById("lbZoomBtn");
  var lbDownloadLink = document.getElementById("lbDownloadLink");
  var lbCloseBtn = document.getElementById("lbCloseBtn");
  var lbPrevBtn = document.getElementById("lbPrevBtn");
  var lbContentEl = document.getElementById("lbContent");
  var lbNextBtn = document.getElementById("lbNextBtn");
  var lbCaptionEl = document.getElementById("lbCaption");
  var lbMetaEl = document.getElementById("lbMeta");

  var quickModalEl = document.getElementById("quickModal");
  var qsInputEl = document.getElementById("qsInput");
  var qsListEl = document.getElementById("qsList");

  var settingsPopoverEl = document.getElementById("settingsPopover");
  var resetPrefsBtn = document.getElementById("resetPrefsBtn");

  var shortcutsModalEl = document.getElementById("shortcutsModal");
  var shortcutsCloseBtn = document.getElementById("shortcutsCloseBtn");

  // Lightweight chat metadata (fast O(chats.length) startup even for 1,628 chats)
  var chatById = new Map();
  var chatMetas = new Array(chats.length);
  var totalArchiveMsgs = 0;

  for (var ci = 0; ci < chats.length; ci++) {
    var ch = chats[ci];
    var rawMsgs = Array.isArray(ch.messages) ? ch.messages : [];
    var cnt = typeof ch.messageCount === "number" ? ch.messageCount : rawMsgs.length;
    totalArchiveMsgs += cnt;
    var lastTs = NaN;
    if (rawMsgs.length > 0) {
      var tail = rawMsgs[rawMsgs.length - 1];
      if (tail && tail.timestamp) lastTs = Date.parse(tail.timestamp);
    }
    var metaObj = {
      chat: ch,
      id: String(ch.id || ci),
      name: String(ch.name || ch.id || "Untitled Chat"),
      nameLower: String(ch.name || ch.id || "").toLowerCase(),
      idLower: String(ch.id || "").toLowerCase(),
      count: cnt,
      skipped: Boolean(ch.skippedReason),
      lastTsMs: lastTs,
      mediaCount: -1,
      preview: String(ch.preview || "")
    };
    chatMetas[ci] = metaObj;
    chatById.set(metaObj.id, metaObj);
  }

  // Lazy per-chat index cache
  var chatIndexCache = new Map();
  var combinedIndex = null;
  var globalMsgMap = null;
  var globalMisses = new Set();

  function computeMsgFlags(m) {
    var f = 0;
    var atts = m.attachments;
    if (atts && atts.length) {
      for (var i = 0; i < atts.length; i++) {
        var a = atts[i];
        if (!a) continue;
        if (a.kind === "image") f |= F_IMAGE;
        else if (a.kind === "video") f |= F_VIDEO;
        else if (a.kind === "audio") {
          f |= F_AUDIO;
          if (a.isVoice) f |= F_VOICE;
        } else {
          f |= F_FILE;
        }
      }
    }
    if (m.content && /https?:\/\//i.test(m.content)) {
      f |= F_LINK;
    } else if (m.embeds && m.embeds.length) {
      for (var e = 0; e < m.embeds.length; e++) {
        if (m.embeds[e] && m.embeds[e].url) {
          f |= F_LINK;
          break;
        }
      }
    }
    if (m.pinned) f |= F_PINNED;
    if (m.replyId) f |= F_REPLY;
    return f;
  }

  function buildIndexForMessages(chatId, rawMsgs) {
    var n = rawMsgs.length;
    var msgs = rawMsgs;
    var tsMs = new Float64Array(n);
    var isSorted = true;
    var prevT = -Infinity;

    for (var i = 0; i < n; i++) {
      var m = msgs[i];
      var t = m && m.timestamp ? Date.parse(m.timestamp) : NaN;
      tsMs[i] = t;
      if (!isNaN(t)) {
        if (t < prevT) isSorted = false;
        prevT = t;
      }
    }

    if (!isSorted && n > 1) {
      var order = new Array(n);
      for (var oi = 0; oi < n; oi++) order[oi] = oi;
      order.sort(function (a, b) {
        var ta = tsMs[a];
        var tb = tsMs[b];
        var aValid = !isNaN(ta);
        var bValid = !isNaN(tb);
        if (aValid && bValid && ta !== tb) return ta - tb;
        if (aValid !== bValid) return aValid ? -1 : 1;
        return compareIds(msgs[a] && msgs[a].id, msgs[b] && msgs[b].id);
      });
      var sortedMsgs = new Array(n);
      var sortedTs = new Float64Array(n);
      for (var si = 0; si < n; si++) {
        var srcIdx = order[si];
        sortedMsgs[si] = msgs[srcIdx];
        sortedTs[si] = tsMs[srcIdx];
      }
      msgs = sortedMsgs;
      tsMs = sortedTs;
    }

    var dateKeys = new Array(n);
    var flags = new Uint8Array(n);
    var idToIdx = new Map();
    var imageCount = 0;
    var videoCount = 0;
    var audioCount = 0;
    var voiceCount = 0;
    var fileCount = 0;
    var linkCount = 0;
    var pinnedCount = 0;
    var replyCount = 0;
    var firstTs = NaN;
    var lastTs = NaN;
    var lastDateKey = "";
    var activeDaysSet = new Set();

    for (var j = 0; j < n; j++) {
      var msg = msgs[j];
      var tMs = tsMs[j];
      var dk = computeDateKey(tMs);
      dateKeys[j] = dk;
      if (dk) activeDaysSet.add(dk);
      if (isNaN(firstTs) && !isNaN(tMs)) firstTs = tMs;
      if (!isNaN(tMs)) lastTs = tMs;
      if (dk) lastDateKey = dk;

      var f = computeMsgFlags(msg);
      flags[j] = f;
      if (f & F_IMAGE) imageCount++;
      if (f & F_VIDEO) videoCount++;
      if (f & F_AUDIO) audioCount++;
      if (f & F_VOICE) voiceCount++;
      if (f & F_FILE) fileCount++;
      if (f & F_LINK) linkCount++;
      if (f & F_PINNED) pinnedCount++;
      if (f & F_REPLY) replyCount++;

      if (msg.id) idToIdx.set(String(msg.id), j);
    }

    var index = {
      chatId: chatId,
      msgs: msgs,
      tsMs: tsMs,
      dateKeys: dateKeys,
      flags: flags,
      idToIdx: idToIdx,
      searchHay: null,
      authors: null,
      stats: null,
      imageCount: imageCount,
      videoCount: videoCount,
      audioCount: audioCount,
      voiceCount: voiceCount,
      fileCount: fileCount,
      mediaTotal: imageCount + videoCount + audioCount + fileCount,
      linkCount: linkCount,
      pinnedCount: pinnedCount,
      replyCount: replyCount,
      activeDays: activeDaysSet.size,
      firstTsMs: firstTs,
      lastTsMs: lastTs,
      lastDateKey: lastDateKey
    };

    var meta = chatById.get(chatId);
    if (meta) {
      meta.mediaCount = index.mediaTotal;
      if (!isNaN(lastTs)) meta.lastTsMs = lastTs;
    }

    return index;
  }

  function ensureChatIndex(chatId) {
    if (chatId === COMBINED_ID) return ensureCombinedIndex();
    var cached = chatIndexCache.get(chatId);
    if (cached) return cached;
    var meta = chatById.get(chatId);
    var rawMsgs = meta && Array.isArray(meta.chat.messages) ? meta.chat.messages : [];
    var idx = buildIndexForMessages(chatId, rawMsgs);
    chatIndexCache.set(chatId, idx);
    return idx;
  }

  function ensureCombinedIndex() {
    if (combinedIndex) return combinedIndex;
    var all = [];
    for (var i = 0; i < chatMetas.length; i++) {
      var msgs = chatMetas[i].chat.messages || [];
      for (var j = 0; j < msgs.length; j++) {
        all.push(msgs[j]);
      }
    }
    combinedIndex = buildIndexForMessages(COMBINED_ID, all);
    return combinedIndex;
  }

  function ensureSearchHay(idx) {
    if (idx.searchHay) return idx.searchHay;
    var msgs = idx.msgs;
    var n = msgs.length;
    var hay = new Array(n);
    for (var i = 0; i < n; i++) {
      var m = msgs[i];
      var parts = [
        m.authorName || "",
        m.authorHandle || "",
        m.channelName || "",
        m.content || ""
      ];
      if (m.attachments && m.attachments.length) {
        for (var a = 0; a < m.attachments.length; a++) {
          if (m.attachments[a] && m.attachments[a].filename) {
            parts.push(m.attachments[a].filename);
          }
        }
      }
      if (m.embeds && m.embeds.length) {
        for (var e = 0; e < m.embeds.length; e++) {
          var emb = m.embeds[e];
          if (!emb) continue;
          if (emb.authorName) parts.push(emb.authorName);
          if (emb.title) parts.push(emb.title);
          if (emb.description) parts.push(emb.description);
          if (emb.footerText) parts.push(emb.footerText);
        }
      }
      hay[i] = parts.join(" ").toLowerCase();
    }
    idx.searchHay = hay;
    return hay;
  }

  function ensureAuthors(idx) {
    if (idx.authors) return idx.authors;
    var map = new Map();
    var msgs = idx.msgs;
    for (var i = 0; i < msgs.length; i++) {
      var m = msgs[i];
      var aid = String(m.authorId || m.authorName || "unknown");
      var rec = map.get(aid);
      if (!rec) {
        rec = {
          id: aid,
          name: String(m.authorName || aid),
          handle: String(m.authorHandle || ""),
          avatar: String(m.authorAvatar || ""),
          count: 0
        };
        map.set(aid, rec);
      } else if (!rec.avatar && m.authorAvatar) {
        rec.avatar = String(m.authorAvatar);
      }
      rec.count++;
    }
    var list = Array.from(map.values());
    list.sort(function (a, b) {
      if (b.count !== a.count) return b.count - a.count;
      return a.name.localeCompare(b.name);
    });
    idx.authors = list;
    return list;
  }

  function ensureMediaCountsAll() {
    for (var i = 0; i < chatMetas.length; i++) {
      var cm = chatMetas[i];
      if (cm.mediaCount >= 0) continue;
      var msgs = cm.chat.messages || [];
      var mc = 0;
      for (var j = 0; j < msgs.length; j++) {
        var atts = msgs[j] && msgs[j].attachments;
        if (atts && atts.length) mc += atts.length;
      }
      cm.mediaCount = mc;
    }
  }

  function ensureGlobalMsgMap() {
    if (globalMsgMap) return globalMsgMap;
    var map = new Map();
    for (var i = 0; i < chatMetas.length; i++) {
      var cm = chatMetas[i];
      var msgs = cm.chat.messages || [];
      for (var j = 0; j < msgs.length; j++) {
        var m = msgs[j];
        if (m && m.id && !map.has(String(m.id))) {
          map.set(String(m.id), { chatId: cm.id, msg: m });
        }
      }
    }
    globalMsgMap = map;
    return map;
  }

  function resolveReply(replyId, preferredChatId) {
    if (!replyId) return null;
    var rid = String(replyId);
    if (preferredChatId && preferredChatId !== COMBINED_ID && chatById.has(preferredChatId)) {
      var pIdx = ensureChatIndex(preferredChatId);
      var found = pIdx.idToIdx.get(rid);
      if (found !== undefined) return { chatId: preferredChatId, msg: pIdx.msgs[found] };
    }
    if (activeChatId && activeChatId !== preferredChatId) {
      var aIdx = ensureChatIndex(activeChatId);
      var foundA = aIdx.idToIdx.get(rid);
      if (foundA !== undefined) {
        var aMsg = aIdx.msgs[foundA];
        return { chatId: aMsg.channelId || activeChatId, msg: aMsg };
      }
    }
    if (globalMisses.has(rid)) return null;
    var gMap = ensureGlobalMsgMap();
    var entry = gMap.get(rid);
    if (!entry) {
      globalMisses.add(rid);
      return null;
    }
    return entry;
  }

  function pickInitialChatId() {
    if (!chatMetas.length) return null;
    var best = null;
    for (var i = 0; i < chatMetas.length; i++) {
      var cm = chatMetas[i];
      if (cm.skipped || cm.count <= 0) continue;
      if (!best || cm.count > best.count) best = cm;
    }
    if (best) return best.id;
    for (var j = 0; j < chatMetas.length; j++) {
      var cm2 = chatMetas[j];
      if (cm2.count > 0 && (!best || cm2.count > best.count)) best = cm2;
    }
    return best ? best.id : chatMetas[0].id;
  }

  // Application state
  var activeChatId = pickInitialChatId();
  var activeKind = "all";
  var activeAuthorId = "";
  var dateFrom = "";
  var dateTo = "";
  var sortOrder = "asc"; // "asc" = Oldest -> Newest, "desc" = Newest -> Oldest
  var searchQuery = "";
  var chatSort = "count";
  var hideSkipped = false;
  var favoritesOnly = false;
  var sidebarFiltered = [];
  var sidebarRendered = 0;

  var filteredIndices = [];
  var viewStart = 0;
  var viewEnd = 0;
  var activeMatchPos = -1;
  var lastSearchState = null;
  var highlightTimer = null;

  var drawerTab = "overview";
  var drawerMediaSub = "all";
  var drawerFilesSub = "voice";
  var drawerMediaLimit = DRAWER_BATCH;
  var drawerFilesLimit = DRAWER_BATCH;
  var drawerSavedLimit = SAVED_BATCH;
  var drawerLinksLimit = SAVED_BATCH;
  var drawerCacheKey = "";

  var activeAudio = null;
  var activeAudioReset = null;
  var lastPlaybackRate = 1;

  var lbItems = [];
  var lbIndex = -1;

  var qsItems = [];
  var qsActiveIdx = 0;

  var searchDebounce = null;
  var chatSearchDebounce = null;
  var scrollRaf = null;

  // Apply initial root attributes & settings UI
  function applyPrefs() {
    htmlEl.setAttribute("data-theme", prefs.theme);
    htmlEl.setAttribute("data-density", prefs.density);
    htmlEl.setAttribute("data-font", prefs.font);
    htmlEl.setAttribute("data-dir", prefs.dir);
    htmlEl.setAttribute("data-time", prefs.time);

    var swatches = document.querySelectorAll(".theme-swatch[data-theme-opt]");
    for (var i = 0; i < swatches.length; i++) {
      var active = swatches[i].getAttribute("data-theme-opt") === prefs.theme;
      swatches[i].classList.toggle("active", active);
      swatches[i].setAttribute("aria-pressed", active ? "true" : "false");
    }
    var syncSeg = function (attr, val) {
      var btns = document.querySelectorAll(".seg-btn[" + attr + "]");
      for (var j = 0; j < btns.length; j++) {
        var on = btns[j].getAttribute(attr) === val;
        btns[j].classList.toggle("active", on);
        btns[j].setAttribute("aria-pressed", on ? "true" : "false");
      }
    };
    syncSeg("data-density-opt", prefs.density);
    syncSeg("data-font-opt", prefs.font);
    syncSeg("data-dir-opt", prefs.dir);
    syncSeg("data-time-opt", prefs.time);
  }

  function setPref(key, value, rerenderTime) {
    prefs[key] = value;
    safeSet(PREFS_KEY, JSON.stringify(prefs));
    applyPrefs();
    if (rerenderTime) {
      renderCurrentWindow(true, null);
      drawerCacheKey = "";
      if (isDrawerOpen()) renderDrawer();
    }
  }

  function cycleTheme() {
    var cur = THEMES.indexOf(prefs.theme);
    var next = THEMES[(cur + 1) % THEMES.length];
    setPref("theme", next, false);
    showToast("Theme: " + next.charAt(0).toUpperCase() + next.slice(1));
  }

  // Header & app mode initialization
  if (archiveTitleEl) archiveTitleEl.textContent = data.title || "Discord Archive";
  if (archiveMetaEl) {
    var metaParts = [
      chats.length.toLocaleString() + (chats.length === 1 ? " chat" : " chats"),
      (typeof data.totalMessages === "number" ? data.totalMessages : totalArchiveMsgs).toLocaleString() + " msgs"
    ];
    archiveMetaEl.textContent = metaParts.join(" \u2022 ");
  }
  if (appEl && chats.length === 1) {
    appEl.classList.add("single-chat");
  }

  // Back to Search button
  function updateBackToSearchBtn() {
    if (!backToSearchBtn) return;
    if (!lastSearchState) {
      backToSearchBtn.style.display = "none";
      return;
    }
    var trimmed = (lastSearchState.query || "").trim();
    if (trimmed) {
      var shortQ = trimmed.length > 18 ? trimmed.slice(0, 18) + "\u2026" : trimmed;
      backToSearchBtn.textContent = "\u2190 Back to \"" + shortQ + "\"";
    } else if (lastSearchState.kind && lastSearchState.kind !== "all") {
      backToSearchBtn.textContent = "\u2190 Back to " + lastSearchState.kind;
    } else {
      backToSearchBtn.textContent = "\u2190 Back";
    }
    backToSearchBtn.style.display = "inline-flex";
  }

  function syncFilterUI() {
    var pills = document.querySelectorAll(".filter-pills .pill[data-kind]");
    for (var i = 0; i < pills.length; i++) {
      var k = pills[i].getAttribute("data-kind") || "all";
      pills[i].classList.toggle("active", k === activeKind);
      pills[i].setAttribute("aria-pressed", k === activeKind ? "true" : "false");
    }
    if (authorFilterEl && authorFilterEl.value !== activeAuthorId) {
      authorFilterEl.value = activeAuthorId;
    }
    if (dateFromEl && dateFromEl.value !== dateFrom) dateFromEl.value = dateFrom;
    if (dateToEl && dateToEl.value !== dateTo) dateToEl.value = dateTo;
    if (sortOrderBtn) {
      sortOrderBtn.textContent = sortOrder === "asc" ? "Oldest \u2192 Newest" : "Newest \u2192 Oldest";
      sortOrderBtn.classList.toggle("active", sortOrder === "desc");
    }
    if (clearSearchBtn) {
      clearSearchBtn.style.display = searchQuery ? "inline-flex" : "none";
    }
    var hasExtraFilters = activeKind !== "all" || Boolean(activeAuthorId) || Boolean(dateFrom) || Boolean(dateTo) || sortOrder !== "asc" || Boolean(searchQuery.trim());
    if (resetFiltersBtn) {
      resetFiltersBtn.disabled = !hasExtraFilters;
    }
    if (filterToggleBtn && filterBarEl) {
      var expanded = !filterBarEl.classList.contains("collapsed") && filterBarEl.classList.contains("advanced-open");
      filterToggleBtn.classList.toggle("active", expanded || hasExtraFilters);
      filterToggleBtn.setAttribute("aria-expanded", expanded ? "true" : "false");
    }
  }

  // Sidebar rendering (paginated: 120 initial + 120 on scroll / click)
  function computeSidebarFiltered() {
    var q = chatSearchEl ? chatSearchEl.value.trim().toLowerCase() : "";
    if (chatSort === "media") ensureMediaCountsAll();
    var list = [];
    for (var i = 0; i < chatMetas.length; i++) {
      var cm = chatMetas[i];
      if (hideSkipped && cm.skipped) continue;
      if (favoritesOnly && !favChatIds.has(cm.id)) continue;
      if (q && cm.nameLower.indexOf(q) === -1 && cm.idLower.indexOf(q) === -1) continue;
      list.push(cm);
    }
    list.sort(function (a, b) {
      var aFav = favChatIds.has(a.id) ? 1 : 0;
      var bFav = favChatIds.has(b.id) ? 1 : 0;
      if (aFav !== bFav) return bFav - aFav;
      if (chatSort === "name") return a.name.localeCompare(b.name);
      if (chatSort === "recent") {
        var ta = isNaN(a.lastTsMs) ? -Infinity : a.lastTsMs;
        var tb = isNaN(b.lastTsMs) ? -Infinity : b.lastTsMs;
        if (ta !== tb) return tb - ta;
        return b.count - a.count;
      }
      if (chatSort === "media") {
        if (b.mediaCount !== a.mediaCount) return b.mediaCount - a.mediaCount;
        return b.count - a.count;
      }
      if (b.count !== a.count) return b.count - a.count;
      return a.name.localeCompare(b.name);
    });
    sidebarFiltered = list;
  }

  function createChatItemNode(cm) {
    var isFav = favChatIds.has(cm.id);
    var item = el("div", "chat-item" + (cm.id === activeChatId ? " active" : "") + (isFav ? " is-fav" : "") + (cm.skipped ? " is-skipped" : ""));
    item.setAttribute("role", "button");
    item.setAttribute("tabindex", "0");
    item.setAttribute("data-chat-id", cm.id);

    var av = el("div", "chat-av", getInitials(cm.name));
    av.style.background = avatarColor(cm.id || cm.name);

    var info = el("div", "chat-info");
    var nr = el("div", "chat-name-row");
    var nm = el("span", "chat-name", cm.name);
    nm.setAttribute("dir", "auto");
    var cnt = el("span", "chat-count", cm.skipped ? "Skipped" : cm.count.toLocaleString());
    nr.appendChild(nm);
    nr.appendChild(cnt);

    var mr = el("div", "chat-meta-row");
    var prev = el("span", "chat-prev", cm.preview || (cm.skipped ? "Skipped" : ""));
    prev.setAttribute("dir", "auto");
    mr.appendChild(prev);
    if (!isNaN(cm.lastTsMs)) {
      var dt = el("span", "chat-date", formatShortDate(cm.lastTsMs));
      mr.appendChild(dt);
    }

    info.appendChild(nr);
    info.appendChild(mr);

    var starBtn = el("button", "chat-star-btn" + (isFav ? " active" : ""));
    starBtn.type = "button";
    starBtn.title = isFav ? "Unfavorite chat" : "Favorite chat";
    starBtn.setAttribute("aria-label", isFav ? "Unfavorite chat" : "Favorite chat");
    starBtn.appendChild(makeIcon("star", 13, isFav));
    starBtn.onclick = function (ev) {
      ev.stopPropagation();
      if (favChatIds.has(cm.id)) {
        favChatIds.delete(cm.id);
        showToast("Removed from favorites");
      } else {
        favChatIds.add(cm.id);
        showToast("Added to favorites");
      }
      saveStringSet(FAV_KEY, favChatIds);
      renderSidebar(true);
    };

    var activate = function () {
      selectChat(cm.id);
      closeMobileSidebar();
    };
    item.onclick = activate;
    item.onkeydown = function (ev) {
      if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        activate();
      }
    };

    item.appendChild(av);
    item.appendChild(info);
    item.appendChild(starBtn);
    return item;
  }

  function appendSidebarCombined() {
    if (!chatListEl || chats.length <= 1 || favoritesOnly) return;
    var q = chatSearchEl ? chatSearchEl.value.trim().toLowerCase() : "";
    if (q && "all chats combined merged timeline".indexOf(q) === -1) return;

    var allItem = el("div", "chat-item" + (activeChatId === COMBINED_ID ? " active" : ""));
    allItem.setAttribute("role", "button");
    allItem.setAttribute("tabindex", "0");
    allItem.setAttribute("data-chat-id", COMBINED_ID);

    var allAv = el("div", "chat-av", "ALL");
    allAv.style.background = "var(--accent, #5865f2)";
    var info = el("div", "chat-info");
    var nr = el("div", "chat-name-row");
    nr.appendChild(el("span", "chat-name", "All Chats Combined"));
    nr.appendChild(el("span", "chat-count", (typeof data.totalMessages === "number" ? data.totalMessages : totalArchiveMsgs).toLocaleString()));
    var mr = el("div", "chat-meta-row");
    mr.appendChild(el("span", "chat-prev", "Merged timeline across " + chats.length.toLocaleString() + " chats"));
    info.appendChild(nr);
    info.appendChild(mr);
    allItem.appendChild(allAv);
    allItem.appendChild(info);

    var activate = function () {
      selectChat(COMBINED_ID);
      closeMobileSidebar();
    };
    allItem.onclick = activate;
    allItem.onkeydown = function (ev) {
      if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        activate();
      }
    };
    chatListEl.appendChild(allItem);
  }

  function updateSidebarLoadMore() {
    if (!sidebarLoadMoreEl) return;
    var rem = sidebarFiltered.length - sidebarRendered;
    if (rem > 0) {
      sidebarLoadMoreEl.style.display = "block";
      sidebarLoadMoreEl.textContent = "Load " + Math.min(SIDEBAR_BATCH, rem) + " more chats (" + rem.toLocaleString() + " remaining)";
    } else {
      sidebarLoadMoreEl.style.display = "none";
    }
  }

  function appendMoreSidebar() {
    if (!chatListEl) return;
    var frag = document.createDocumentFragment();
    var end = Math.min(sidebarFiltered.length, sidebarRendered + SIDEBAR_BATCH);
    for (var i = sidebarRendered; i < end; i++) {
      frag.appendChild(createChatItemNode(sidebarFiltered[i]));
    }
    chatListEl.appendChild(frag);
    sidebarRendered = end;
    updateSidebarLoadMore();
  }

  function renderSidebar(keepScroll) {
    if (!chatListEl) return;
    if (chats.length === 1) {
      renderSingleChatPanel();
    }
    var prevScroll = keepScroll ? chatListEl.scrollTop : 0;
    chatListEl.textContent = "";
    computeSidebarFiltered();
    sidebarRendered = 0;
    appendSidebarCombined();
    if (!sidebarFiltered.length && chats.length > 0 && favoritesOnly) {
      chatListEl.appendChild(el("div", "empty", "No favorite chats yet."));
    } else if (!sidebarFiltered.length) {
      chatListEl.appendChild(el("div", "empty", "No matching chats."));
    } else {
      appendMoreSidebar();
    }
    if (keepScroll) chatListEl.scrollTop = prevScroll;
    if (chats.length === 1) updateSidebarLoadMore();
  }

  function updateSidebarActiveClass() {
    if (!chatListEl) return;
    var nodes = chatListEl.querySelectorAll(".chat-item");
    for (var i = 0; i < nodes.length; i++) {
      var cid = nodes[i].getAttribute("data-chat-id");
      nodes[i].classList.toggle("active", cid === activeChatId);
    }
  }

  function countStarredInChat(chatId) {
    if (chatId === COMBINED_ID) return starredKeys.size;
    var prefix = chatId + ":";
    var c = 0;
    starredKeys.forEach(function (k) {
      if (k.indexOf(prefix) === 0) c++;
    });
    return c;
  }

  function renderSingleChatPanel() {
    if (!singleChatPanelEl || chats.length !== 1) return;
    var cm = chatMetas[0];
    var idx = ensureChatIndex(cm.id);
    var authors = ensureAuthors(idx);
    singleChatPanelEl.textContent = "";

    var grid = el("div", "stat-grid");
    var addStat = function (label, value) {
      var card = el("div", "stat-card");
      card.appendChild(el("div", "stat-value", value));
      card.appendChild(el("div", "stat-label", label));
      grid.appendChild(card);
    };
    addStat("Messages", idx.msgs.length.toLocaleString());
    addStat("Authors", authors.length.toLocaleString());
    addStat("Media", idx.mediaTotal.toLocaleString());
    addStat("Saved", (idx.pinnedCount + countStarredInChat(cm.id)).toLocaleString());
    singleChatPanelEl.appendChild(grid);

    if (!isNaN(idx.firstTsMs) && !isNaN(idx.lastTsMs)) {
      var spanSec = el("div", "drawer-section");
      spanSec.appendChild(el("div", "drawer-section-title", "Archive Span"));
      spanSec.appendChild(el("div", "sb-meta", formatShortDate(idx.firstTsMs) + " \u2013 " + formatShortDate(idx.lastTsMs) + " \u2022 " + idx.activeDays.toLocaleString() + " active days"));
      singleChatPanelEl.appendChild(spanSec);
    }

    var qSec = el("div", "drawer-section");
    qSec.appendChild(el("div", "drawer-section-title", "Quick Filters"));
    var qChips = el("div", "breakdown-grid");
    var quickDefs = [
      ["image", "Images", idx.imageCount],
      ["video", "Videos", idx.videoCount],
      ["audio", "Voice/Audio", idx.audioCount],
      ["file", "Files", idx.fileCount],
      ["link", "Links", idx.linkCount],
      ["pinned", "Pinned", idx.pinnedCount],
      ["starred", "Starred", countStarredInChat(cm.id)]
    ];
    for (var qi = 0; qi < quickDefs.length; qi++) {
      (function (kind, label, count) {
        var chip = el("button", "breakdown-chip" + (activeKind === kind ? " active" : ""));
        chip.type = "button";
        chip.textContent = label + " (" + count.toLocaleString() + ")";
        chip.onclick = function () {
          lastSearchState = null;
          activeKind = activeKind === kind ? "all" : kind;
          updateBackToSearchBtn();
          syncFilterUI();
          refreshFeed({ scrollMode: "end" });
          renderSingleChatPanel();
        };
        qChips.appendChild(chip);
      })(quickDefs[qi][0], quickDefs[qi][1], quickDefs[qi][2]);
    }
    qSec.appendChild(qChips);
    singleChatPanelEl.appendChild(qSec);

    if (authors.length > 0) {
      var aSec = el("div", "drawer-section");
      aSec.appendChild(el("div", "drawer-section-title", "Authors"));
      var bars = el("div", "author-bars");
      var topA = authors.slice(0, 12);
      var maxCnt = topA[0].count || 1;
      for (var ai = 0; ai < topA.length; ai++) {
        (function (au) {
          var row = el("button", "author-bar-row" + (activeAuthorId === au.id ? " active" : ""));
          row.type = "button";
          var hd = el("div", "author-bar-head");
          var nm = el("span", "", au.name);
          nm.setAttribute("dir", "auto");
          hd.appendChild(nm);
          hd.appendChild(el("span", "", au.count.toLocaleString()));
          var track = el("div", "author-bar-track");
          var fill = el("div", "author-bar-fill");
          fill.style.width = Math.max(4, Math.round((au.count / maxCnt) * 100)) + "%";
          fill.style.background = avatarColor(au.id || au.name);
          track.appendChild(fill);
          row.appendChild(hd);
          row.appendChild(track);
          row.onclick = function () {
            activeAuthorId = activeAuthorId === au.id ? "" : au.id;
            syncFilterUI();
            refreshFeed({ scrollMode: "end" });
            renderSingleChatPanel();
          };
          bars.appendChild(row);
        })(topA[ai]);
      }
      aSec.appendChild(bars);
      singleChatPanelEl.appendChild(aSec);
    }
  }

  function populateAuthorFilter(idx) {
    if (!authorFilterEl) return;
    var authors = ensureAuthors(idx);
    authorFilterEl.textContent = "";
    var allOpt = el("option", "", "All authors (" + authors.length + ")");
    allOpt.value = "";
    authorFilterEl.appendChild(allOpt);
    var limit = Math.min(authors.length, 200);
    for (var i = 0; i < limit; i++) {
      var a = authors[i];
      var opt = el("option", "", a.name + " (" + a.count.toLocaleString() + ")");
      opt.value = a.id;
      authorFilterEl.appendChild(opt);
    }
    var hasCur = false;
    for (var j = 0; j < limit; j++) {
      if (authors[j].id === activeAuthorId) { hasCur = true; break; }
    }
    if (!hasCur) activeAuthorId = "";
    authorFilterEl.value = activeAuthorId;
  }

  function selectChat(cid) {
    if (!cid || (cid !== COMBINED_ID && !chatById.has(cid))) return;
    stopActiveAudio();
    lastSearchState = null;
    activeChatId = cid;
    activeAuthorId = "";
    activeMatchPos = -1;
    updateBackToSearchBtn();
    updateSidebarActiveClass();
    var idx = ensureChatIndex(cid);
    populateAuthorFilter(idx);
    syncFilterUI();
    refreshFeed({ scrollMode: sortOrder === "asc" ? "end" : "start" });
    drawerCacheKey = "";
    if (isDrawerOpen()) renderDrawer();
    if (chats.length === 1) renderSingleChatPanel();
  }

  // Filtering and match counter
  function computeFilteredIndices(idx) {
    var msgs = idx.msgs;
    var n = msgs.length;
    var flags = idx.flags;
    var dks = idx.dateKeys;
    var q = searchQuery.trim().toLowerCase();
    var hay = q ? ensureSearchHay(idx) : null;
    var needFlag = 0;
    if (activeKind === "image") needFlag = F_IMAGE;
    else if (activeKind === "video") needFlag = F_VIDEO;
    else if (activeKind === "audio") needFlag = F_AUDIO;
    else if (activeKind === "file") needFlag = F_FILE;
    else if (activeKind === "link") needFlag = F_LINK;
    else if (activeKind === "pinned") needFlag = F_PINNED;
    else if (activeKind === "reply") needFlag = F_REPLY;

    var wantStarred = activeKind === "starred";
    var hasDateFilter = Boolean(dateFrom || dateTo);
    var out = [];

    if (sortOrder === "asc") {
      for (var i = 0; i < n; i++) {
        if (needFlag && !(flags[i] & needFlag)) continue;
        if (wantStarred) {
          var sm = msgs[i];
          if (!starredKeys.has(msgStarKey(sm.channelId || activeChatId, sm.id))) continue;
        }
        if (activeAuthorId) {
          var am = msgs[i];
          if (String(am.authorId || am.authorName || "unknown") !== activeAuthorId) continue;
        }
        if (hasDateFilter) {
          var dk = dks[i];
          if (!dk) continue;
          if (dateFrom && dk < dateFrom) continue;
          if (dateTo && dk > dateTo) continue;
        }
        if (q && hay[i].indexOf(q) === -1) continue;
        out.push(i);
      }
    } else {
      for (var j = n - 1; j >= 0; j--) {
        if (needFlag && !(flags[j] & needFlag)) continue;
        if (wantStarred) {
          var sm2 = msgs[j];
          if (!starredKeys.has(msgStarKey(sm2.channelId || activeChatId, sm2.id))) continue;
        }
        if (activeAuthorId) {
          var am2 = msgs[j];
          if (String(am2.authorId || am2.authorName || "unknown") !== activeAuthorId) continue;
        }
        if (hasDateFilter) {
          var dk2 = dks[j];
          if (!dk2) continue;
          if (dateFrom && dk2 < dateFrom) continue;
          if (dateTo && dk2 > dateTo) continue;
        }
        if (q && hay[j].indexOf(q) === -1) continue;
        out.push(j);
      }
    }
    return out;
  }

  function updateMatchCounter() {
    var hasQuery = Boolean(searchQuery.trim());
    var total = filteredIndices.length;
    if (matchCounterEl) {
      if (hasQuery) {
        matchCounterEl.textContent = total === 0 ? "0 / 0" : ((activeMatchPos >= 0 ? activeMatchPos + 1 : total) + " / " + total.toLocaleString());
        matchCounterEl.classList.add("visible");
      } else {
        matchCounterEl.textContent = "";
        matchCounterEl.classList.remove("visible");
      }
    }
    if (prevMatchBtn) prevMatchBtn.disabled = !hasQuery || total === 0;
    if (nextMatchBtn) nextMatchBtn.disabled = !hasQuery || total === 0;
  }

  // Safe DOM-only Markdown parser (zero innerHTML, zero ReDoS)
  function appendHighlightedText(parent, text, needle) {
    if (!needle) {
      parent.appendChild(document.createTextNode(text));
      return;
    }
    var lower = text.toLowerCase();
    var pos = 0;
    var nLen = needle.length;
    while (pos < text.length) {
      var found = lower.indexOf(needle, pos);
      if (found === -1) {
        parent.appendChild(document.createTextNode(text.slice(pos)));
        break;
      }
      if (found > pos) {
        parent.appendChild(document.createTextNode(text.slice(pos, found)));
      }
      var mark = document.createElement("mark");
      mark.className = "search-hit";
      mark.textContent = text.slice(found, found + nLen);
      parent.appendChild(mark);
      pos = found + nLen;
    }
  }

  function trimTrailingUrlPunct(url) {
    var end = url.length;
    while (end > 0) {
      var ch = url.charAt(end - 1);
      if (ch === "." || ch === "," || ch === ";" || ch === ":" || ch === "!" || ch === "?" || ch === "]" || ch === ">" || ch === "\"" || ch === "'") {
        end--;
      } else if (ch === ")") {
        var slice = url.slice(0, end);
        var opens = 0;
        var closes = 0;
        for (var i = 0; i < slice.length; i++) {
          if (slice.charAt(i) === "(") opens++;
          else if (slice.charAt(i) === ")") closes++;
        }
        if (closes > opens) end--;
        else break;
      } else {
        break;
      }
    }
    return url.slice(0, end);
  }

  function isBoundaryBefore(text, idx) {
    if (idx <= 0) return true;
    var c = text.charAt(idx - 1);
    return /\s|[(\[{\u060C\u061B\u061F"'<>]/.test(c);
  }

  function isBoundaryAfter(text, idx) {
    if (idx >= text.length) return true;
    var c = text.charAt(idx);
    return /\s|[)\]}.,!?;:\u060C\u061B\u061F"'<>]/.test(c);
  }

  function findNextInlineToken(text, pos) {
    var bestIdx = -1;
    var bestType = "";
    var bestDelim = "";

    var check = function (idx, type, delim) {
      if (idx !== -1 && (bestIdx === -1 || idx < bestIdx)) {
        bestIdx = idx;
        bestType = type;
        bestDelim = delim;
      }
    };

    check(text.indexOf("\x60", pos), "code", "\x60");
    var h1 = text.indexOf("http://", pos);
    var h2 = text.indexOf("https://", pos);
    if (h1 !== -1) check(h1, "url", "http://");
    if (h2 !== -1) check(h2, "url", "https://");
    check(text.indexOf("||", pos), "spoiler", "||");
    check(text.indexOf("***", pos), "bolditalic", "***");
    check(text.indexOf("**", pos), "bold", "**");
    check(text.indexOf("__", pos), "underline", "__");
    check(text.indexOf("~~", pos), "strike", "~~");
    check(text.indexOf("*", pos), "italic", "*");
    var uIdx = text.indexOf("_", pos);
    while (uIdx !== -1 && !isBoundaryBefore(text, uIdx)) {
      uIdx = text.indexOf("_", uIdx + 1);
    }
    if (uIdx !== -1) check(uIdx, "italic_u", "_");

    if (bestIdx === -1) return null;
    return { idx: bestIdx, type: bestType, delim: bestDelim };
  }

  function appendInline(parent, text, needle, depth) {
    if (!text) return;
    if (depth > 4) {
      appendHighlightedText(parent, text, needle);
      return;
    }
    var pos = 0;
    var len = text.length;
    while (pos < len) {
      var tok = findNextInlineToken(text, pos);
      if (!tok) {
        appendHighlightedText(parent, text.slice(pos), needle);
        break;
      }
      if (tok.idx > pos) {
        appendHighlightedText(parent, text.slice(pos, tok.idx), needle);
      }
      if (tok.type === "url") {
        var urlEnd = tok.idx;
        while (urlEnd < len && !/[\s<>"'\x60]/.test(text.charAt(urlEnd))) urlEnd++;
        var rawUrl = trimTrailingUrlPunct(text.slice(tok.idx, urlEnd));
        var valid = safeExternalUrl(rawUrl);
        if (valid) {
          var a = document.createElement("a");
          a.href = valid;
          a.target = "_blank";
          a.rel = "noopener noreferrer";
          a.setAttribute("dir", "ltr");
          appendHighlightedText(a, rawUrl, needle);
          parent.appendChild(a);
          pos = tok.idx + rawUrl.length;
        } else {
          appendHighlightedText(parent, text.slice(tok.idx, tok.idx + tok.delim.length), needle);
          pos = tok.idx + tok.delim.length;
        }
        continue;
      }
      if (tok.type === "code") {
        var codeClose = text.indexOf("\x60", tok.idx + 1);
        if (codeClose !== -1 && codeClose > tok.idx + 1) {
          var codeEl = el("code", "md-inline-code");
          codeEl.setAttribute("dir", "ltr");
          appendHighlightedText(codeEl, text.slice(tok.idx + 1, codeClose), needle);
          parent.appendChild(codeEl);
          pos = codeClose + 1;
          continue;
        }
        appendHighlightedText(parent, "\x60", needle);
        pos = tok.idx + 1;
        continue;
      }

      var dLen = tok.delim.length;
      var closeIdx = -1;
      if (tok.type === "italic_u") {
        var searchPos = tok.idx + 1;
        while (searchPos < len) {
          var candidate = text.indexOf("_", searchPos);
          if (candidate === -1) break;
          if (candidate > tok.idx + 1 && !/\s/.test(text.charAt(candidate - 1)) && isBoundaryAfter(text, candidate + 1)) {
            closeIdx = candidate;
            break;
          }
          searchPos = candidate + 1;
        }
      } else {
        closeIdx = text.indexOf(tok.delim, tok.idx + dLen);
        if (tok.type === "italic" && closeIdx !== -1) {
          var firstCh = text.charAt(tok.idx + 1);
          var lastCh = text.charAt(closeIdx - 1);
          if (/\s/.test(firstCh) || /\s/.test(lastCh)) closeIdx = -1;
        }
      }

      if (closeIdx !== -1 && closeIdx > tok.idx + dLen) {
        var inner = text.slice(tok.idx + dLen, closeIdx);
        var wrap;
        if (tok.type === "spoiler") {
          wrap = el("span", "md-spoiler");
          wrap.setAttribute("role", "button");
          wrap.setAttribute("tabindex", "0");
          wrap.title = "Click to reveal spoiler";
          var toggleSpoiler = function (ev) {
            ev.stopPropagation();
            this.classList.toggle("revealed");
          };
          wrap.onclick = toggleSpoiler;
          wrap.onkeydown = function (ev) {
            if (ev.key === "Enter" || ev.key === " ") {
              ev.preventDefault();
              this.classList.toggle("revealed");
            }
          };
          appendInline(wrap, inner, needle, depth + 1);
        } else if (tok.type === "bolditalic") {
          var st = document.createElement("strong");
          var em = document.createElement("em");
          appendInline(em, inner, needle, depth + 1);
          st.appendChild(em);
          wrap = st;
        } else if (tok.type === "bold") {
          wrap = document.createElement("strong");
          appendInline(wrap, inner, needle, depth + 1);
        } else if (tok.type === "underline") {
          wrap = document.createElement("u");
          appendInline(wrap, inner, needle, depth + 1);
        } else if (tok.type === "strike") {
          wrap = document.createElement("s");
          appendInline(wrap, inner, needle, depth + 1);
        } else {
          wrap = document.createElement("em");
          appendInline(wrap, inner, needle, depth + 1);
        }
        parent.appendChild(wrap);
        pos = closeIdx + dLen;
      } else {
        appendHighlightedText(parent, tok.delim, needle);
        pos = tok.idx + dLen;
      }
    }
  }

  function appendPlainBlockLines(parent, blockText, needle) {
    var lines = blockText.split("\n");
    var i = 0;
    var quoteBuf = [];

    var flushQuote = function () {
      if (!quoteBuf.length) return;
      var qDiv = el("div", "md-quote");
      qDiv.setAttribute("dir", "auto");
      for (var q = 0; q < quoteBuf.length; q++) {
        if (q > 0) qDiv.appendChild(document.createTextNode("\n"));
        appendInline(qDiv, quoteBuf[q], needle, 0);
      }
      parent.appendChild(qDiv);
      quoteBuf = [];
    };

    var firstPlain = true;
    while (i < lines.length) {
      var line = lines[i];
      if (/^>>>\s?/.test(line)) {
        flushQuote();
        var restLines = [line.replace(/^>>>\s?/, "")];
        for (var r = i + 1; r < lines.length; r++) restLines.push(lines[r]);
        quoteBuf = restLines;
        flushQuote();
        return;
      }
      if (/^>\s?/.test(line)) {
        quoteBuf.push(line.replace(/^>\s?/, ""));
        firstPlain = true;
      } else {
        var hadQuote = quoteBuf.length > 0;
        flushQuote();
        if (!firstPlain && !hadQuote) {
          parent.appendChild(document.createTextNode("\n"));
        }
        appendInline(parent, line, needle, 0);
        firstPlain = false;
      }
      i++;
    }
    flushQuote();
  }

  function renderMarkdown(container, rawText, query) {
    var text = String(rawText || "").replace(/\r\n?/g, "\n");
    var needle = (query || "").trim().toLowerCase();
    var fence = "\x60\x60\x60";
    var pos = 0;
    while (pos < text.length) {
      var open = text.indexOf(fence, pos);
      if (open === -1) {
        appendPlainBlockLines(container, text.slice(pos), needle);
        break;
      }
      var close = text.indexOf(fence, open + 3);
      if (close === -1) {
        appendPlainBlockLines(container, text.slice(pos), needle);
        break;
      }
      if (open > pos) {
        appendPlainBlockLines(container, text.slice(pos, open), needle);
      }
      var bodyRaw = text.slice(open + 3, close);
      var lang = "";
      var codeText = bodyRaw;
      var nlIdx = bodyRaw.indexOf("\n");
      if (nlIdx !== -1) {
        var maybeLang = bodyRaw.slice(0, nlIdx).trim();
        if (maybeLang && /^[a-zA-Z0-9_#+\-.]{1,24}$/.test(maybeLang)) {
          lang = maybeLang;
          codeText = bodyRaw.slice(nlIdx + 1);
        } else if (nlIdx === 0) {
          codeText = bodyRaw.slice(1);
        }
      }
      if (codeText.length && codeText.charAt(codeText.length - 1) === "\n") {
        codeText = codeText.slice(0, -1);
      }

      var block = el("div", "md-code-block");
      block.setAttribute("dir", "ltr");
      var head = el("div", "md-code-head");
      head.appendChild(el("span", "md-code-lang", lang || "text"));
      var copyBtn = el("button", "md-copy-code", "Copy");
      copyBtn.type = "button";
      copyBtn.onclick = (function (btn, contentToCopy) {
        return function (ev) {
          ev.stopPropagation();
          copyToClipboard(contentToCopy, "Code copied");
          btn.textContent = "Copied";
          setTimeout(function () { btn.textContent = "Copy"; }, 1400);
        };
      })(copyBtn, codeText);
      head.appendChild(copyBtn);
      var pre = document.createElement("pre");
      var codeEl = document.createElement("code");
      appendHighlightedText(codeEl, codeText, needle);
      pre.appendChild(codeEl);
      block.appendChild(head);
      block.appendChild(pre);
      container.appendChild(block);

      pos = close + 3;
      if (pos < text.length && text.charAt(pos) === "\n") pos++;
    }
  }

  // Voice & audio player (deterministic 32-bar waveform, single active audio)
  function stopActiveAudio() {
    if (activeAudio) {
      try { activeAudio.pause(); } catch (_err) {}
    }
    if (activeAudioReset) {
      activeAudioReset();
    }
    activeAudio = null;
    activeAudioReset = null;
  }

  function generateWaveformBars(seedStr) {
    var x = hashStr(seedStr) || 1337;
    var bars = new Array(32);
    for (var i = 0; i < 32; i++) {
      x ^= x << 13;
      x ^= x >>> 17;
      x ^= x << 5;
      var rand = ((x >>> 0) % 1000) / 1000;
      var env = 0.45 + 0.55 * Math.sin(((i + 1) / 33) * Math.PI);
      bars[i] = Math.max(0.18, Math.min(1, env * (0.35 + 0.65 * rand)));
    }
    return bars;
  }

  function createVoicePlayer(att, msgId) {
    var safeSrc = safeMediaUrl(att.src);
    var card = el("div", "att-voice");

    var audio = document.createElement("audio");
    audio.preload = "none";
    audio.setAttribute("playsinline", "");
    if (safeSrc) audio.src = safeSrc;
    audio.style.display = "none";

    var playBtn = el("button", "voice-play-btn");
    playBtn.type = "button";
    playBtn.setAttribute("aria-label", att.isVoice ? "Play voice message" : "Play audio");
    playBtn.appendChild(makeIcon("play", 16, true));
    if (!safeSrc) playBtn.disabled = true;

    var body = el("div", "voice-body");
    var wave = el("div", "voice-wave");
    wave.setAttribute("dir", "ltr");
    wave.setAttribute("role", "slider");
    wave.setAttribute("tabindex", "0");
    wave.setAttribute("aria-label", "Audio progress");
    wave.setAttribute("aria-valuemin", "0");
    wave.setAttribute("aria-valuemax", "100");
    wave.setAttribute("aria-valuenow", "0");

    var heights = generateWaveformBars((att.filename || "") + "|" + (msgId || ""));
    var barNodes = new Array(32);
    for (var b = 0; b < 32; b++) {
      var bar = el("span", "voice-bar");
      bar.style.height = Math.round(heights[b] * 100) + "%";
      wave.appendChild(bar);
      barNodes[b] = bar;
    }

    var metaRow = el("div", "voice-meta-row");
    metaRow.setAttribute("dir", "ltr");
    var knownDur = parseDurationStr(att.duration);
    var timeEl = el("span", "voice-time");
    timeEl.setAttribute("dir", "ltr");
    var initialDurLabel = knownDur > 0 ? formatDuration(knownDur) : (typeof att.duration === "string" && att.duration.trim() ? att.duration.trim() : "0:00");
    timeEl.textContent = safeSrc ? ("0:00 / " + initialDurLabel) : "Audio unavailable";

    var speedBtn = el("button", "voice-speed-btn", lastPlaybackRate + "\u00d7");
    speedBtn.type = "button";
    speedBtn.title = "Playback speed";
    var localSpeed = lastPlaybackRate;
    speedBtn.onclick = function () {
      var idx = SPEEDS.indexOf(localSpeed);
      localSpeed = SPEEDS[(idx + 1) % SPEEDS.length];
      lastPlaybackRate = localSpeed;
      audio.playbackRate = localSpeed;
      speedBtn.textContent = localSpeed + "\u00d7";
    };

    var labelLine = el("div", "voice-filename");
    labelLine.textContent = (att.isVoice ? "Voice message" : "Audio") + (att.filename ? " \u2022 " + att.filename : "") + (att.sizeLabel ? " (" + att.sizeLabel + ")" : "");
    labelLine.setAttribute("dir", "auto");

    metaRow.appendChild(timeEl);
    metaRow.appendChild(speedBtn);
    metaRow.appendChild(labelLine);
    if (safeSrc) {
      var dl = el("a", "voice-dl-link");
      dl.href = safeSrc;
      dl.setAttribute("download", att.filename || "audio");
      dl.title = "Download " + (att.filename || "audio");
      dl.appendChild(makeIcon("download", 13, false));
      metaRow.appendChild(dl);
    }

    body.appendChild(wave);
    body.appendChild(metaRow);
    card.appendChild(playBtn);
    card.appendChild(body);
    card.appendChild(audio);

    var pendingSeekFrac = null;
    var errored = !safeSrc;

    function setVisualPlaying(playing) {
      card.classList.toggle("is-playing", playing);
      playBtn.textContent = "";
      playBtn.appendChild(makeIcon(playing ? "pause" : "play", 16, true));
      playBtn.setAttribute("aria-label", playing ? "Pause audio" : "Play audio");
    }

    function updateBarsAtFraction(frac) {
      var clamped = Math.max(0, Math.min(1, frac));
      var litCount = Math.round(clamped * 32);
      for (var i = 0; i < 32; i++) {
        barNodes[i].classList.toggle("played", i < litCount);
      }
      wave.setAttribute("aria-valuenow", String(Math.round(clamped * 100)));
      return clamped;
    }

    function updateProgressUI() {
      var dur = (isFinite(audio.duration) && audio.duration > 0) ? audio.duration : knownDur;
      var cur = pendingSeekFrac !== null ? (pendingSeekFrac * dur) : (audio.currentTime || 0);
      var frac = dur > 0 ? (cur / dur) : (pendingSeekFrac !== null ? pendingSeekFrac : 0);
      updateBarsAtFraction(frac);
      if (!errored) {
        timeEl.textContent = formatDuration(cur) + " / " + (dur > 0 ? formatDuration(dur) : initialDurLabel);
      }
    }

    var resetUI = function () {
      setVisualPlaying(false);
    };

    audio.addEventListener("loadedmetadata", function () {
      if (isFinite(audio.duration) && audio.duration > 0) knownDur = audio.duration;
      if (pendingSeekFrac !== null && isFinite(audio.duration) && audio.duration > 0) {
        try { audio.currentTime = pendingSeekFrac * audio.duration; } catch (_err) {}
      }
      updateProgressUI();
    });
    audio.addEventListener("seeked", function () {
      pendingSeekFrac = null;
      updateProgressUI();
    });
    audio.addEventListener("timeupdate", function () {
      if (pendingSeekFrac !== null && audio.currentTime > 0) {
        pendingSeekFrac = null;
      }
      updateProgressUI();
    });
    audio.addEventListener("ended", function () {
      pendingSeekFrac = null;
      audio.currentTime = 0;
      setVisualPlaying(false);
      updateProgressUI();
      if (activeAudio === audio) {
        activeAudio = null;
        activeAudioReset = null;
      }
    });
    audio.addEventListener("error", function () {
      errored = true;
      pendingSeekFrac = null;
      setVisualPlaying(false);
      playBtn.disabled = true;
      timeEl.textContent = "Audio unavailable";
      card.classList.add("is-error", "fallback");
      if (activeAudio === audio) {
        activeAudio = null;
        activeAudioReset = null;
      }
    });

    function togglePlay() {
      if (errored || !safeSrc) return;
      if (!audio.paused) {
        audio.pause();
        setVisualPlaying(false);
        if (activeAudio === audio) {
          activeAudio = null;
          activeAudioReset = null;
        }
        return;
      }
      if (activeAudio && activeAudio !== audio) {
        stopActiveAudio();
      }
      audio.playbackRate = localSpeed;
      if (pendingSeekFrac !== null && isFinite(audio.duration) && audio.duration > 0) {
        try { audio.currentTime = pendingSeekFrac * audio.duration; } catch (_err) {}
        pendingSeekFrac = null;
      }
      activeAudio = audio;
      activeAudioReset = resetUI;
      setVisualPlaying(true);
      var playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch(function () {
          setVisualPlaying(false);
          if (activeAudio === audio) {
            activeAudio = null;
            activeAudioReset = null;
          }
          timeEl.textContent = "Playback failed";
        });
      }
    }

    playBtn.onclick = togglePlay;

    function seekAtFraction(frac) {
      if (errored || !safeSrc) return;
      var clamped = updateBarsAtFraction(frac);
      var dur = (isFinite(audio.duration) && audio.duration > 0) ? audio.duration : knownDur;
      if (!errored) {
        timeEl.textContent = formatDuration(dur > 0 ? clamped * dur : 0) + " / " + (dur > 0 ? formatDuration(dur) : initialDurLabel);
      }
      if (isFinite(audio.duration) && audio.duration > 0) {
        pendingSeekFrac = null;
        audio.currentTime = clamped * audio.duration;
      } else {
        pendingSeekFrac = clamped;
        audio.preload = "metadata";
        try { audio.load(); } catch (_err) {}
      }
    }

    wave.onclick = function (ev) {
      var rect = wave.getBoundingClientRect();
      if (rect.width <= 0) return;
      seekAtFraction((ev.clientX - rect.left) / rect.width);
    };
    wave.onkeydown = function (ev) {
      var dur = (isFinite(audio.duration) && audio.duration > 0) ? audio.duration : knownDur;
      if (!dur) return;
      if (ev.key === "ArrowRight") {
        ev.preventDefault();
        seekAtFraction(((audio.currentTime || 0) + 5) / dur);
      } else if (ev.key === "ArrowLeft") {
        ev.preventDefault();
        seekAtFraction(((audio.currentTime || 0) - 5) / dur);
      } else if (ev.key === " " || ev.key === "Enter") {
        ev.preventDefault();
        togglePlay();
      }
    };

    return card;
  }

  // Lightbox gallery
  function buildLightboxItemsFromChat(idx, kindFilter, useFiltered) {
    var items = [];
    var pushFromMsg = function (msg, tsMs) {
      var atts = msg.attachments;
      if (!atts || !atts.length) return;
      var dtStr = formatDateTime(tsMs, msg.timestamp || "");
      for (var a = 0; a < atts.length; a++) {
        var att = atts[a];
        if (!att) continue;
        if (att.kind !== "image" && att.kind !== "video") continue;
        if (kindFilter && kindFilter !== "all" && att.kind !== kindFilter) continue;
        var src = safeMediaUrl(att.src);
        if (!src) continue;
        items.push({
          src: src,
          kind: att.kind,
          filename: att.filename || att.kind,
          sizeLabel: att.sizeLabel || "",
          authorName: msg.authorName || "",
          dateStr: dtStr,
          chatId: msg.channelId || activeChatId,
          msgId: msg.id,
          caption: (msg.content || "").slice(0, 180)
        });
      }
    };

    if (useFiltered) {
      for (var i = 0; i < filteredIndices.length; i++) {
        var fi = filteredIndices[i];
        pushFromMsg(idx.msgs[fi], idx.tsMs[fi]);
      }
    } else {
      for (var j = 0; j < idx.msgs.length; j++) {
        if (idx.flags[j] & (F_IMAGE | F_VIDEO)) pushFromMsg(idx.msgs[j], idx.tsMs[j]);
      }
    }
    return items;
  }

  function clearLightboxContent() {
    if (!lbContentEl) return;
    var vids = lbContentEl.querySelectorAll("video");
    for (var i = 0; i < vids.length; i++) {
      try { vids[i].pause(); } catch (_err) {}
    }
    lbContentEl.textContent = "";
  }

  function renderLightboxItem() {
    if (!lightboxEl || lbIndex < 0 || lbIndex >= lbItems.length) return;
    var item = lbItems[lbIndex];
    lightboxEl.classList.remove("zoomed");
    clearLightboxContent();

    if (item.kind === "video") {
      var vid = document.createElement("video");
      vid.className = "lb-media";
      vid.src = item.src;
      vid.controls = true;
      vid.autoplay = true;
      lbContentEl.appendChild(vid);
      if (lbZoomBtn) lbZoomBtn.style.display = "none";
    } else {
      var img = document.createElement("img");
      img.className = "lb-media";
      img.src = item.src;
      img.alt = item.filename;
      img.ondblclick = function () {
        lightboxEl.classList.toggle("zoomed");
      };
      img.onerror = function () {
        clearLightboxContent();
        lbContentEl.appendChild(el("div", "empty", "Media unavailable offline."));
      };
      lbContentEl.appendChild(img);
      if (lbZoomBtn) lbZoomBtn.style.display = "inline-flex";
    }

    if (lbCounterEl) lbCounterEl.textContent = (lbIndex + 1) + " / " + lbItems.length;
    if (lbTitleEl) lbTitleEl.textContent = item.filename;
    if (lbCaptionEl) {
      lbCaptionEl.textContent = item.caption || item.filename;
      lbCaptionEl.setAttribute("dir", "auto");
    }
    if (lbMetaEl) {
      var meta = [item.authorName, item.dateStr, item.sizeLabel].filter(Boolean).join(" \u2022 ");
      lbMetaEl.textContent = meta;
    }
    if (lbDownloadLink) {
      lbDownloadLink.href = item.src;
      lbDownloadLink.setAttribute("download", item.filename || "media");
    }
    if (lbPrevBtn) lbPrevBtn.disabled = lbItems.length <= 1;
    if (lbNextBtn) lbNextBtn.disabled = lbItems.length <= 1;
  }

  function openLightbox(targetSrc, targetMsgId, customItems) {
    if (!lightboxEl || !activeChatId) return;
    if (customItems && customItems.length) {
      lbItems = customItems;
    } else {
      var idx = ensureChatIndex(activeChatId);
      var useFiltered = activeKind === "image" || activeKind === "video";
      lbItems = buildLightboxItemsFromChat(idx, useFiltered ? activeKind : "all", useFiltered);
    }
    if (!lbItems.length) return;
    lbIndex = 0;
    for (var i = 0; i < lbItems.length; i++) {
      if (lbItems[i].msgId === targetMsgId && lbItems[i].src === targetSrc) {
        lbIndex = i;
        break;
      }
      if (lbItems[i].src === targetSrc) lbIndex = i;
    }
    renderLightboxItem();
    lightboxEl.classList.add("open");
  }

  function closeLightbox() {
    if (!lightboxEl) return;
    lightboxEl.classList.remove("open");
    lightboxEl.classList.remove("zoomed");
    clearLightboxContent();
  }

  function stepLightbox(delta) {
    if (!lbItems.length) return;
    lbIndex = (lbIndex + delta + lbItems.length) % lbItems.length;
    renderLightboxItem();
  }

  // Message DOM construction
  function createAvatarNode(name, avatarUrl, seed) {
    var safeAv = safeMediaUrl(avatarUrl);
    var fb = el("div", "msg-av-fb", getInitials(name));
    fb.style.background = avatarColor(seed || name);
    var frag = document.createDocumentFragment();
    if (safeAv) {
      var img = document.createElement("img");
      img.className = "msg-av";
      img.src = safeAv;
      img.alt = name || "";
      img.loading = "lazy";
      fb.style.display = "none";
      img.onerror = function () {
        img.style.display = "none";
        fb.style.display = "inline-flex";
      };
      frag.appendChild(img);
    }
    frag.appendChild(fb);
    return frag;
  }

  function createMiniAvatar(name, avatarUrl, seed) {
    var safeAv = safeMediaUrl(avatarUrl);
    if (safeAv) {
      var wrap = el("span", "reply-av-wrap");
      var img = document.createElement("img");
      img.className = "reply-av-mini";
      img.src = safeAv;
      img.alt = "";
      img.loading = "lazy";
      var fb = el("span", "reply-av-mini reply-av-fb", getInitials(name).slice(0, 1));
      fb.style.background = avatarColor(seed || name);
      fb.style.display = "none";
      img.onerror = function () {
        img.style.display = "none";
        fb.style.display = "inline-flex";
      };
      wrap.appendChild(img);
      wrap.appendChild(fb);
      return wrap;
    }
    var onlyFb = el("span", "reply-av-mini reply-av-fb", getInitials(name).slice(0, 1));
    onlyFb.style.background = avatarColor(seed || name);
    return onlyFb;
  }

  function stripLightMarkdown(text) {
    var fence = "\x60\x60\x60";
    var s = String(text || "").replace(/\r\n?/g, "\n");
    // Replace fenced code blocks with compact [code] summary
    var out = "";
    var pos = 0;
    while (pos < s.length) {
      var open = s.indexOf(fence, pos);
      if (open === -1) { out += s.slice(pos); break; }
      var close = s.indexOf(fence, open + 3);
      if (close === -1) { out += s.slice(pos); break; }
      out += s.slice(pos, open);
      var inner = s.slice(open + 3, close);
      var nl = inner.indexOf("\n");
      var codeBody = (nl !== -1 && /^[a-zA-Z0-9_#+\-.]{1,24}$/.test(inner.slice(0, nl).trim()))
        ? inner.slice(nl + 1).trim()
        : inner.trim();
      var firstLine = codeBody.split("\n")[0] || "";
      out += firstLine ? ("[code] " + firstLine) : "[code]";
      pos = close + 3;
    }
    return out
      .replace(/^\s*>{1,3}\s?/gm, "")
      .replace(/\|\|[\s\S]+?\|\|/g, "[spoiler]")
      .replace(/\x60([^\x60\n]+)\x60/g, "$1")
      .replace(/\*\*\*([^\n*]+?)\*\*\*/g, "$1")
      .replace(/\*\*([\s\S]+?)\*\*/g, "$1")
      .replace(/__([\s\S]+?)__/g, "$1")
      .replace(/~~([\s\S]+?)~~/g, "$1")
      .replace(/\*([^\s*\n](?:[^\n*]*[^\s*\n])?)\*/g, "$1")
      .replace(/(^|[\s(\[{])_([^\s_\n](?:[^\n_]*[^\s_\n])?)_(?=$|[\s)\]}.,!?;:])/g, "$1$2")
      .replace(/\s+/g, " ")
      .trim();
  }

  function buildReplySnippet(msg) {
    if (msg.content) {
      var clean = stripLightMarkdown(msg.content);
      return clean.length > 110 ? clean.slice(0, 110) + "\u2026" : clean;
    }
    if (msg.attachments && msg.attachments.length) {
      var a = msg.attachments[0];
      return "[" + (a.isVoice ? "Voice message" : a.kind || "Attachment") + "]";
    }
    if (msg.embeds && msg.embeds.length) {
      return msg.embeds[0].title || "[Embed]";
    }
    return "[Empty message]";
  }

  function createMessageRow(msg, tsMs, dateKey, isGroupStart, isCombined, hasFiltersOrSearch, isActiveMatch, queryNeedle) {
    var msgChatId = msg.channelId || activeChatId;
    var starKey = msgStarKey(msgChatId, msg.id);
    var isStarred = starredKeys.has(starKey);
    var isMatch = Boolean(queryNeedle);

    var cls = "msg";
    if (isGroupStart) cls += " group-start";
    if (msg.pinned) cls += " is-pinned";
    if (isStarred) cls += " is-starred";
    if (isMatch) cls += " is-match";
    if (isActiveMatch) cls += " is-match-active";
    if (hasFiltersOrSearch) cls += " is-search-result";

    var row = el("div", cls);
    row.id = "msg-" + msg.id;
    row.setAttribute("data-msg-id", msg.id || "");
    row.setAttribute("data-date", dateKey || "");

    var gutter = el("div", "msg-gutter");
    if (isGroupStart) {
      gutter.appendChild(createAvatarNode(msg.authorName, msg.authorAvatar, msg.authorId || msg.authorName));
    } else {
      var mini = el("span", "msg-mini-ts", formatTime(tsMs));
      mini.setAttribute("dir", "ltr");
      gutter.appendChild(mini);
    }

    var body = el("div", "msg-body");

    // Reply preview (resolved via O(1) per-chat Map + lazy global fallback)
    if (msg.replyId) {
      var repRow = el("div", "msg-reply-row");
      repRow.appendChild(makeReplySpine());
      var resolved = resolveReply(msg.replyId, msgChatId);
      if (resolved) {
        var rMsg = resolved.msg;
        var repBtn = el("button", "reply-btn");
        repBtn.type = "button";
        repBtn.appendChild(createMiniAvatar(rMsg.authorName, rMsg.authorAvatar, rMsg.authorId || rMsg.authorName));
        var rAu = el("span", "reply-author", "@" + (rMsg.authorName || "Unknown"));
        rAu.setAttribute("dir", "auto");
        var rSnip = el("span", "reply-snippet", buildReplySnippet(rMsg));
        rSnip.setAttribute("dir", "auto");
        repBtn.appendChild(rAu);
        repBtn.appendChild(rSnip);
        repBtn.onclick = (function (tcid, tmid) {
          return function () { jumpToMessage(tcid, tmid, true); };
        })(resolved.chatId, rMsg.id);
        repRow.appendChild(repBtn);
      } else {
        var missing = el("span", "reply-btn reply-missing");
        missing.title = "Message ID: " + msg.replyId;
        missing.appendChild(el("span", "reply-snippet", "Original message unavailable"));
        repRow.appendChild(missing);
      }
      body.appendChild(repRow);
    }

    if (isGroupStart) {
      var head = el("div", "msg-head");
      var au = el("span", "msg-author", msg.authorName || "Unknown");
      au.setAttribute("dir", "auto");
      head.appendChild(au);
      if (msg.authorHandle && msg.authorHandle !== msg.authorName) {
        var hd = el("span", "msg-handle", "@" + msg.authorHandle);
        hd.setAttribute("dir", "ltr");
        head.appendChild(hd);
      }
      if (isCombined && msg.channelName) {
        var cb = el("span", "msg-chat-badge", msg.channelName);
        cb.setAttribute("dir", "auto");
        head.appendChild(cb);
      }
      var ts = el("span", "msg-ts", formatDateTime(tsMs, msg.timestamp));
      ts.setAttribute("dir", "ltr");
      head.appendChild(ts);
      if (msg.edited) head.appendChild(el("span", "msg-edited", "(edited)"));
      if (msg.pinned) {
        var pn = el("span", "msg-pin-badge", "Pinned");
        head.appendChild(pn);
      }
      if (isStarred) {
        var st = el("span", "msg-star-badge", "Starred");
        head.appendChild(st);
      }
      body.appendChild(head);
    }

    if (msg.content) {
      var txt = el("div", "msg-text");
      txt.setAttribute("dir", "auto");
      renderMarkdown(txt, msg.content, queryNeedle);
      body.appendChild(txt);
    }

    if (msg.attachments && msg.attachments.length) {
      var attsWrap = el("div", "atts");
      for (var ai = 0; ai < msg.attachments.length; ai++) {
        var att = msg.attachments[ai];
        if (!att) continue;
        var safeSrc = safeMediaUrl(att.src);
        if (att.kind === "image" && safeSrc) {
          var ic = el("div", "att-image-card");
          var im = document.createElement("img");
          im.className = "att-img";
          im.src = safeSrc;
          im.alt = att.filename || "Image";
          im.loading = "lazy";
          im.onclick = (function (s, mid) {
            return function () { openLightbox(s, mid, null); };
          })(safeSrc, msg.id);
          im.onerror = function () {
            var parent = this.parentNode;
            if (parent) {
              this.style.display = "none";
              if (!parent.querySelector(".att-missing")) {
                parent.appendChild(el("div", "att-missing", "Image unavailable offline"));
              }
            }
          };
          ic.appendChild(im);
          attsWrap.appendChild(ic);
        } else if (att.kind === "video" && safeSrc) {
          var vc = el("div", "att-video-card");
          var vid = document.createElement("video");
          vid.className = "att-vid";
          vid.controls = true;
          vid.preload = "none";
          vid.src = safeSrc;
          vc.appendChild(vid);
          attsWrap.appendChild(vc);
        } else if (att.kind === "audio") {
          attsWrap.appendChild(createVoicePlayer(att, msg.id));
        } else {
          var fc = el("div", "att-file-card");
          var fIcon = el("div", "att-file-icon");
          fIcon.appendChild(makeIcon("file", 18, false));
          var fInfo = el("div", "att-file-info");
          var fName = el("div", "att-file-name", att.filename || "Attachment");
          fName.setAttribute("dir", "auto");
          fInfo.appendChild(fName);
          if (att.sizeLabel) fInfo.appendChild(el("div", "att-file-size", att.sizeLabel));
          fc.appendChild(fIcon);
          fc.appendChild(fInfo);
          if (safeSrc) {
            var fDl = el("a", "att-file-dl");
            fDl.href = safeSrc;
            fDl.setAttribute("download", att.filename || "file");
            fDl.title = "Download file";
            fDl.appendChild(makeIcon("download", 15, false));
            fc.appendChild(fDl);
          }
          attsWrap.appendChild(fc);
        }
      }
      body.appendChild(attsWrap);
    }

    if (msg.embeds && msg.embeds.length) {
      var ems = el("div", "embeds");
      for (var ei = 0; ei < msg.embeds.length; ei++) {
        var emb = msg.embeds[ei];
        if (!emb) continue;
        var ec = el("div", "embed");
        ec.style.borderLeftColor = isValidHexColor(emb.color) ? emb.color.trim() : "#5865f2";
        if (emb.authorName) {
          var ea = el("div", "embed-author", emb.authorName);
          ea.setAttribute("dir", "auto");
          ec.appendChild(ea);
        }
        if (emb.title) {
          var et = el("div", "embed-title");
          et.setAttribute("dir", "auto");
          var eUrl = safeExternalUrl(emb.url);
          if (eUrl) {
            var eLink = document.createElement("a");
            eLink.href = eUrl;
            eLink.target = "_blank";
            eLink.rel = "noopener noreferrer";
            eLink.textContent = emb.title;
            et.appendChild(eLink);
          } else {
            et.textContent = emb.title;
          }
          ec.appendChild(et);
        }
        if (emb.description) {
          var ed = el("div", "embed-desc");
          ed.setAttribute("dir", "auto");
          renderMarkdown(ed, emb.description, queryNeedle);
          ec.appendChild(ed);
        }
        if (emb.footerText) {
          var ef = el("div", "embed-footer", emb.footerText);
          ef.setAttribute("dir", "auto");
          ec.appendChild(ef);
        }
        ems.appendChild(ec);
      }
      body.appendChild(ems);
    }

    if (msg.reactions && msg.reactions.length) {
      var rcs = el("div", "reacts");
      for (var ri = 0; ri < msg.reactions.length; ri++) {
        var r = msg.reactions[ri];
        if (!r) continue;
        var rp = el("span", "react");
        rp.appendChild(el("span", "react-emoji", String(r.name || "")));
        rp.appendChild(el("span", "react-count", String(r.count || 0)));
        rcs.appendChild(rp);
      }
      body.appendChild(rcs);
    }

    // Hover action toolbar
    var actions = el("div", "msg-actions");

    var copyTextBtn = el("button", "msg-action-btn");
    copyTextBtn.type = "button";
    copyTextBtn.title = "Copy message text";
    copyTextBtn.setAttribute("aria-label", "Copy message text");
    copyTextBtn.appendChild(makeIcon("copy", 14, false));
    copyTextBtn.onclick = (function (content) {
      return function () { copyToClipboard(content || "", "Message copied"); };
    })(msg.content || "");
    actions.appendChild(copyTextBtn);

    var starBtn = el("button", "msg-action-btn" + (isStarred ? " active" : ""));
    starBtn.type = "button";
    starBtn.title = isStarred ? "Remove bookmark" : "Bookmark message";
    starBtn.setAttribute("aria-label", isStarred ? "Remove bookmark" : "Bookmark message");
    starBtn.appendChild(makeIcon("star", 14, isStarred));
    starBtn.onclick = (function (key, rowEl, btnEl) {
      return function () {
        if (starredKeys.has(key)) {
          starredKeys.delete(key);
          rowEl.classList.remove("is-starred");
          btnEl.classList.remove("active");
          btnEl.textContent = "";
          btnEl.appendChild(makeIcon("star", 14, false));
          btnEl.title = "Bookmark message";
          showToast("Bookmark removed");
        } else {
          starredKeys.add(key);
          rowEl.classList.add("is-starred");
          btnEl.classList.add("active");
          btnEl.textContent = "";
          btnEl.appendChild(makeIcon("star", 14, true));
          btnEl.title = "Remove bookmark";
          showToast("Message bookmarked");
        }
        saveStringSet(STAR_KEY, starredKeys);
        drawerCacheKey = "";
        if (isDrawerOpen() && drawerTab === "saved") renderDrawer();
        if (chats.length === 1) renderSingleChatPanel();
        if (activeKind === "starred") refreshFeed({ scrollMode: "keep" });
      };
    })(starKey, row, starBtn);
    actions.appendChild(starBtn);

    var copyIdBtn = el("button", "msg-action-btn");
    copyIdBtn.type = "button";
    copyIdBtn.title = "Copy message ID";
    copyIdBtn.setAttribute("aria-label", "Copy message ID");
    copyIdBtn.appendChild(makeIcon("hash", 14, false));
    copyIdBtn.onclick = (function (mid) {
      return function () { copyToClipboard(mid || "", "ID copied: " + mid); };
    })(msg.id || "");
    actions.appendChild(copyIdBtn);

    if (hasFiltersOrSearch || isCombined) {
      var jBtn = el("button", "msg-action-btn");
      jBtn.type = "button";
      jBtn.title = "Jump to context";
      jBtn.setAttribute("aria-label", "Jump to context");
      jBtn.appendChild(makeIcon("jump", 14, false));
      jBtn.onclick = (function (tcid, tmid) {
        return function () { jumpToMessage(tcid, tmid, true); };
      })(msgChatId, msg.id);
      actions.appendChild(jBtn);
    }

    row.appendChild(gutter);
    row.appendChild(body);
    row.appendChild(actions);
    return row;
  }

  // Bidirectional batched feed rendering
  function createLoadMoreBar(isTop, total) {
    var bar = el("div", "load-more-bar" + (isTop ? " load-more-top" : " load-more-bottom"));
    var shownStart = viewStart + 1;
    var shownEnd = viewEnd;
    bar.appendChild(el("span", "load-more-text", "Showing " + shownStart.toLocaleString() + "\u2013" + shownEnd.toLocaleString() + " of " + total.toLocaleString() + " messages"));

    var btns = el("div", "load-more-btns");
    if (isTop) {
      var remTop = viewStart;
      var stepBtn = el("button", "pill", "Load " + Math.min(RENDER_BATCH, remTop) + " earlier");
      stepBtn.type = "button";
      stepBtn.onclick = function () {
        var prevH = feedEl.scrollHeight;
        var prevTop = feedEl.scrollTop;
        viewStart = Math.max(0, viewStart - RENDER_BATCH);
        renderCurrentWindow(false, null, "preserve-top", prevH, prevTop);
      };
      btns.appendChild(stepBtn);

      if (remTop <= 2500) {
        var allBtn = el("button", "pill", "Load all earlier");
        allBtn.type = "button";
        allBtn.onclick = function () {
          var prevH = feedEl.scrollHeight;
          var prevTop = feedEl.scrollTop;
          viewStart = 0;
          renderCurrentWindow(false, null, "preserve-top", prevH, prevTop);
        };
        btns.appendChild(allBtn);
      } else {
        var bigBtn = el("button", "pill", "Load 1,000 earlier");
        bigBtn.type = "button";
        bigBtn.onclick = function () {
          var prevH = feedEl.scrollHeight;
          var prevTop = feedEl.scrollTop;
          viewStart = Math.max(0, viewStart - 1000);
          renderCurrentWindow(false, null, "preserve-top", prevH, prevTop);
        };
        btns.appendChild(bigBtn);
      }
    } else {
      var remBot = total - viewEnd;
      var nextBtn = el("button", "pill", "Load " + Math.min(RENDER_BATCH, remBot) + " newer");
      nextBtn.type = "button";
      nextBtn.onclick = function () {
        var prevTop = feedEl.scrollTop;
        viewEnd = Math.min(total, viewEnd + RENDER_BATCH);
        renderCurrentWindow(false, null, "preserve-bottom", 0, prevTop);
      };
      btns.appendChild(nextBtn);

      var endBtn = el("button", "pill", sortOrder === "asc" ? "Jump to latest" : "Jump to oldest");
      endBtn.type = "button";
      endBtn.onclick = function () {
        viewEnd = total;
        viewStart = Math.max(0, total - RENDER_BATCH);
        renderCurrentWindow(false, null, "end");
      };
      btns.appendChild(endBtn);
    }

    bar.appendChild(btns);
    return bar;
  }

  function renderCurrentWindow(keepScrollPos, focusMsgId, scrollMode, prevScrollH, prevScrollTop) {
    if (!feedEl) return;
    stopActiveAudio();
    var savedTop = keepScrollPos ? feedEl.scrollTop : (prevScrollTop || 0);
    feedEl.textContent = "";

    var isCombined = activeChatId === COMBINED_ID;
    var cm = !isCombined && activeChatId ? chatById.get(activeChatId) : null;
    if (!isCombined && !cm) {
      feedEl.appendChild(el("div", "empty", "No chats to display."));
      updateMatchCounter();
      return;
    }

    var idx = ensureChatIndex(activeChatId);
    var total = filteredIndices.length;

    if (activeChatNameEl) {
      activeChatNameEl.textContent = isCombined ? "All Chats Combined" : cm.name;
      activeChatNameEl.setAttribute("dir", "auto");
    }
    if (standaloneLinkEl) {
      var stUrl = (!isCombined && cm && cm.count > 0) ? safeStandaloneUrl(cm.chat.filename) : "";
      if (stUrl) {
        standaloneLinkEl.href = stUrl;
        standaloneLinkEl.style.display = "inline-flex";
      } else {
        standaloneLinkEl.style.display = "none";
      }
    }
    if (activeChatMetaEl) {
      if (!isCombined && cm && cm.skipped) {
        activeChatMetaEl.textContent = cm.chat.skippedReason;
      } else {
        activeChatMetaEl.textContent = total.toLocaleString() + " of " + idx.msgs.length.toLocaleString() + (idx.msgs.length === 1 ? " message" : " messages");
      }
    }

    if (total === 0) {
      var emptyMsg = (!isCombined && cm && cm.skipped)
        ? ("Skipped: " + cm.chat.skippedReason)
        : "No matching messages.";
      feedEl.appendChild(el("div", "empty", emptyMsg));
      if (stickyDateEl) stickyDateEl.classList.remove("visible");
      updateMatchCounter();
      return;
    }

    viewStart = Math.max(0, Math.min(viewStart, total - 1));
    viewEnd = Math.max(viewStart + 1, Math.min(viewEnd, total));

    var frag = document.createDocumentFragment();
    if (viewStart > 0) {
      frag.appendChild(createLoadMoreBar(true, total));
    }

    var queryNeedle = searchQuery.trim().toLowerCase();
    var hasFiltersOrSearch = Boolean(queryNeedle) || activeKind !== "all" || Boolean(activeAuthorId) || Boolean(dateFrom) || Boolean(dateTo);
    var activeMsgOrigIdx = (queryNeedle && activeMatchPos >= 0 && activeMatchPos < total) ? filteredIndices[activeMatchPos] : -1;

    var lastDateKey = null;
    var lastAuthor = "";
    var lastChatName = "";
    var lastTime = 0;

    for (var pos = viewStart; pos < viewEnd; pos++) {
      var origIdx = filteredIndices[pos];
      var msg = idx.msgs[origIdx];
      var tsMs = idx.tsMs[origIdx];
      var dk = idx.dateKeys[origIdx] || (msg.timestamp || "unknown");

      if (dk !== lastDateKey) {
        var sepText = formatDateHeading(tsMs, msg.timestamp);
        var sep = el("div", "date-sep", sepText);
        sep.setAttribute("data-date-label", sepText);
        frag.appendChild(sep);
        lastDateKey = dk;
        lastAuthor = "";
        lastChatName = "";
      }

      var curChatName = msg.channelName || "";
      var authorKey = msg.authorId || msg.authorName || "";
      var timeDiff = Math.abs(tsMs - lastTime);
      var isGroupStart =
        authorKey !== lastAuthor ||
        (isCombined && curChatName !== lastChatName) ||
        isNaN(timeDiff) ||
        timeDiff > GROUP_WINDOW_MS ||
        Boolean(msg.replyId);

      lastAuthor = authorKey;
      lastChatName = curChatName;
      lastTime = tsMs;

      frag.appendChild(
        createMessageRow(
          msg,
          tsMs,
          dk,
          isGroupStart,
          isCombined,
          hasFiltersOrSearch,
          origIdx === activeMsgOrigIdx,
          queryNeedle
        )
      );
    }

    if (viewEnd < total) {
      frag.appendChild(createLoadMoreBar(false, total));
    }

    feedEl.appendChild(frag);
    updateMatchCounter();

    if (focusMsgId) {
      var targetEl = findMessageElement(focusMsgId);
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: "auto", block: "center" });
        flashMessage(targetEl);
        scheduleStickyUpdate();
        return;
      }
    }

    var mode = scrollMode || (keepScrollPos ? "keep" : (sortOrder === "asc" ? "end" : "start"));
    if (mode === "preserve-top" && prevScrollH > 0) {
      feedEl.scrollTop = Math.max(0, savedTop + (feedEl.scrollHeight - prevScrollH));
    } else if (mode === "preserve-bottom" || mode === "keep") {
      feedEl.scrollTop = savedTop;
    } else if (mode === "start") {
      feedEl.scrollTop = 0;
    } else {
      feedEl.scrollTop = feedEl.scrollHeight;
    }
    scheduleStickyUpdate();
  }

  function findMessageElement(msgId) {
    if (!feedEl || !msgId) return null;
    var nodes = feedEl.querySelectorAll("[data-msg-id]");
    for (var i = 0; i < nodes.length; i++) {
      if (nodes[i].getAttribute("data-msg-id") === msgId) return nodes[i];
    }
    return null;
  }

  function flashMessage(node) {
    if (!node) return;
    node.classList.remove("msg-jump-highlight");
    void node.offsetWidth;
    node.classList.add("msg-jump-highlight");
    if (highlightTimer) clearTimeout(highlightTimer);
    highlightTimer = setTimeout(function () {
      node.classList.remove("msg-jump-highlight");
    }, 2400);
  }

  function centerWindowOnPos(pos) {
    var total = filteredIndices.length;
    if (total === 0) {
      viewStart = 0;
      viewEnd = 0;
      return;
    }
    var half = Math.floor(RENDER_BATCH / 2);
    viewStart = Math.max(0, pos - half);
    viewEnd = Math.min(total, viewStart + RENDER_BATCH);
    if (viewEnd === total) viewStart = Math.max(0, total - RENDER_BATCH);
  }

  function refreshFeed(opts) {
    if (!activeChatId) return;
    var options = opts || {};
    var idx = ensureChatIndex(activeChatId);
    filteredIndices = computeFilteredIndices(idx);
    var total = filteredIndices.length;

    if (searchQuery.trim() && total > 0) {
      if (options.resetMatch !== false) {
        activeMatchPos = sortOrder === "asc" ? total - 1 : 0;
      } else if (activeMatchPos >= total) {
        activeMatchPos = total - 1;
      }
    } else {
      activeMatchPos = -1;
    }

    var mode = options.scrollMode || (sortOrder === "asc" ? "end" : "start");
    if (typeof options.focusPos === "number" && options.focusPos >= 0 && options.focusPos < total) {
      centerWindowOnPos(options.focusPos);
      renderCurrentWindow(false, idx.msgs[filteredIndices[options.focusPos]].id, "center");
      return;
    }
    if (mode === "end") {
      viewEnd = total;
      viewStart = Math.max(0, total - RENDER_BATCH);
    } else if (mode === "start") {
      viewStart = 0;
      viewEnd = Math.min(total, RENDER_BATCH);
    } else {
      if (viewEnd > total) viewEnd = total;
      if (viewStart >= viewEnd) viewStart = Math.max(0, viewEnd - RENDER_BATCH);
    }
    renderCurrentWindow(mode === "keep", options.focusMsgId || null, mode);
  }

  function stepMatch(delta) {
    var total = filteredIndices.length;
    if (!searchQuery.trim() || total === 0) return;
    if (activeMatchPos < 0) {
      activeMatchPos = delta > 0 ? 0 : total - 1;
    } else {
      activeMatchPos = (activeMatchPos + delta + total) % total;
    }
    var idx = ensureChatIndex(activeChatId);
    var targetMsg = idx.msgs[filteredIndices[activeMatchPos]];
    if (activeMatchPos < viewStart || activeMatchPos >= viewEnd) {
      centerWindowOnPos(activeMatchPos);
      renderCurrentWindow(false, targetMsg.id, "center");
    } else {
      var prevActive = feedEl.querySelector(".msg.is-match-active");
      if (prevActive) prevActive.classList.remove("is-match-active");
      var targetEl = findMessageElement(targetMsg.id);
      if (targetEl) {
        targetEl.classList.add("is-match-active");
        targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
        flashMessage(targetEl);
      }
      updateMatchCounter();
    }
  }

  function jumpToMessage(targetChatId, targetMsgId, saveState) {
    var resolvedChatId = targetChatId;
    if (!resolvedChatId || !chatById.has(resolvedChatId)) {
      var g = resolveReply(targetMsgId, activeChatId);
      if (!g) {
        showToast("Message not found in archive");
        return;
      }
      resolvedChatId = g.chatId;
    }

    var idx = ensureChatIndex(resolvedChatId);
    var foundOrig = idx.idToIdx.get(String(targetMsgId));
    if (foundOrig === undefined) {
      showToast("Message not found in chat");
      return;
    }

    if (saveState) {
      var hasActiveView = Boolean(searchQuery.trim()) || activeKind !== "all" || Boolean(activeAuthorId) || Boolean(dateFrom) || Boolean(dateTo) || activeChatId === COMBINED_ID;
      if (hasActiveView) {
        lastSearchState = {
          chatId: activeChatId,
          query: searchQuery,
          kind: activeKind,
          authorId: activeAuthorId,
          dateFrom: dateFrom,
          dateTo: dateTo,
          sortOrder: sortOrder
        };
      }
    }

    activeChatId = resolvedChatId;
    searchQuery = "";
    if (msgSearchEl) msgSearchEl.value = "";
    activeKind = "all";
    activeAuthorId = "";
    dateFrom = "";
    dateTo = "";
    activeMatchPos = -1;
    populateAuthorFilter(idx);
    syncFilterUI();
    updateBackToSearchBtn();
    updateSidebarActiveClass();

    filteredIndices = computeFilteredIndices(idx);
    var pos = sortOrder === "asc" ? foundOrig : (idx.msgs.length - 1 - foundOrig);
    centerWindowOnPos(pos);
    renderCurrentWindow(false, targetMsgId, "center");
    drawerCacheKey = "";
    if (isDrawerOpen()) renderDrawer();
  }

  function resetAllFilters() {
    searchQuery = "";
    if (msgSearchEl) msgSearchEl.value = "";
    activeKind = "all";
    activeAuthorId = "";
    dateFrom = "";
    dateTo = "";
    sortOrder = "asc";
    activeMatchPos = -1;
    lastSearchState = null;
    updateBackToSearchBtn();
    syncFilterUI();
    refreshFeed({ scrollMode: "end" });
    if (chats.length === 1) renderSingleChatPanel();
  }

  // Sticky floating date header & FAB
  function updateStickyDate() {
    scrollRaf = null;
    if (!feedEl) return;
    if (feedFabEl) {
      feedFabEl.classList.toggle("visible", feedEl.scrollHeight > feedEl.clientHeight + 160);
    }
    if (!stickyDateEl) return;
    if (feedEl.scrollTop < 48 || !filteredIndices.length) {
      stickyDateEl.classList.remove("visible");
      return;
    }
    var seps = feedEl.querySelectorAll(".date-sep");
    if (!seps.length) {
      stickyDateEl.classList.remove("visible");
      return;
    }
    var feedTop = feedEl.getBoundingClientRect().top + 12;
    var activeLabel = seps[0].getAttribute("data-date-label") || seps[0].textContent || "";
    for (var i = 0; i < seps.length; i++) {
      if (seps[i].getBoundingClientRect().top <= feedTop) {
        activeLabel = seps[i].getAttribute("data-date-label") || seps[i].textContent || "";
      } else {
        break;
      }
    }
    if (activeLabel) {
      stickyDateEl.textContent = activeLabel;
      stickyDateEl.classList.add("visible");
    } else {
      stickyDateEl.classList.remove("visible");
    }
  }

  function scheduleStickyUpdate() {
    if (scrollRaf !== null) return;
    scrollRaf = window.requestAnimationFrame(updateStickyDate);
  }

  function jumpToDate(isoDate) {
    if (!isoDate || !activeChatId) return;
    var idx = ensureChatIndex(activeChatId);
    if (!filteredIndices.length) {
      showToast("No messages in current view");
      return;
    }
    var targetPos = -1;
    for (var i = 0; i < filteredIndices.length; i++) {
      var dk = idx.dateKeys[filteredIndices[i]];
      if (!dk) continue;
      if (sortOrder === "asc" ? dk >= isoDate : dk <= isoDate) {
        targetPos = i;
        break;
      }
    }
    if (targetPos === -1) {
      showToast("No messages on or after " + isoDate);
      return;
    }
    var targetMsg = idx.msgs[filteredIndices[targetPos]];
    centerWindowOnPos(targetPos);
    renderCurrentWindow(false, targetMsg.id, "center");
    showToast("Jumped to " + (idx.dateKeys[filteredIndices[targetPos]] || isoDate));
  }

  // Right Info Drawer (lazy computation)
  function isDrawerOpen() {
    return Boolean(appEl && appEl.classList.contains("drawer-open"));
  }

  function toggleDrawer(forceOpen) {
    if (!appEl) return;
    var next = typeof forceOpen === "boolean" ? forceOpen : !isDrawerOpen();
    appEl.classList.toggle("drawer-open", next);
    if (drawerToggleBtn) {
      drawerToggleBtn.classList.toggle("active", next);
      drawerToggleBtn.setAttribute("aria-expanded", next ? "true" : "false");
    }
    if (next) renderDrawer();
  }

  function syncDrawerTabs() {
    var tabs = document.querySelectorAll(".drawer-tab[data-tab]");
    for (var i = 0; i < tabs.length; i++) {
      var on = tabs[i].getAttribute("data-tab") === drawerTab;
      tabs[i].classList.toggle("active", on);
      tabs[i].setAttribute("aria-selected", on ? "true" : "false");
    }
  }

  function getDrawerStats(idx) {
    if (idx.stats) return idx.stats;
    var n = idx.msgs.length;
    var buckets = new Array(16);
    var bucketRanges = new Array(16);
    for (var bi = 0; bi < 16; bi++) {
      buckets[bi] = 0;
      bucketRanges[bi] = "";
    }
    var minT = idx.firstTsMs;
    var maxT = idx.lastTsMs;
    var span = (!isNaN(minT) && !isNaN(maxT) && maxT > minT) ? (maxT - minT) : 0;
    if (span > 0) {
      for (var k = 0; k < 16; k++) {
        var bStart = minT + (span * k) / 16;
        var bEnd = minT + (span * (k + 1)) / 16;
        bucketRanges[k] = formatShortDate(bStart) + " \u2013 " + formatShortDate(bEnd);
      }
    }

    var emojiMap = new Map();
    for (var i = 0; i < n; i++) {
      var t = idx.tsMs[i];
      if (!isNaN(t)) {
        var bIdx = span > 0 ? Math.min(15, Math.floor(((t - minT) / span) * 16)) : 15;
        buckets[bIdx]++;
      }
      var reacts = idx.msgs[i].reactions;
      if (reacts && reacts.length) {
        for (var r = 0; r < reacts.length; r++) {
          var rc = reacts[r];
          if (!rc || !rc.name) continue;
          emojiMap.set(rc.name, (emojiMap.get(rc.name) || 0) + (Number(rc.count) || 1));
        }
      }
    }
    var topEmojis = Array.from(emojiMap.entries()).sort(function (a, b) {
      return b[1] - a[1];
    }).slice(0, 12);

    idx.stats = {
      buckets: buckets,
      bucketRanges: bucketRanges,
      topEmojis: topEmojis
    };
    return idx.stats;
  }

  function renderDrawerOverview(idx) {
    var authors = ensureAuthors(idx);
    var stats = getDrawerStats(idx);

    var grid = el("div", "stat-grid");
    var addCard = function (label, val) {
      var card = el("div", "stat-card");
      card.appendChild(el("div", "stat-value", val));
      card.appendChild(el("div", "stat-label", label));
      grid.appendChild(card);
    };
    addCard("Messages", idx.msgs.length.toLocaleString());
    addCard("Authors", authors.length.toLocaleString());
    addCard("Active Days", idx.activeDays.toLocaleString());
    addCard("Media", idx.mediaTotal.toLocaleString());
    drawerBodyEl.appendChild(grid);

    if (!isNaN(idx.firstTsMs) && !isNaN(idx.lastTsMs)) {
      var spanSec = el("div", "drawer-section");
      spanSec.appendChild(el("div", "drawer-section-title", "Date Span"));
      spanSec.appendChild(el("div", "sb-meta", formatShortDate(idx.firstTsMs) + " \u2013 " + formatShortDate(idx.lastTsMs)));
      drawerBodyEl.appendChild(spanSec);
    }

    // 16-bucket spark chart
    var sparkSec = el("div", "drawer-section");
    sparkSec.appendChild(el("div", "drawer-section-title", "Activity Over Time"));
    var spark = el("div", "spark-chart");
    var maxB = 1;
    for (var mb = 0; mb < 16; mb++) {
      if (stats.buckets[mb] > maxB) maxB = stats.buckets[mb];
    }
    for (var sb = 0; sb < 16; sb++) {
      var bar = el("div", "spark-bar");
      var pct = stats.buckets[sb] === 0 ? 4 : Math.max(8, Math.round((stats.buckets[sb] / maxB) * 100));
      bar.style.height = pct + "%";
      bar.title = (stats.bucketRanges[sb] ? stats.bucketRanges[sb] + ": " : "") + stats.buckets[sb].toLocaleString() + " msgs";
      spark.appendChild(bar);
    }
    sparkSec.appendChild(spark);
    drawerBodyEl.appendChild(sparkSec);

    // Top 10 authors (click to filter)
    if (authors.length) {
      var aSec = el("div", "drawer-section");
      aSec.appendChild(el("div", "drawer-section-title", "Top Authors"));
      var bars = el("div", "author-bars");
      var top10 = authors.slice(0, 10);
      var maxA = top10[0].count || 1;
      for (var ai = 0; ai < top10.length; ai++) {
        (function (au) {
          var row = el("button", "author-bar-row" + (activeAuthorId === au.id ? " active" : ""));
          row.type = "button";
          var hd = el("div", "author-bar-head");
          var nm = el("span", "", au.name);
          nm.setAttribute("dir", "auto");
          hd.appendChild(nm);
          hd.appendChild(el("span", "", au.count.toLocaleString()));
          var track = el("div", "author-bar-track");
          var fill = el("div", "author-bar-fill");
          fill.style.width = Math.max(4, Math.round((au.count / maxA) * 100)) + "%";
          fill.style.background = avatarColor(au.id || au.name);
          track.appendChild(fill);
          row.appendChild(hd);
          row.appendChild(track);
          row.onclick = function () {
            activeAuthorId = activeAuthorId === au.id ? "" : au.id;
            syncFilterUI();
            refreshFeed({ scrollMode: "end" });
            drawerCacheKey = "";
            renderDrawer();
          };
          bars.appendChild(row);
        })(top10[ai]);
      }
      aSec.appendChild(bars);
      drawerBodyEl.appendChild(aSec);
    }

    // Media & message breakdown chips
    var bSec = el("div", "drawer-section");
    bSec.appendChild(el("div", "drawer-section-title", "Breakdown"));
    var bGrid = el("div", "breakdown-grid");
    var chips = [
      ["image", "Images", idx.imageCount],
      ["video", "Videos", idx.videoCount],
      ["audio", "Voice Notes", idx.voiceCount],
      ["audio", "Audio", idx.audioCount],
      ["file", "Files", idx.fileCount],
      ["link", "Links", idx.linkCount],
      ["pinned", "Pinned", idx.pinnedCount],
      ["reply", "Replies", idx.replyCount]
    ];
    for (var ci2 = 0; ci2 < chips.length; ci2++) {
      (function (kind, label, cnt) {
        var chip = el("button", "breakdown-chip", label + ": " + cnt.toLocaleString());
        chip.type = "button";
        chip.onclick = function () {
          activeKind = activeKind === kind ? "all" : kind;
          syncFilterUI();
          refreshFeed({ scrollMode: "end" });
        };
        bGrid.appendChild(chip);
      })(chips[ci2][0], chips[ci2][1], chips[ci2][2]);
    }
    bSec.appendChild(bGrid);
    drawerBodyEl.appendChild(bSec);

    // Top 12 emojis
    if (stats.topEmojis.length) {
      var eSec = el("div", "drawer-section");
      eSec.appendChild(el("div", "drawer-section-title", "Top Reactions"));
      var eWrap = el("div", "emoji-chips");
      for (var ei = 0; ei < stats.topEmojis.length; ei++) {
        var em = stats.topEmojis[ei];
        var eChip = el("span", "emoji-chip", em[0] + " " + em[1].toLocaleString());
        eWrap.appendChild(eChip);
      }
      eSec.appendChild(eWrap);
      drawerBodyEl.appendChild(eSec);
    }
  }

  function renderDrawerMedia(idx) {
    var subBar = el("div", "drawer-sub-pills");
    var subs = [["all", "All"], ["image", "Images"], ["video", "Videos"]];
    for (var s = 0; s < subs.length; s++) {
      (function (val, label) {
        var btn = el("button", "pill" + (drawerMediaSub === val ? " active" : ""), label);
        btn.type = "button";
        btn.onclick = function () {
          drawerMediaSub = val;
          drawerMediaLimit = DRAWER_BATCH;
          drawerCacheKey = "";
          renderDrawer();
        };
        subBar.appendChild(btn);
      })(subs[s][0], subs[s][1]);
    }
    drawerBodyEl.appendChild(subBar);

    var items = buildLightboxItemsFromChat(idx, drawerMediaSub, false);
    if (!items.length) {
      drawerBodyEl.appendChild(el("div", "empty", "No media in this chat."));
      return;
    }

    var grid = el("div", "media-grid");
    var showCount = Math.min(items.length, drawerMediaLimit);
    for (var i = items.length - 1; i >= items.length - showCount; i--) {
      (function (item) {
        var tile = el("div", "media-tile");
        if (item.kind === "video") {
          var vEl = document.createElement("video");
          vEl.src = item.src;
          vEl.preload = "none";
          vEl.muted = true;
          tile.appendChild(vEl);
          tile.appendChild(el("span", "media-tile-badge", "VID"));
        } else {
          var img = document.createElement("img");
          img.src = item.src;
          img.alt = item.filename;
          img.loading = "lazy";
          img.onerror = function () {
            this.style.display = "none";
            tile.classList.add("is-broken");
          };
          tile.appendChild(img);
        }
        var jBtn = el("button", "media-tile-jump");
        jBtn.type = "button";
        jBtn.title = "Jump to message";
        jBtn.setAttribute("aria-label", "Jump to message");
        jBtn.appendChild(makeIcon("jump", 12, false));
        jBtn.onclick = function (ev) {
          ev.stopPropagation();
          jumpToMessage(item.chatId, item.msgId, true);
        };
        tile.onclick = function () {
          openLightbox(item.src, item.msgId, items);
        };
        tile.appendChild(jBtn);
        grid.appendChild(tile);
      })(items[i]);
    }
    drawerBodyEl.appendChild(grid);

    if (items.length > showCount) {
      var more = el("button", "pill sb-load-more", "Load " + Math.min(DRAWER_BATCH, items.length - showCount) + " more (" + (items.length - showCount).toLocaleString() + " left)");
      more.type = "button";
      more.onclick = function () {
        drawerMediaLimit += DRAWER_BATCH;
        drawerCacheKey = "";
        renderDrawer();
      };
      drawerBodyEl.appendChild(more);
    }
  }

  function renderDrawerFiles(idx) {
    var subBar = el("div", "drawer-sub-pills");
    var subs = [["voice", "Voice"], ["audio", "Audio"], ["file", "Files"]];
    for (var s = 0; s < subs.length; s++) {
      (function (val, label) {
        var btn = el("button", "pill" + (drawerFilesSub === val ? " active" : ""), label);
        btn.type = "button";
        btn.onclick = function () {
          drawerFilesSub = val;
          drawerFilesLimit = DRAWER_BATCH;
          drawerCacheKey = "";
          renderDrawer();
        };
        subBar.appendChild(btn);
      })(subs[s][0], subs[s][1]);
    }
    drawerBodyEl.appendChild(subBar);

    var collected = [];
    for (var i = idx.msgs.length - 1; i >= 0; i--) {
      var f = idx.flags[i];
      if (drawerFilesSub === "voice" && !(f & F_VOICE)) continue;
      if (drawerFilesSub === "audio" && !(f & F_AUDIO)) continue;
      if (drawerFilesSub === "file" && !(f & F_FILE)) continue;
      var m = idx.msgs[i];
      var atts = m.attachments || [];
      for (var a = 0; a < atts.length; a++) {
        var att = atts[a];
        if (!att) continue;
        if (drawerFilesSub === "voice" && !(att.kind === "audio" && att.isVoice)) continue;
        if (drawerFilesSub === "audio" && att.kind !== "audio") continue;
        if (drawerFilesSub === "file" && att.kind !== "file") continue;
        collected.push({ att: att, msg: m, tsMs: idx.tsMs[i] });
      }
    }

    if (!collected.length) {
      drawerBodyEl.appendChild(el("div", "empty", "No " + drawerFilesSub + " attachments."));
      return;
    }

    var list = el("div", "file-list");
    var showCount = Math.min(collected.length, drawerFilesLimit);
    for (var k = 0; k < showCount; k++) {
      var entry = collected[k];
      if (drawerFilesSub === "voice" || drawerFilesSub === "audio") {
        var wrap = el("div", "drawer-audio-item");
        wrap.appendChild(createVoicePlayer(entry.att, entry.msg.id));
        var meta = el("div", "saved-item-head");
        var au = el("span", "", entry.msg.authorName + " \u2022 " + formatShortDate(entry.tsMs));
        au.setAttribute("dir", "auto");
        meta.appendChild(au);
        var jBtn = el("button", "btn-ghost-sm", "Jump");
        jBtn.type = "button";
        jBtn.onclick = (function (cid, mid) {
          return function () { jumpToMessage(cid, mid, true); };
        })(entry.msg.channelId || activeChatId, entry.msg.id);
        meta.appendChild(jBtn);
        wrap.appendChild(meta);
        list.appendChild(wrap);
      } else {
        var row = el("div", "file-row");
        var fIcon = el("div", "att-file-icon");
        fIcon.appendChild(makeIcon("file", 16, false));
        var fInfo = el("div", "att-file-info");
        var fn = el("div", "att-file-name", entry.att.filename || "File");
        fn.setAttribute("dir", "auto");
        fInfo.appendChild(fn);
        fInfo.appendChild(el("div", "att-file-size", [entry.att.sizeLabel, formatShortDate(entry.tsMs)].filter(Boolean).join(" \u2022 ")));
        row.appendChild(fIcon);
        row.appendChild(fInfo);
        var safeSrc = safeMediaUrl(entry.att.src);
        if (safeSrc) {
          var dl = el("a", "att-file-dl");
          dl.href = safeSrc;
          dl.setAttribute("download", entry.att.filename || "file");
          dl.title = "Download";
          dl.appendChild(makeIcon("download", 14, false));
          row.appendChild(dl);
        }
        var jb = el("button", "msg-action-btn");
        jb.type = "button";
        jb.title = "Jump to message";
        jb.appendChild(makeIcon("jump", 13, false));
        jb.onclick = (function (cid, mid) {
          return function () { jumpToMessage(cid, mid, true); };
        })(entry.msg.channelId || activeChatId, entry.msg.id);
        row.appendChild(jb);
        list.appendChild(row);
      }
    }
    drawerBodyEl.appendChild(list);

    if (collected.length > showCount) {
      var more = el("button", "pill sb-load-more", "Load " + Math.min(DRAWER_BATCH, collected.length - showCount) + " more (" + (collected.length - showCount).toLocaleString() + " left)");
      more.type = "button";
      more.onclick = function () {
        drawerFilesLimit += DRAWER_BATCH;
        drawerCacheKey = "";
        renderDrawer();
      };
      drawerBodyEl.appendChild(more);
    }
  }

  function renderSavedMsgCard(msg, tsMs, label) {
    var item = el("div", "saved-item");
    var hd = el("div", "saved-item-head");
    var who = el("span", "", (msg.authorName || "Unknown") + " \u2022 " + formatShortDate(tsMs));
    who.setAttribute("dir", "auto");
    hd.appendChild(who);
    var btns = el("span", "");
    var jBtn = el("button", "btn-ghost-sm", "Jump");
    jBtn.type = "button";
    jBtn.onclick = function () {
      jumpToMessage(msg.channelId || activeChatId, msg.id, true);
    };
    btns.appendChild(jBtn);
    hd.appendChild(btns);
    var txt = el("div", "saved-item-text", buildReplySnippet(msg) || label);
    txt.setAttribute("dir", "auto");
    item.appendChild(hd);
    item.appendChild(txt);
    return item;
  }

  function renderDrawerSaved(idx) {
    // 1. Local bookmarks
    var starred = [];
    var pinned = [];
    var links = [];
    var urlRe = /https?:\/\/[^\s<>"'\x60]+/gi;

    for (var i = idx.msgs.length - 1; i >= 0; i--) {
      var m = idx.msgs[i];
      var t = idx.tsMs[i];
      var f = idx.flags[i];
      if (starredKeys.has(msgStarKey(m.channelId || activeChatId, m.id))) {
        starred.push({ msg: m, tsMs: t });
      }
      if (f & F_PINNED) {
        pinned.push({ msg: m, tsMs: t });
      }
      if ((f & F_LINK) && links.length < drawerLinksLimit + 1) {
        if (m.content) {
          urlRe.lastIndex = 0;
          var match;
          while ((match = urlRe.exec(m.content)) !== null) {
            var clean = safeExternalUrl(trimTrailingUrlPunct(match[0]));
            if (clean) links.push({ url: clean, msg: m, tsMs: t });
            if (links.length >= drawerLinksLimit + 1) break;
          }
        }
        if (m.embeds && m.embeds.length && links.length < drawerLinksLimit + 1) {
          for (var e = 0; e < m.embeds.length; e++) {
            var eu = safeExternalUrl(m.embeds[e] && m.embeds[e].url);
            if (eu) links.push({ url: eu, msg: m, tsMs: t });
            if (links.length >= drawerLinksLimit + 1) break;
          }
        }
      }
    }

    var starSec = el("div", "drawer-section");
    starSec.appendChild(el("div", "drawer-section-title", "Bookmarked (" + starred.length.toLocaleString() + ")"));
    if (!starred.length) {
      starSec.appendChild(el("div", "sb-meta", "Star messages to bookmark them locally."));
    } else {
      var sc = Math.min(starred.length, drawerSavedLimit);
      for (var si = 0; si < sc; si++) {
        starSec.appendChild(renderSavedMsgCard(starred[si].msg, starred[si].tsMs, "Bookmarked"));
      }
    }
    drawerBodyEl.appendChild(starSec);

    var pinSec = el("div", "drawer-section");
    pinSec.appendChild(el("div", "drawer-section-title", "Pinned (" + pinned.length.toLocaleString() + ")"));
    if (!pinned.length) {
      pinSec.appendChild(el("div", "sb-meta", "No pinned messages in this chat."));
    } else {
      var pc = Math.min(pinned.length, drawerSavedLimit);
      for (var pi = 0; pi < pc; pi++) {
        pinSec.appendChild(renderSavedMsgCard(pinned[pi].msg, pinned[pi].tsMs, "Pinned"));
      }
    }
    drawerBodyEl.appendChild(pinSec);

    var linkSec = el("div", "drawer-section");
    linkSec.appendChild(el("div", "drawer-section-title", "Links (" + idx.linkCount.toLocaleString() + " msgs)"));
    if (!links.length) {
      linkSec.appendChild(el("div", "sb-meta", "No links found."));
    } else {
      var lList = el("div", "link-list");
      var showLinks = Math.min(links.length, drawerLinksLimit);
      for (var li = 0; li < showLinks; li++) {
        var lk = links[li];
        var lRow = el("div", "link-row");
        var a = document.createElement("a");
        a.href = lk.url;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.setAttribute("dir", "ltr");
        a.textContent = lk.url.length > 64 ? lk.url.slice(0, 64) + "\u2026" : lk.url;
        var lMeta = el("div", "saved-item-head");
        lMeta.appendChild(el("span", "", (lk.msg.authorName || "") + " \u2022 " + formatShortDate(lk.tsMs)));
        var lj = el("button", "btn-ghost-sm", "Jump");
        lj.type = "button";
        lj.onclick = (function (cid, mid) {
          return function () { jumpToMessage(cid, mid, true); };
        })(lk.msg.channelId || activeChatId, lk.msg.id);
        lMeta.appendChild(lj);
        lRow.appendChild(a);
        lRow.appendChild(lMeta);
        lList.appendChild(lRow);
      }
      linkSec.appendChild(lList);
      if (links.length > drawerLinksLimit) {
        var moreL = el("button", "pill sb-load-more", "Load more links");
        moreL.type = "button";
        moreL.onclick = function () {
          drawerLinksLimit += SAVED_BATCH;
          drawerCacheKey = "";
          renderDrawer();
        };
        linkSec.appendChild(moreL);
      }
    }
    drawerBodyEl.appendChild(linkSec);
  }

  function renderDrawer() {
    if (!drawerBodyEl || !activeChatId) return;
    syncDrawerTabs();
    var cacheKey = [activeChatId, drawerTab, drawerMediaSub, drawerFilesSub, drawerMediaLimit, drawerFilesLimit, drawerSavedLimit, drawerLinksLimit, activeAuthorId, starredKeys.size, prefs.time].join("|");
    if (cacheKey === drawerCacheKey) return;
    drawerCacheKey = cacheKey;

    drawerBodyEl.textContent = "";
    var idx = ensureChatIndex(activeChatId);
    if (drawerTitleEl) {
      var cm = chatById.get(activeChatId);
      drawerTitleEl.textContent = activeChatId === COMBINED_ID ? "All Chats Info" : (cm ? cm.name : "Chat Info");
      drawerTitleEl.setAttribute("dir", "auto");
    }

    if (drawerTab === "overview") renderDrawerOverview(idx);
    else if (drawerTab === "media") renderDrawerMedia(idx);
    else if (drawerTab === "files") renderDrawerFiles(idx);
    else if (drawerTab === "saved") renderDrawerSaved(idx);
  }

  // Quick Switcher (Ctrl+K / Cmd+K)
  function fuzzyScore(textLower, queryLower) {
    if (!queryLower) return 1;
    if (textLower === queryLower) return 1000;
    var sub = textLower.indexOf(queryLower);
    if (sub === 0) return 600;
    if (sub !== -1) return 300 - Math.min(200, sub);
    if (queryLower.length > 32) return 0;
    var qi = 0;
    var gap = 0;
    for (var i = 0; i < textLower.length && qi < queryLower.length; i++) {
      if (textLower.charAt(i) === queryLower.charAt(qi)) {
        qi++;
      } else if (qi > 0) {
        gap++;
      }
    }
    if (qi === queryLower.length) return Math.max(10, 120 - gap);
    return 0;
  }

  var QS_COMMANDS = [
    { label: "Toggle Theme", meta: "Cycle dark / midnight / light / sepia", run: cycleTheme },
    { label: "Toggle Info Drawer", meta: "Stats, media, files, saved", run: function () { toggleDrawer(); } },
    { label: "Toggle Filter Bar", meta: "Show or hide search filters", run: toggleFilterBar },
    { label: "Toggle Density", meta: "Switch cozy / compact spacing", run: function () {
      var next = prefs.density === "compact" ? "cozy" : "compact";
      setPref("density", next, false);
      showToast("Density: " + next);
    } },
    { label: "Jump to Top", meta: "First message in current view", run: function () { jumpToEdge("start"); } },
    { label: "Jump to Bottom", meta: "Latest message in current view", run: function () { jumpToEdge("end"); } },
    { label: "Reset All Filters", meta: "Clear search, author, date, and kind", run: resetAllFilters },
    { label: "Open Settings", meta: "Theme, font size, direction, time", run: function () { toggleSettingsPopover(true); } },
    { label: "Keyboard Shortcuts", meta: "View all hotkeys (?)", run: function () { openShortcutsModal(); } }
  ];

  function renderQuickSwitcher() {
    if (!qsListEl) return;
    var q = qsInputEl ? qsInputEl.value.trim().toLowerCase() : "";
    qsListEl.textContent = "";
    qsItems = [];

    // Matching chats (capped at 40)
    var chatHits = [];
    if (chats.length > 1) {
      var allScore = q ? fuzzyScore("all chats combined", q) : 200;
      if (allScore > 0) {
        chatHits.push({ score: allScore, isCombined: true, id: COMBINED_ID, name: "All Chats Combined", meta: totalArchiveMsgs.toLocaleString() + " msgs" });
      }
    }
    for (var i = 0; i < chatMetas.length; i++) {
      var cm = chatMetas[i];
      var sc = q ? Math.max(fuzzyScore(cm.nameLower, q), fuzzyScore(cm.idLower, q)) : (favChatIds.has(cm.id) ? 500 : 100);
      if (sc > 0) {
        if (favChatIds.has(cm.id)) sc += 80;
        chatHits.push({
          score: sc,
          isCombined: false,
          id: cm.id,
          name: cm.name,
          count: cm.count,
          meta: cm.skipped ? "Skipped" : cm.count.toLocaleString() + " msgs"
        });
      }
    }
    chatHits.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return (b.count || 0) - (a.count || 0);
    });
    if (chatHits.length > QS_LIMIT) chatHits = chatHits.slice(0, QS_LIMIT);

    // Matching commands
    var cmdHits = [];
    for (var c = 0; c < QS_COMMANDS.length; c++) {
      var cmd = QS_COMMANDS[c];
      var cs = q ? fuzzyScore((cmd.label + " " + cmd.meta).toLowerCase(), q) : 50;
      if (cs > 0) cmdHits.push({ score: cs, cmd: cmd });
    }
    cmdHits.sort(function (a, b) { return b.score - a.score; });

    var appendItem = function (iconName, label, meta, onRun) {
      var idx = qsItems.length;
      var item = el("button", "qs-item" + (idx === qsActiveIdx ? " active" : ""));
      item.type = "button";
      item.setAttribute("data-qs-idx", String(idx));
      item.appendChild(makeIcon(iconName, 14, false));
      var lbl = el("span", "qs-item-label", label);
      lbl.setAttribute("dir", "auto");
      item.appendChild(lbl);
      item.appendChild(el("span", "qs-item-meta", meta));
      item.onclick = function () {
        closeQuickModal();
        onRun();
      };
      qsListEl.appendChild(item);
      qsItems.push({ el: item, run: onRun });
    };

    if (chatHits.length) {
      qsListEl.appendChild(el("div", "qs-group-label", "Chats"));
      for (var chIdx = 0; chIdx < chatHits.length; chIdx++) {
        (function (hit) {
          appendItem("chat", hit.name, hit.meta, function () { selectChat(hit.id); });
        })(chatHits[chIdx]);
      }
    }
    if (cmdHits.length) {
      qsListEl.appendChild(el("div", "qs-group-label", "Commands"));
      for (var cmIdx = 0; cmIdx < cmdHits.length; cmIdx++) {
        (function (cmd) {
          appendItem("cmd", cmd.label, cmd.meta, cmd.run);
        })(cmdHits[cmIdx].cmd);
      }
    }
    if (!qsItems.length) {
      qsListEl.appendChild(el("div", "empty", "No matching chats or commands."));
      qsActiveIdx = 0;
    } else if (qsActiveIdx >= qsItems.length) {
      qsActiveIdx = 0;
      qsItems[0].el.classList.add("active");
    }
  }

  function updateQsSelection() {
    for (var i = 0; i < qsItems.length; i++) {
      var active = i === qsActiveIdx;
      qsItems[i].el.classList.toggle("active", active);
      if (active) qsItems[i].el.scrollIntoView({ block: "nearest" });
    }
  }

  function openQuickModal() {
    if (!quickModalEl) return;
    closeSettingsPopover();
    closeShortcutsModal();
    quickModalEl.classList.add("open");
    qsActiveIdx = 0;
    if (qsInputEl) {
      qsInputEl.value = "";
      renderQuickSwitcher();
      setTimeout(function () { qsInputEl.focus(); }, 10);
    } else {
      renderQuickSwitcher();
    }
  }

  function closeQuickModal() {
    if (!quickModalEl) return;
    quickModalEl.classList.remove("open");
  }

  // Popovers, modals, sidebar toggles
  function toggleSettingsPopover(forceOpen) {
    if (!settingsPopoverEl) return;
    var next = typeof forceOpen === "boolean" ? forceOpen : !settingsPopoverEl.classList.contains("open");
    settingsPopoverEl.classList.toggle("open", next);
    if (settingsBtn) {
      settingsBtn.classList.toggle("active", next);
      settingsBtn.setAttribute("aria-expanded", next ? "true" : "false");
    }
  }

  function closeSettingsPopover() {
    if (!settingsPopoverEl) return;
    settingsPopoverEl.classList.remove("open");
    if (settingsBtn) {
      settingsBtn.classList.remove("active");
      settingsBtn.setAttribute("aria-expanded", "false");
    }
  }

  function openShortcutsModal() {
    if (!shortcutsModalEl) return;
    closeSettingsPopover();
    closeQuickModal();
    shortcutsModalEl.classList.add("open");
  }

  function closeShortcutsModal() {
    if (!shortcutsModalEl) return;
    shortcutsModalEl.classList.remove("open");
  }

  function toggleFilterBar() {
    if (!filterBarEl) return;
    if (filterBarEl.classList.contains("collapsed")) {
      filterBarEl.classList.remove("collapsed");
      filterBarEl.classList.add("advanced-open");
    } else {
      filterBarEl.classList.toggle("advanced-open");
    }
    syncFilterUI();
  }

  function closeMobileSidebar() {
    if (appEl) appEl.classList.remove("mobile-sidebar-open");
  }

  function toggleSidebar() {
    if (!appEl) return;
    if (window.innerWidth <= 900) {
      appEl.classList.toggle("mobile-sidebar-open");
    } else {
      appEl.classList.toggle("sidebar-collapsed");
    }
  }

  function jumpToEdge(edge) {
    if (!filteredIndices.length) return;
    var total = filteredIndices.length;
    if (edge === "start") {
      if (viewStart !== 0) {
        viewStart = 0;
        viewEnd = Math.min(total, RENDER_BATCH);
        renderCurrentWindow(false, null, "start");
      } else if (feedEl) {
        feedEl.scrollTop = 0;
      }
    } else {
      if (viewEnd !== total) {
        viewEnd = total;
        viewStart = Math.max(0, total - RENDER_BATCH);
        renderCurrentWindow(false, null, "end");
      } else if (feedEl) {
        feedEl.scrollTop = feedEl.scrollHeight;
      }
    }
  }

  function isEditableTarget(target) {
    if (!target || !target.tagName) return false;
    var tag = target.tagName.toLowerCase();
    return tag === "input" || tag === "textarea" || tag === "select" || Boolean(target.isContentEditable);
  }

  // Event wiring
  if (sidebarToggleBtn) sidebarToggleBtn.onclick = toggleSidebar;
  if (sidebarCloseBtn) sidebarCloseBtn.onclick = closeMobileSidebar;
  if (sidebarBackdropEl) sidebarBackdropEl.onclick = closeMobileSidebar;

  if (chatSearchEl) {
    chatSearchEl.oninput = function () {
      if (chatSearchDebounce) clearTimeout(chatSearchDebounce);
      chatSearchDebounce = setTimeout(function () {
        renderSidebar(false);
      }, 80);
    };
  }
  if (chatSortEl) {
    chatSortEl.onchange = function () {
      chatSort = chatSortEl.value || "count";
      renderSidebar(false);
    };
  }
  if (hideSkippedBtn) {
    hideSkippedBtn.onclick = function () {
      hideSkipped = !hideSkipped;
      hideSkippedBtn.classList.toggle("active", hideSkipped);
      hideSkippedBtn.setAttribute("aria-pressed", hideSkipped ? "true" : "false");
      renderSidebar(false);
    };
  }
  if (favoritesOnlyBtn) {
    favoritesOnlyBtn.onclick = function () {
      favoritesOnly = !favoritesOnly;
      favoritesOnlyBtn.classList.toggle("active", favoritesOnly);
      favoritesOnlyBtn.setAttribute("aria-pressed", favoritesOnly ? "true" : "false");
      renderSidebar(false);
    };
  }
  if (sidebarLoadMoreEl) {
    sidebarLoadMoreEl.onclick = appendMoreSidebar;
  }
  if (chatListEl) {
    chatListEl.addEventListener("scroll", function () {
      if (sidebarRendered >= sidebarFiltered.length) return;
      if (chatListEl.scrollHeight - chatListEl.scrollTop - chatListEl.clientHeight < 240) {
        appendMoreSidebar();
      }
    }, { passive: true });
  }

  if (quickSwitcherBtn) quickSwitcherBtn.onclick = openQuickModal;
  if (themeCycleBtn) themeCycleBtn.onclick = cycleTheme;
  if (themeQuickBtn) themeQuickBtn.onclick = cycleTheme;
  if (shortcutsBtn) shortcutsBtn.onclick = openShortcutsModal;
  if (shortcutsCloseBtn) shortcutsCloseBtn.onclick = closeShortcutsModal;
  if (shortcutsModalEl) {
    shortcutsModalEl.addEventListener("click", function (ev) {
      if (ev.target === shortcutsModalEl) closeShortcutsModal();
    });
  }

  if (settingsBtn) {
    settingsBtn.onclick = function (ev) {
      ev.stopPropagation();
      toggleSettingsPopover();
    };
  }
  if (settingsPopoverEl) {
    settingsPopoverEl.addEventListener("click", function (ev) {
      ev.stopPropagation();
    });
  }
  document.addEventListener("click", function (ev) {
    if (settingsPopoverEl && settingsPopoverEl.classList.contains("open")) {
      if (!settingsPopoverEl.contains(ev.target) && ev.target !== settingsBtn) {
        closeSettingsPopover();
      }
    }
  });

  var themeSwatches = document.querySelectorAll(".theme-swatch[data-theme-opt]");
  for (var tsi = 0; tsi < themeSwatches.length; tsi++) {
    themeSwatches[tsi].onclick = function () {
      setPref("theme", this.getAttribute("data-theme-opt") || "dark", false);
    };
  }
  var wireSeg = function (attr, key, rerender) {
    var btns = document.querySelectorAll(".seg-btn[" + attr + "]");
    for (var i = 0; i < btns.length; i++) {
      btns[i].onclick = function () {
        setPref(key, this.getAttribute(attr), rerender);
      };
    }
  };
  wireSeg("data-density-opt", "density", false);
  wireSeg("data-font-opt", "font", false);
  wireSeg("data-dir-opt", "dir", false);
  wireSeg("data-time-opt", "time", true);

  if (resetPrefsBtn) {
    resetPrefsBtn.onclick = function () {
      prefs = {
        theme: DEFAULT_PREFS.theme,
        density: DEFAULT_PREFS.density,
        font: DEFAULT_PREFS.font,
        dir: DEFAULT_PREFS.dir,
        time: DEFAULT_PREFS.time
      };
      safeRemove(PREFS_KEY);
      applyPrefs();
      renderCurrentWindow(true, null);
      drawerCacheKey = "";
      if (isDrawerOpen()) renderDrawer();
      showToast("Preferences reset");
    };
  }

  if (msgSearchEl) {
    msgSearchEl.oninput = function () {
      if (searchDebounce) clearTimeout(searchDebounce);
      var nextVal = msgSearchEl.value;
      if (clearSearchBtn) clearSearchBtn.style.display = nextVal ? "inline-flex" : "none";
      searchDebounce = setTimeout(function () {
        searchQuery = nextVal;
        lastSearchState = null;
        updateBackToSearchBtn();
        syncFilterUI();
        refreshFeed({ scrollMode: sortOrder === "asc" ? "end" : "start", resetMatch: true });
      }, 150);
    };
    msgSearchEl.onkeydown = function (ev) {
      if (ev.key === "Enter") {
        ev.preventDefault();
        if (searchDebounce) {
          clearTimeout(searchDebounce);
          searchDebounce = null;
          searchQuery = msgSearchEl.value;
          refreshFeed({ scrollMode: sortOrder === "asc" ? "end" : "start", resetMatch: true });
          return;
        }
        stepMatch(ev.shiftKey ? -1 : 1);
      }
    };
  }
  if (prevMatchBtn) prevMatchBtn.onclick = function () { stepMatch(-1); };
  if (nextMatchBtn) nextMatchBtn.onclick = function () { stepMatch(1); };
  if (clearSearchBtn) {
    clearSearchBtn.onclick = function () {
      if (searchDebounce) clearTimeout(searchDebounce);
      searchQuery = "";
      if (msgSearchEl) {
        msgSearchEl.value = "";
        msgSearchEl.focus();
      }
      activeMatchPos = -1;
      syncFilterUI();
      refreshFeed({ scrollMode: sortOrder === "asc" ? "end" : "start" });
    };
  }

  if (backToSearchBtn) {
    backToSearchBtn.onclick = function () {
      if (!lastSearchState) return;
      var st = lastSearchState;
      lastSearchState = null;
      activeChatId = st.chatId;
      searchQuery = st.query || "";
      if (msgSearchEl) msgSearchEl.value = searchQuery;
      activeKind = st.kind || "all";
      activeAuthorId = st.authorId || "";
      dateFrom = st.dateFrom || "";
      dateTo = st.dateTo || "";
      sortOrder = st.sortOrder || "asc";
      var idx = ensureChatIndex(activeChatId);
      populateAuthorFilter(idx);
      syncFilterUI();
      updateBackToSearchBtn();
      updateSidebarActiveClass();
      refreshFeed({ scrollMode: sortOrder === "asc" ? "end" : "start", resetMatch: true });
      drawerCacheKey = "";
      if (isDrawerOpen()) renderDrawer();
    };
  }

  if (filterToggleBtn) filterToggleBtn.onclick = toggleFilterBar;
  if (drawerToggleBtn) drawerToggleBtn.onclick = function () { toggleDrawer(); };
  if (drawerCloseBtn) drawerCloseBtn.onclick = function () { toggleDrawer(false); };

  var filterPills = document.querySelectorAll(".filter-pills .pill[data-kind]");
  for (var fpi = 0; fpi < filterPills.length; fpi++) {
    filterPills[fpi].onclick = function () {
      lastSearchState = null;
      activeKind = this.getAttribute("data-kind") || "all";
      syncFilterUI();
      updateBackToSearchBtn();
      refreshFeed({ scrollMode: sortOrder === "asc" ? "end" : "start" });
      if (chats.length === 1) renderSingleChatPanel();
    };
  }

  if (authorFilterEl) {
    authorFilterEl.onchange = function () {
      activeAuthorId = authorFilterEl.value || "";
      syncFilterUI();
      refreshFeed({ scrollMode: sortOrder === "asc" ? "end" : "start" });
      if (chats.length === 1) renderSingleChatPanel();
    };
  }
  if (dateFromEl) {
    dateFromEl.onchange = function () {
      dateFrom = dateFromEl.value || "";
      syncFilterUI();
      refreshFeed({ scrollMode: "start" });
    };
  }
  if (dateToEl) {
    dateToEl.onchange = function () {
      dateTo = dateToEl.value || "";
      syncFilterUI();
      refreshFeed({ scrollMode: "end" });
    };
  }
  if (sortOrderBtn) {
    sortOrderBtn.onclick = function () {
      sortOrder = sortOrder === "asc" ? "desc" : "asc";
      syncFilterUI();
      refreshFeed({ scrollMode: sortOrder === "asc" ? "end" : "start", resetMatch: true });
    };
  }
  if (resetFiltersBtn) resetFiltersBtn.onclick = resetAllFilters;

  if (feedEl) {
    feedEl.addEventListener("scroll", scheduleStickyUpdate, { passive: true });
  }
  if (jumpTopBtn) jumpTopBtn.onclick = function () { jumpToEdge("start"); };
  if (jumpBottomBtn) jumpBottomBtn.onclick = function () { jumpToEdge("end"); };
  if (jumpDateBtn && jumpDateInput) {
    jumpDateBtn.onclick = function () {
      if (typeof jumpDateInput.showPicker === "function") {
        try {
          jumpDateInput.showPicker();
          return;
        } catch (_err) {}
      }
      jumpDateInput.focus();
      jumpDateInput.click();
    };
    jumpDateInput.onchange = function () {
      if (jumpDateInput.value) {
        jumpToDate(jumpDateInput.value);
      }
    };
  }

  var drawerTabs = document.querySelectorAll(".drawer-tab[data-tab]");
  for (var dti = 0; dti < drawerTabs.length; dti++) {
    drawerTabs[dti].onclick = function () {
      var nextTab = this.getAttribute("data-tab") || "overview";
      if (nextTab === "files" && activeChatId) {
        var curIdx = ensureChatIndex(activeChatId);
        if (drawerFilesSub === "voice" && curIdx.voiceCount === 0) {
          drawerFilesSub = curIdx.audioCount > 0 ? "audio" : "file";
        }
      }
      drawerTab = nextTab;
      drawerCacheKey = "";
      renderDrawer();
    };
  }

  if (lbCloseBtn) lbCloseBtn.onclick = closeLightbox;
  if (lbPrevBtn) lbPrevBtn.onclick = function () { stepLightbox(-1); };
  if (lbNextBtn) lbNextBtn.onclick = function () { stepLightbox(1); };
  if (lbZoomBtn) {
    lbZoomBtn.onclick = function () {
      if (lightboxEl) lightboxEl.classList.toggle("zoomed");
    };
  }
  if (lbJumpBtn) {
    lbJumpBtn.onclick = function () {
      if (lbIndex >= 0 && lbIndex < lbItems.length) {
        var it = lbItems[lbIndex];
        closeLightbox();
        jumpToMessage(it.chatId, it.msgId, true);
      }
    };
  }
  if (lightboxEl) {
    lightboxEl.addEventListener("click", function (ev) {
      if (ev.target === lightboxEl || ev.target === lbContentEl) {
        closeLightbox();
      }
    });
  }

  if (quickModalEl) {
    quickModalEl.addEventListener("click", function (ev) {
      if (ev.target === quickModalEl) closeQuickModal();
    });
  }
  if (qsInputEl) {
    qsInputEl.oninput = function () {
      qsActiveIdx = 0;
      renderQuickSwitcher();
    };
    qsInputEl.onkeydown = function (ev) {
      if (ev.key === "ArrowDown") {
        ev.preventDefault();
        if (qsItems.length) {
          qsActiveIdx = (qsActiveIdx + 1) % qsItems.length;
          updateQsSelection();
        }
      } else if (ev.key === "ArrowUp") {
        ev.preventDefault();
        if (qsItems.length) {
          qsActiveIdx = (qsActiveIdx - 1 + qsItems.length) % qsItems.length;
          updateQsSelection();
        }
      } else if (ev.key === "Enter") {
        ev.preventDefault();
        if (qsItems[qsActiveIdx]) {
          var action = qsItems[qsActiveIdx].run;
          closeQuickModal();
          action();
        }
      } else if (ev.key === "Escape") {
        ev.preventDefault();
        closeQuickModal();
      }
    };
  }

  document.addEventListener("keydown", function (ev) {
    var key = ev.key;
    if ((ev.ctrlKey || ev.metaKey) && key.toLowerCase() === "k") {
      ev.preventDefault();
      if (quickModalEl && quickModalEl.classList.contains("open")) closeQuickModal();
      else openQuickModal();
      return;
    }

    if (key === "Escape") {
      if (lightboxEl && lightboxEl.classList.contains("open")) {
        closeLightbox();
      } else if (quickModalEl && quickModalEl.classList.contains("open")) {
        closeQuickModal();
      } else if (shortcutsModalEl && shortcutsModalEl.classList.contains("open")) {
        closeShortcutsModal();
      } else if (settingsPopoverEl && settingsPopoverEl.classList.contains("open")) {
        closeSettingsPopover();
      } else if (appEl && appEl.classList.contains("mobile-sidebar-open")) {
        closeMobileSidebar();
      }
      return;
    }

    if (lightboxEl && lightboxEl.classList.contains("open")) {
      if (key === "ArrowLeft") {
        ev.preventDefault();
        stepLightbox(-1);
      } else if (key === "ArrowRight") {
        ev.preventDefault();
        stepLightbox(1);
      } else if (key === "z" || key === "Z") {
        ev.preventDefault();
        lightboxEl.classList.toggle("zoomed");
      }
      return;
    }

    if (isEditableTarget(ev.target)) return;

    if (key === "/") {
      if (msgSearchEl) {
        ev.preventDefault();
        msgSearchEl.focus();
        msgSearchEl.select();
      }
    } else if (key === "?") {
      ev.preventDefault();
      openShortcutsModal();
    } else if (key === "b" || key === "B") {
      toggleSidebar();
    } else if (key === "t" || key === "T") {
      cycleTheme();
    } else if (key === "d" || key === "D") {
      toggleDrawer();
    } else if (key === "f" || key === "F") {
      toggleFilterBar();
    }
  });

  // Initial boot
  applyPrefs();
  updateBackToSearchBtn();
  renderSidebar(false);
  if (activeChatId) {
    var initIdx = ensureChatIndex(activeChatId);
    populateAuthorFilter(initIdx);
    syncFilterUI();
    refreshFeed({ scrollMode: "end" });
  } else {
    syncFilterUI();
    if (feedEl) feedEl.appendChild(el("div", "empty", "This archive contains no chats."));
  }
})();`;

export function buildViewerScript(): string {
    return VIEWER_SCRIPT.replace(/<\/script/gi, "<\\/script");
}
