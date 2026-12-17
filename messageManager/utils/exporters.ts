/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { strToU8, type Zippable, zipSync } from "fflate";

import type { ExportFormat, ExportMetadata, ExportOptions, ManagedMessage } from "../types";

export function escapeHtml(value: string): string {
    return value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function escapeCsvCell(value: unknown): string {
    const str = value == null ? "" : String(value);
    if (/[",\r\n]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
}

export function sanitizeFilename(name: string, fallback = "channel"): string {
    const cleaned = name
        .replace(/[<>:"/\\|?*\x00-\x1f]/g, "_")
        .replace(/\s+/g, "_")
        .replace(/_+/g, "_")
        .replace(/^_+|_+$/g, "")
        .slice(0, 64);
    return cleaned || fallback;
}

function safeHref(url?: string): string {
    if (!url) return "#";
    const trimmed = url.trim();
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    return "#";
}

function formatBytes(bytes: number): string {
    if (!bytes || bytes <= 0) return "0 B";
    const units = ["B", "KB", "MB", "GB"];
    let idx = 0;
    let val = bytes;
    while (val >= 1024 && idx < units.length - 1) {
        val /= 1024;
        idx++;
    }
    return `${val.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

function formatIsoDisplay(ts: string): string {
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return ts;
    return d.toISOString().replace("T", " ").replace(/\.\d{3}Z$/, " UTC");
}

function sortChronological(messages: ManagedMessage[]): ManagedMessage[] {
    return [...messages].sort((a, b) => {
        const ta = Date.parse(a.timestamp);
        const tb = Date.parse(b.timestamp);
        if (Number.isFinite(ta) && Number.isFinite(tb) && ta !== tb) return ta - tb;
        return a.id.localeCompare(b.id);
    });
}

export function exportToJson(messages: ManagedMessage[], meta: ExportMetadata): string {
    const sorted = sortChronological(messages);
    return JSON.stringify(
        {
            metadata: {
                ...meta,
                totalMessages: sorted.length,
            },
            messages: sorted,
        },
        null,
        2
    );
}

export function exportToCsv(messages: ManagedMessage[]): string {
    const sorted = sortChronological(messages);
    const header = [
        "Message ID",
        "Timestamp",
        "Edited Timestamp",
        "Channel ID",
        "Channel Name",
        "Guild ID",
        "Author ID",
        "Author Username",
        "Author Display Name",
        "Content",
        "Pinned",
        "Type",
        "Attachments",
        "Embeds Count",
        "Reactions",
        "Reply To Message ID",
    ];

    const lines = [header.map(escapeCsvCell).join(",")];
    for (const m of sorted) {
        const attachmentUrls = m.attachments.map(a => `${a.filename} (${a.url})`).join(" | ");
        const reactionsText = m.reactions.map(r => `${r.emojiName}:${r.count}`).join(" | ");
        const row = [
            m.id,
            m.timestamp,
            m.editedTimestamp ?? "",
            m.channelId,
            m.channelName ?? "",
            m.guildId ?? "",
            m.authorId,
            m.authorUsername,
            m.authorDisplayName ?? m.authorUsername,
            m.content,
            m.pinned ? "true" : "false",
            m.type,
            attachmentUrls,
            m.embeds.length,
            reactionsText,
            m.referencedMessage?.messageId ?? "",
        ];
        lines.push(row.map(escapeCsvCell).join(","));
    }

    // UTF-8 BOM for clean Excel opening
    return `\uFEFF${lines.join("\r\n")}`;
}

function formatTxtMessageLines(m: ManagedMessage): string[] {
    const out: string[] = [];
    const author = m.authorDisplayName
        ? `${m.authorDisplayName} (@${m.authorUsername})`
        : m.authorUsername;
    const channelTag = m.channelName ? `#${m.channelName}` : m.channelId;
    const edited = m.editedTimestamp ? " (edited)" : "";
    const pinned = m.pinned ? " [PINNED]" : "";
    out.push(`[${formatIsoDisplay(m.timestamp)}] [${channelTag}] ${author}${edited}${pinned} (ID: ${m.id})`);
    if (m.referencedMessage?.messageId) {
        out.push(`  ↳ Replying to message ${m.referencedMessage.messageId}`);
    }
    if (m.content) {
        out.push(`  ${m.content}`);
    }
    for (const a of m.attachments) {
        out.push(`  [Attachment: ${a.filename} (${formatBytes(a.size)})] ${a.url}`);
    }
    for (const e of m.embeds) {
        const parts = [e.title, e.description, e.url].filter(Boolean).join(" — ");
        if (parts) out.push(`  [Embed] ${parts}`);
    }
    if (m.reactions.length > 0) {
        out.push(`  [Reactions] ${m.reactions.map(r => `${r.emojiName} x${r.count}`).join(", ")}`);
    }
    out.push("");
    return out;
}

export function exportToTxt(messages: ManagedMessage[], meta: ExportMetadata): string {
    const sorted = sortChronological(messages);
    const out: string[] = [
        "====================================================================",
        `Title:    ${meta.title}`,
        `Scope:    ${meta.scopeLabel}`,
        `Exported: ${meta.exportedAt}`,
        `Messages: ${sorted.length}`,
        meta.exportedBy ? `User:     ${meta.exportedBy}` : "",
        "====================================================================",
        "",
    ].filter(Boolean);

    for (const m of sorted) {
        out.push(...formatTxtMessageLines(m));
    }

    return out.join("\n");
}

export function exportMultiChatToTxt(
    messages: ManagedMessage[],
    summaries: ZipChannelSummary[],
    meta: ExportMetadata
): string {
    const sorted = sortChronological(messages);
    const byChannel = new Map<string, ManagedMessage[]>();
    for (const m of sorted) {
        const list = byChannel.get(m.channelId) ?? [];
        list.push(m);
        byChannel.set(m.channelId, list);
    }

    const out: string[] = [
        "====================================================================",
        `Title:    ${meta.title}`,
        `Scope:    ${meta.scopeLabel}`,
        `Exported: ${meta.exportedAt}`,
        `Chats:    ${summaries.length || byChannel.size}`,
        `Messages: ${sorted.length}`,
        meta.exportedBy ? `User:     ${meta.exportedBy}` : "",
        "====================================================================",
        "",
    ].filter(Boolean);

    const emitted = new Set<string>();
    const appendSection = (channelId: string, label: string, skippedReason?: string) => {
        if (emitted.has(channelId)) return;
        emitted.add(channelId);
        const list = byChannel.get(channelId) ?? [];
        out.push(`======== ${label} (${list.length} messages) ========`);
        if (skippedReason) {
            out.push(`[Note: ${skippedReason}]`);
        }
        out.push("");
        for (const m of list) {
            out.push(...formatTxtMessageLines(m));
        }
    };

    for (const s of summaries) {
        appendSection(s.channelId, s.channelName || s.channelId, s.skippedReason);
    }
    for (const [cid, list] of byChannel.entries()) {
        appendSection(cid, list[0]?.channelName || cid);
    }

    return out.join("\n");
}

function isImageAttachment(a: ManagedMessage["attachments"][number]): boolean {
    return Boolean(
        a.contentType?.startsWith("image/")
        || /\.(png|jpe?g|gif|webp|avif)$/i.test(a.filename)
    );
}

function isVideoAttachment(a: ManagedMessage["attachments"][number]): boolean {
    return Boolean(
        a.contentType?.startsWith("video/")
        || /\.(mp4|webm|mov|mkv|m4v)$/i.test(a.filename)
    );
}

function isAudioAttachment(a: ManagedMessage["attachments"][number], msgFlags?: number): boolean {
    return Boolean(
        a.contentType?.startsWith("audio/")
        || /\.(ogg|opus|mp3|wav|m4a|flac|aac)$/i.test(a.filename)
        || typeof a.durationSecs === "number"
        || Boolean(msgFlags && (msgFlags & 8192))
    );
}

function formatDurationSecs(secs?: number): string {
    if (typeof secs !== "number" || !Number.isFinite(secs) || secs < 0) return "";
    const total = Math.round(secs);
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${m}:${String(s).padStart(2, "0")}`;
}

export function getMediaAttachmentKey(messageId: string, attachmentId: string): string {
    return `${messageId}_${attachmentId}`;
}

function resolveAttachmentSrc(
    messageId: string,
    att: ManagedMessage["attachments"][number],
    localMediaMap?: Map<string, string>
): string {
    const localPath = localMediaMap?.get(getMediaAttachmentKey(messageId, att.id));
    if (localPath) return localPath;
    return safeHref(att.url || att.proxyUrl);
}

export function exportToHtml(
    messages: ManagedMessage[],
    options: Pick<ExportOptions, "htmlTheme" | "includeEmbeds" | "includeReactions" | "includeAttachmentsMetadata">,
    meta: ExportMetadata,
    localMediaMap?: Map<string, string>
): string {
    const sorted = sortChronological(messages);
    const uniqueAuthors = new Map<string, string>();
    const uniqueChannels = new Map<string, string>();

    for (const m of sorted) {
        if (!uniqueAuthors.has(m.authorId)) {
            uniqueAuthors.set(m.authorId, m.authorDisplayName || m.authorUsername);
        }
        if (!uniqueChannels.has(m.channelId)) {
            uniqueChannels.set(m.channelId, m.channelName || m.channelId);
        }
    }

    const authorOptionsHtml = Array.from(uniqueAuthors.entries())
        .map(([id, label]) => `<option value="${escapeHtml(id)}">${escapeHtml(label)}</option>`)
        .join("");

    const channelOptionsHtml = Array.from(uniqueChannels.entries())
        .map(([id, label]) => `<option value="${escapeHtml(id)}">${escapeHtml(label)}</option>`)
        .join("");

    const messagesHtml = sorted
        .map(m => {
            const authorLabel = m.authorDisplayName || m.authorUsername;
            const initials = escapeHtml((authorLabel || "?").slice(0, 2).toUpperCase());
            const avatarUrl = m.authorAvatar
                ? `https://cdn.discordapp.com/avatars/${encodeURIComponent(m.authorId)}/${encodeURIComponent(m.authorAvatar)}.png?size=80`
                : null;
            const avatarHtml = avatarUrl
                ? `<img class="avatar" src="${escapeHtml(avatarUrl)}" alt="${escapeHtml(authorLabel)}" loading="lazy" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'" /><div class="avatar-fallback" style="display:none">${initials}</div>`
                : `<div class="avatar-fallback">${initials}</div>`;

            const channelLabel = m.channelName ? `#${m.channelName}` : `#${m.channelId}`;
            const attachmentsHtml = options.includeAttachmentsMetadata && m.attachments.length > 0
                ? `<div class="attachments">${m.attachments.map(a => {
                    const rawSrc = resolveAttachmentSrc(m.id, a, localMediaMap);
                    const href = escapeHtml(rawSrc);
                    const fname = escapeHtml(a.filename);
                    const sizeLabel = escapeHtml(formatBytes(a.size));
                    if (isImageAttachment(a) && rawSrc !== "#") {
                        return `<div class="att-image-wrap"><img class="att-image" src="${href}" alt="${fname}" loading="lazy" onclick="openLightbox(this.src, '${fname}')" /><div class="att-caption"><a href="${href}" target="_blank" rel="noopener noreferrer">${fname}</a> (${sizeLabel})</div></div>`;
                    }
                    if (isVideoAttachment(a) && rawSrc !== "#") {
                        return `<div class="att-video-wrap"><video class="att-video" controls preload="metadata" src="${href}"></video><div class="att-caption"><a href="${href}" target="_blank" rel="noopener noreferrer">${fname}</a> (${sizeLabel})</div></div>`;
                    }
                    if (isAudioAttachment(a, m.flags) && rawSrc !== "#") {
                        const isVoice = typeof a.durationSecs === "number" || Boolean(m.flags && (m.flags & 8192));
                        const dur = formatDurationSecs(a.durationSecs);
                        const badgeText = isVoice ? "🎤 Voice Message" : "🎵 Audio";
                        return `<div class="att-voice"><div class="att-voice-head"><span class="voice-badge">${badgeText}</span>${dur ? `<span class="voice-dur">${escapeHtml(dur)}</span>` : ""}<a href="${href}" target="_blank" rel="noopener noreferrer">${fname}</a> <span>(${sizeLabel})</span></div><audio class="att-audio" controls preload="metadata" src="${href}"></audio></div>`;
                    }
                    return `<div class="att-file"><a href="${href}" target="_blank" rel="noopener noreferrer">${fname}</a> <span>(${sizeLabel})</span></div>`;
                }).join("")}</div>`
                : "";

            const embedsHtml = options.includeEmbeds && m.embeds.length > 0
                ? `<div class="embeds">${m.embeds.map(e => {
                    const borderColor = typeof e.color === "number"
                        ? `#${e.color.toString(16).padStart(6, "0")}`
                        : "#5865f2";
                    return `<div class="embed" style="border-left-color:${borderColor}">`
                        + (e.authorName ? `<div class="embed-author">${escapeHtml(e.authorName)}</div>` : "")
                        + (e.title ? `<div class="embed-title">${e.url ? `<a href="${escapeHtml(safeHref(e.url))}" target="_blank" rel="noopener noreferrer">${escapeHtml(e.title)}</a>` : escapeHtml(e.title)}</div>` : "")
                        + (e.description ? `<div class="embed-desc">${escapeHtml(e.description)}</div>` : "")
                        + (e.footerText ? `<div class="embed-footer">${escapeHtml(e.footerText)}</div>` : "")
                        + "</div>";
                }).join("")}</div>`
                : "";

            const reactionsHtml = options.includeReactions && m.reactions.length > 0
                ? `<div class="reactions">${m.reactions.map(r =>
                    `<span class="reaction">${escapeHtml(r.emojiName)} <strong>${r.count}</strong></span>`
                ).join("")}</div>`
                : "";

            const searchData = escapeHtml(`${authorLabel} ${m.authorUsername} ${m.content} ${m.attachments.map(a => a.filename).join(" ")}`.toLowerCase());

            const replyHtml = m.referencedMessage?.messageId
                ? `<div class="reply-ref reply-jump" onclick="jumpToMessage('${escapeHtml(m.referencedMessage.messageId)}', false)">↳ Replying to ${escapeHtml(m.referencedMessage.messageId)}</div>`
                : "";

            return `<article id="msg-${escapeHtml(m.id)}" class="msg" data-msg-id="${escapeHtml(m.id)}" data-author="${escapeHtml(m.authorId)}" data-channel="${escapeHtml(m.channelId)}" data-search="${searchData}">
  <div class="msg-left">${avatarHtml}</div>
  <div class="msg-body">
    <div class="msg-meta">
      <span class="author">${escapeHtml(authorLabel)}</span>
      <span class="handle">@${escapeHtml(m.authorUsername)}</span>
      <span class="channel-badge">${escapeHtml(channelLabel)}</span>
      <time class="ts" datetime="${escapeHtml(m.timestamp)}">${escapeHtml(formatIsoDisplay(m.timestamp))}</time>
      ${m.editedTimestamp ? '<span class="edited">(edited)</span>' : ""}
      ${m.pinned ? '<span class="pin-badge">Pinned</span>' : ""}
      <button type="button" class="jump-btn" onclick="jumpToMessage('${escapeHtml(m.id)}', true)">Jump</button>
    </div>
    ${replyHtml}
    ${m.content ? `<div class="content">${escapeHtml(m.content).replace(/\n/g, "<br/>")}</div>` : '<div class="content muted-empty"><em>[No text content]</em></div>'}
    ${attachmentsHtml}
    ${embedsHtml}
    ${reactionsHtml}
  </div>
</article>`;
        })
        .join("\n");

    const themeAttr = options.htmlTheme === "light" ? "light" : "dark";

    return `<!DOCTYPE html>
<html lang="en" data-theme="${themeAttr}">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtml(meta.title)} — MessageManager Archive</title>
<style>
  :root {
    --bg: #313338;
    --bg-alt: #2b2d31;
    --bg-hover: #2e3035;
    --text: #dbdee1;
    --text-strong: #f2f3f5;
    --muted: #949ba4;
    --border: #3f4147;
    --accent: #5865f2;
    --chip: #232428;
  }
  html[data-theme="light"] {
    --bg: #ffffff;
    --bg-alt: #f2f3f5;
    --bg-hover: #f7f8fa;
    --text: #313338;
    --text-strong: #060607;
    --muted: #5c5e66;
    --border: #e3e5e8;
    --accent: #5865f2;
    --chip: #ebedef;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: "gg sans", "Noto Sans", system-ui, -apple-system, sans-serif;
    background: var(--bg);
    color: var(--text);
    line-height: 1.45;
  }
  header {
    position: sticky;
    top: 0;
    z-index: 20;
    background: var(--bg-alt);
    border-bottom: 1px solid var(--border);
    padding: 14px 20px;
  }
  .header-top {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    margin-bottom: 10px;
  }
  h1 { margin: 0; font-size: 18px; color: var(--text-strong); }
  .meta-line { font-size: 12px; color: var(--muted); }
  .controls {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
  }
  input, select, button {
    background: var(--bg);
    color: var(--text-strong);
    border: 1px solid var(--border);
    border-radius: 6px;
    padding: 7px 10px;
    font-size: 13px;
  }
  input { flex: 1; min-width: 200px; }
  button { cursor: pointer; background: var(--accent); color: #fff; border-color: transparent; font-weight: 600; }
  button.secondary { background: var(--chip); color: var(--text-strong); border-color: var(--border); }
  main { max-width: 1060px; margin: 0 auto; padding: 12px 16px 48px; }
  .count-banner { font-size: 12px; color: var(--muted); margin-bottom: 10px; }
  .msg {
    display: flex;
    gap: 14px;
    padding: 10px 12px;
    border-radius: 8px;
    border-bottom: 1px solid transparent;
  }
  .msg:hover { background: var(--bg-hover); }
  .msg-left { flex-shrink: 0; }
  .avatar, .avatar-fallback {
    width: 40px;
    height: 40px;
    border-radius: 50%;
    object-fit: cover;
  }
  .avatar-fallback {
    background: var(--accent);
    color: #fff;
    font-weight: 700;
    font-size: 14px;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .msg-body { flex: 1; min-width: 0; }
  .msg-meta { display: flex; flex-wrap: wrap; align-items: baseline; gap: 6px; margin-bottom: 4px; }
  .author { font-weight: 600; color: var(--text-strong); }
  .handle, .ts, .edited { font-size: 12px; color: var(--muted); }
  .channel-badge, .pin-badge {
    font-size: 11px;
    padding: 1px 6px;
    border-radius: 4px;
    background: var(--chip);
    color: var(--muted);
  }
  .pin-badge { color: #f0b232; }
  .jump-btn {
    display: none;
    align-items: center;
    margin-left: auto;
    padding: 2px 8px;
    font-size: 11px;
    border-radius: 4px;
    background: var(--chip);
    color: var(--text-strong);
    border: 1px solid var(--border);
  }
  .jump-btn:hover { background: var(--accent); color: #fff; border-color: var(--accent); }
  body.is-filtering .jump-btn { display: inline-flex; }
  .reply-ref { font-size: 12px; color: var(--muted); margin-bottom: 3px; }
  .reply-jump { cursor: pointer; }
  .reply-jump:hover { color: var(--text-strong); text-decoration: underline; }
  @keyframes msgJumpFlash {
    0% { background: rgba(88, 101, 242, 0.34); }
    100% { background: transparent; }
  }
  .msg-jump-highlight { animation: msgJumpFlash 2.4s ease-out; }
  .content { white-space: pre-wrap; word-break: break-word; }
  .muted-empty { color: var(--muted); }
  .attachments, .embeds, .reactions { margin-top: 6px; display: flex; flex-wrap: wrap; gap: 8px; }
  .att-image-wrap, .att-video-wrap { display: flex; flex-direction: column; gap: 4px; max-width: 420px; }
  .att-image { max-width: 380px; max-height: 280px; border-radius: 6px; cursor: zoom-in; object-fit: contain; background: var(--chip); }
  .att-video { max-width: 420px; max-height: 300px; border-radius: 6px; background: #000; }
  .att-voice {
    display: flex;
    flex-direction: column;
    gap: 6px;
    background: var(--bg-alt);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 8px 12px;
    max-width: 360px;
    width: 100%;
  }
  .att-voice-head { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; font-size: 12px; color: var(--muted); }
  .voice-badge { font-weight: 700; color: var(--text-strong); }
  .voice-dur { font-family: monospace; font-size: 12px; color: var(--text-strong); background: var(--chip); padding: 1px 6px; border-radius: 4px; }
  .att-audio { width: 100%; height: 34px; }
  .att-caption, .att-file { font-size: 12px; color: var(--muted); background: var(--chip); padding: 6px 8px; border-radius: 6px; }
  .att-caption a, .att-file a, .att-voice-head a, .embed-title a { color: #00a8fc; text-decoration: none; }
  .embed {
    background: var(--bg-alt);
    border-left: 4px solid var(--accent);
    border-radius: 4px;
    padding: 8px 12px;
    max-width: 520px;
    width: 100%;
  }
  .embed-author, .embed-footer { font-size: 11px; color: var(--muted); }
  .embed-title { font-weight: 600; color: var(--text-strong); margin: 2px 0; }
  .embed-desc { font-size: 13px; white-space: pre-wrap; }
  .reaction {
    font-size: 12px;
    padding: 2px 8px;
    border-radius: 12px;
    background: var(--chip);
    border: 1px solid var(--border);
  }
  #lightbox {
    display: none;
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.85);
    z-index: 100;
    align-items: center;
    justify-content: center;
    flex-direction: column;
    gap: 10px;
    padding: 24px;
  }
  #lightbox.open { display: flex; }
  #lightbox img { max-width: 92vw; max-height: 82vh; border-radius: 8px; }
  #lightbox-caption { color: #fff; font-size: 13px; }
</style>
</head>
<body>
<header>
  <div class="header-top">
    <div>
      <h1>${escapeHtml(meta.title)}</h1>
      <div class="meta-line">${escapeHtml(meta.scopeLabel)} • Exported ${escapeHtml(formatIsoDisplay(meta.exportedAt))} • ${sorted.length} messages</div>
    </div>
    <button class="secondary" type="button" onclick="toggleTheme()">Toggle Dark / Light</button>
  </div>
  <div class="controls">
    <input id="q" type="search" placeholder="Search messages, authors, or filenames..." oninput="applyFilters()" />
    <select id="authorFilter" onchange="applyFilters()">
      <option value="">All Authors</option>
      ${authorOptionsHtml}
    </select>
    <select id="channelFilter" onchange="applyFilters()">
      <option value="">All Channels</option>
      ${channelOptionsHtml}
    </select>
    <button id="backToSearchBtn" class="secondary" type="button" style="display:none" onclick="restoreSearch()">← Back to Search</button>
  </div>
</header>
<main>
  <div class="count-banner" id="countBanner">Showing ${sorted.length} of ${sorted.length} messages</div>
  <div id="list">
    ${messagesHtml}
  </div>
</main>
<div id="lightbox" onclick="closeLightbox()">
  <img id="lightbox-img" src="" alt="" />
  <div id="lightbox-caption"></div>
</div>
<script>
  function toggleTheme() {
    var root = document.documentElement;
    root.setAttribute("data-theme", root.getAttribute("data-theme") === "dark" ? "light" : "dark");
  }
  function openLightbox(src, caption) {
    document.getElementById("lightbox-img").src = src;
    document.getElementById("lightbox-caption").textContent = caption || "";
    document.getElementById("lightbox").classList.add("open");
  }
  function closeLightbox() {
    document.getElementById("lightbox").classList.remove("open");
  }
  var savedFilterState = null;
  var highlightTimer = null;
  function applyFilters(keepSaved) {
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
    document.getElementById("countBanner").textContent = "Showing " + shown + " of " + nodes.length + " messages";
  }
  function jumpToMessage(msgId, saveSearch) {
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
    applyFilters(true);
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
    }, 2500);
  }
  function restoreSearch() {
    if (!savedFilterState) return;
    document.getElementById("q").value = savedFilterState.q;
    document.getElementById("authorFilter").value = savedFilterState.author;
    document.getElementById("channelFilter").value = savedFilterState.channel;
    applyFilters(false);
    document.getElementById("backToSearchBtn").style.display = "none";
  }
</script>
</body>
</html>`;
}

function serializeByFormat(
    format: Exclude<ExportFormat, "zip">,
    messages: ManagedMessage[],
    options: ExportOptions,
    meta: ExportMetadata,
    localMediaMap?: Map<string, string>
): string {
    switch (format) {
        case "json":
            return exportToJson(messages, meta);
        case "csv":
            return exportToCsv(messages);
        case "txt":
            return exportToTxt(messages, meta);
        case "html":
            return exportToHtml(messages, options, meta, localMediaMap);
    }
}

export type MediaDownloader = (url: string) => Promise<Uint8Array | null>;

const MEDIA_FETCH_TIMEOUT_MS = 25_000;
const MEDIA_DOWNLOAD_CONCURRENCY = 8;

async function defaultMediaDownloader(url: string): Promise<Uint8Array | null> {
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = controller
        ? setTimeout(() => controller.abort(), MEDIA_FETCH_TIMEOUT_MS)
        : undefined;
    try {
        const res = await fetch(url, controller ? { signal: controller.signal } : undefined);
        if (!res.ok) return null;
        const buf = await res.arrayBuffer();
        return new Uint8Array(buf);
    } catch {
        return null;
    } finally {
        if (timer !== undefined) clearTimeout(timer);
    }
}

const BASE64_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

const EXT_MIME_MAP: Record<string, string> = {
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    gif: "image/gif",
    webp: "image/webp",
    avif: "image/avif",
    mp4: "video/mp4",
    m4v: "video/mp4",
    webm: "video/webm",
    mov: "video/quicktime",
    ogg: "audio/ogg",
    opus: "audio/ogg",
    mp3: "audio/mpeg",
    wav: "audio/wav",
    m4a: "audio/mp4",
    flac: "audio/flac",
    aac: "audio/aac",
};

const MAX_TOTAL_INLINE_MEDIA_BYTES = 250 * 1024 * 1024;
// 16383 = 3 * 5461: exact multiple of 3 bytes so each chunk encodes cleanly via btoa without mid-stream '=' padding.
const BASE64_CHUNK_BYTES = 16383;

export function bytesToBase64(bytes: Uint8Array): string {
    if (bytes.length === 0) return "";
    if (typeof btoa === "function") {
        const parts: string[] = [];
        for (let i = 0; i < bytes.length; i += BASE64_CHUNK_BYTES) {
            const slice = bytes.subarray(i, Math.min(i + BASE64_CHUNK_BYTES, bytes.length));
            parts.push(btoa(String.fromCharCode.apply(null, slice as unknown as number[])));
        }
        return parts.join("");
    }

    const chunks: string[] = [];
    let buf = "";
    for (let i = 0; i < bytes.length; i += 3) {
        const b0 = bytes[i];
        const has1 = i + 1 < bytes.length;
        const has2 = i + 2 < bytes.length;
        const b1 = has1 ? bytes[i + 1] : 0;
        const b2 = has2 ? bytes[i + 2] : 0;
        const triplet = (b0 << 16) | (b1 << 8) | b2;
        buf +=
            BASE64_ALPHABET[(triplet >> 18) & 63]
            + BASE64_ALPHABET[(triplet >> 12) & 63]
            + (has1 ? BASE64_ALPHABET[(triplet >> 6) & 63] : "=")
            + (has2 ? BASE64_ALPHABET[triplet & 63] : "=");
        if (buf.length >= 16384) {
            chunks.push(buf);
            buf = "";
        }
    }
    if (buf) chunks.push(buf);
    return chunks.join("");
}

function inferAttachmentMime(att: ManagedMessage["attachments"][number], msgFlags?: number): string {
    const explicit = att.contentType?.split(";")[0]?.trim();
    if (explicit) return explicit;
    const ext = att.filename.split(".").pop()?.toLowerCase() ?? "";
    if (ext && EXT_MIME_MAP[ext]) return EXT_MIME_MAP[ext];
    if (typeof att.durationSecs === "number" || Boolean(msgFlags && (msgFlags & 8192))) {
        return "audio/ogg";
    }
    return "application/octet-stream";
}

export interface ZipChannelSummary {
    channelId: string;
    channelName: string;
    messageCount: number;
    skippedReason?: string;
    filename?: string;
}

export interface SingleFileExportResult {
    content: string;
    mimeType: string;
    extension: Exclude<ExportFormat, "zip">;
    mediaEmbeddedCount: number;
    mediaSkippedCount: number;
}

function escapeEmbeddedJson(value: unknown): string {
    return JSON.stringify(value)
        .replace(/</g, "\\u003c")
        .replace(/\u2028/g, "\\u2028")
        .replace(/\u2029/g, "\\u2029");
}

/**
 * Generates a Discord-like 2-pane scrollable web viewer (`index.html`) for multi-chat
 * ZIP exports, supporting left-sidebar chat switching, search, media filters (images,
 * videos, voice messages, files), image lightbox, and Dark/Light theming.
 */
function buildDiscordMultiChatHtml(
    sortedMessages: ManagedMessage[],
    summaries: ZipChannelSummary[],
    options: Pick<ExportOptions, "htmlTheme" | "includeEmbeds" | "includeReactions" | "includeAttachmentsMetadata">,
    meta: ExportMetadata,
    rootMediaMap: Map<string, string>
): string {
    const themeAttr = options.htmlTheme === "light" ? "light" : "dark";
    const grouped = new Map<string, ManagedMessage[]>();
    for (const msg of sortedMessages) {
        const list = grouped.get(msg.channelId) ?? [];
        list.push(msg);
        grouped.set(msg.channelId, list);
    }

    const chatsPayload = summaries.map(summary => {
        const chMsgs = grouped.get(summary.channelId) ?? [];
        const lastMsg = chMsgs[chMsgs.length - 1];
        const previewText = lastMsg
            ? (lastMsg.content || (lastMsg.attachments.length ? `[${lastMsg.attachments.length} attachment(s)]` : ""))
            : (summary.skippedReason || "No messages");

        return {
            id: summary.channelId,
            name: summary.channelName || summary.channelId,
            messageCount: summary.messageCount,
            skippedReason: summary.skippedReason || "",
            filename: summary.filename || "",
            preview: previewText.slice(0, 70),
            messages: chMsgs.map(m => ({
                id: m.id,
                channelId: summary.channelId,
                channelName: m.channelName || summary.channelName || summary.channelId,
                authorId: m.authorId,
                authorName: m.authorDisplayName || m.authorUsername,
                authorHandle: m.authorUsername,
                authorAvatar: m.authorAvatar
                    ? `https://cdn.discordapp.com/avatars/${encodeURIComponent(m.authorId)}/${encodeURIComponent(m.authorAvatar)}.png?size=80`
                    : "",
                content: m.content,
                timestamp: m.timestamp,
                edited: Boolean(m.editedTimestamp),
                pinned: m.pinned,
                replyId: m.referencedMessage?.messageId || "",
                attachments: options.includeAttachmentsMetadata
                    ? m.attachments.map(a => {
                        const kind = isImageAttachment(a)
                            ? "image"
                            : isVideoAttachment(a)
                                ? "video"
                                : isAudioAttachment(a, m.flags)
                                    ? "audio"
                                    : "file";
                        const isVoice = kind === "audio" && (typeof a.durationSecs === "number" || Boolean(m.flags && (m.flags & 8192)));
                        return {
                            filename: a.filename,
                            sizeLabel: formatBytes(a.size),
                            src: resolveAttachmentSrc(m.id, a, rootMediaMap),
                            kind,
                            isVoice,
                            duration: formatDurationSecs(a.durationSecs),
                        };
                    })
                    : [],
                embeds: options.includeEmbeds
                    ? m.embeds.map(e => ({
                        title: e.title || "",
                        description: e.description || "",
                        url: e.url ? safeHref(e.url) : "",
                        authorName: e.authorName || "",
                        footerText: e.footerText || "",
                        color: typeof e.color === "number" ? `#${e.color.toString(16).padStart(6, "0")}` : "#5865f2",
                    }))
                    : [],
                reactions: options.includeReactions
                    ? m.reactions.map(r => ({ name: r.emojiName, count: r.count }))
                    : [],
            })),
        };
    });

    const embeddedJson = escapeEmbeddedJson({
        title: meta.title,
        scopeLabel: meta.scopeLabel,
        exportedAt: formatIsoDisplay(meta.exportedAt),
        totalMessages: sortedMessages.length,
        chats: chatsPayload,
    });

    return `<!DOCTYPE html>
<html lang="en" data-theme="${themeAttr}">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtml(meta.title)} — Discord Chat Archive</title>
<style>
  :root {
    --sidebar: #2b2d31;
    --sidebar-hover: #35373c;
    --sidebar-active: #404249;
    --bg: #313338;
    --bg-hover: #2e3035;
    --bg-card: #2b2d31;
    --input: #1e1f22;
    --text: #dbdee1;
    --strong: #f2f3f5;
    --muted: #949ba4;
    --border: #3f4147;
    --accent: #5865f2;
    --link: #00a8fc;
  }
  html[data-theme="light"] {
    --sidebar: #f2f3f5;
    --sidebar-hover: #e6e8eb;
    --sidebar-active: #d9dce0;
    --bg: #ffffff;
    --bg-hover: #f7f8fa;
    --bg-card: #f2f3f5;
    --input: #ebedef;
    --text: #313338;
    --strong: #060607;
    --muted: #5c5e66;
    --border: #e3e5e8;
    --accent: #5865f2;
    --link: #006ce7;
  }
  * { box-sizing: border-box; }
  html, body { height: 100%; margin: 0; font-family: "gg sans", "Noto Sans", system-ui, -apple-system, sans-serif; background: var(--bg); color: var(--text); }
  .app { display: flex; height: 100vh; width: 100vw; overflow: hidden; }
  .sidebar { width: 290px; flex-shrink: 0; background: var(--sidebar); border-right: 1px solid var(--border); display: flex; flex-direction: column; min-height: 0; }
  .sb-top { padding: 14px 12px 10px; border-bottom: 1px solid var(--border); display: flex; flex-direction: column; gap: 8px; }
  .sb-title-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .sb-title { font-size: 14px; font-weight: 700; color: var(--strong); }
  .sb-meta { font-size: 11px; color: var(--muted); }
  .sb-list { flex: 1; overflow-y: auto; padding: 8px; display: flex; flex-direction: column; gap: 3px; }
  .chat-item { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: 6px; cursor: pointer; border: none; background: transparent; color: inherit; width: 100%; text-align: left; }
  .chat-item:hover { background: var(--sidebar-hover); }
  .chat-item.active { background: var(--sidebar-active); }
  .chat-av { width: 34px; height: 34px; border-radius: 50%; background: var(--accent); color: #fff; font-weight: 700; font-size: 12px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
  .chat-info { flex: 1; min-width: 0; }
  .chat-name-row { display: flex; justify-content: space-between; align-items: center; gap: 6px; }
  .chat-name { font-size: 13px; font-weight: 600; color: var(--strong); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .chat-count { font-size: 11px; color: var(--muted); flex-shrink: 0; }
  .chat-prev { font-size: 11px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; margin-top: 1px; }
  .main { flex: 1; min-width: 0; display: flex; flex-direction: column; min-height: 0; }
  .topbar { padding: 10px 16px; border-bottom: 1px solid var(--border); background: var(--bg); display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
  .tb-left { display: flex; align-items: center; gap: 10px; min-width: 0; }
  .tb-title { font-size: 16px; font-weight: 700; color: var(--strong); }
  .tb-sub { font-size: 12px; color: var(--muted); }
  .tb-controls { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
  input[type="search"] { background: var(--input); color: var(--strong); border: 1px solid var(--border); border-radius: 6px; padding: 6px 10px; font-size: 13px; outline: none; }
  .pill { border: 1px solid var(--border); background: var(--bg-card); color: var(--text); border-radius: 999px; padding: 4px 10px; font-size: 12px; font-weight: 600; cursor: pointer; }
  .pill.active { background: var(--accent); border-color: var(--accent); color: #fff; }
  .feed { flex: 1; overflow-y: auto; padding: 12px 16px 32px; }
  .date-sep { display: flex; align-items: center; gap: 10px; margin: 14px 0 8px; color: var(--muted); font-size: 11px; font-weight: 700; }
  .date-sep::before, .date-sep::after { content: ""; flex: 1; height: 1px; background: var(--border); }
  .msg { display: flex; gap: 14px; padding: 4px 10px; border-radius: 6px; position: relative; }
  .msg.group-start { margin-top: 10px; padding-top: 6px; }
  .msg:hover { background: var(--bg-hover); }
  .msg-jump-btn {
    margin-left: auto;
    align-self: flex-start;
    border: 1px solid var(--border);
    background: var(--bg-card);
    color: var(--strong);
    border-radius: 5px;
    padding: 3px 9px;
    font-size: 11px;
    font-weight: 600;
    cursor: pointer;
    flex-shrink: 0;
  }
  .msg-jump-btn:hover { background: var(--accent); border-color: var(--accent); color: #fff; }
  .msg-reply-btn {
    appearance: none;
    border: none;
    background: transparent;
    padding: 0;
    font: inherit;
    color: var(--muted);
    cursor: pointer;
    text-align: left;
  }
  .msg-reply-btn:hover { color: var(--strong); text-decoration: underline; }
  mark.search-hit { background: rgba(250, 166, 26, 0.35); color: var(--strong); border-radius: 3px; padding: 0 2px; }
  @keyframes msgJumpFlash {
    0% { background: rgba(88, 101, 242, 0.34); }
    100% { background: transparent; }
  }
  .msg-jump-highlight { animation: msgJumpFlash 2.4s ease-out; }
  .msg-gutter { width: 40px; flex-shrink: 0; display: flex; justify-content: center; }
  .msg-av { width: 40px; height: 40px; border-radius: 50%; object-fit: cover; }
  .msg-av-fb { width: 40px; height: 40px; border-radius: 50%; background: var(--accent); color: #fff; font-weight: 700; font-size: 14px; display: flex; align-items: center; justify-content: center; }
  .msg-mini-ts { font-size: 10px; color: var(--muted); opacity: 0; padding-top: 4px; }
  .msg:hover .msg-mini-ts { opacity: 1; }
  .msg-body { flex: 1; min-width: 0; }
  .msg-head { display: flex; flex-wrap: wrap; align-items: baseline; gap: 7px; margin-bottom: 2px; }
  .msg-author { font-weight: 600; color: var(--strong); font-size: 14px; }
  .msg-ts, .msg-edited { font-size: 11px; color: var(--muted); }
  .msg-pin { font-size: 10px; padding: 1px 5px; border-radius: 4px; background: var(--bg-card); color: #f0b232; }
  .msg-chat-badge { font-size: 10.5px; padding: 1px 6px; border-radius: 4px; background: var(--bg-card); color: var(--muted); }
  .load-more-bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 12px; margin-bottom: 10px; border-radius: 8px; background: var(--bg-card); border: 1px solid var(--border); font-size: 12px; color: var(--muted); }
  .load-more-btns { display: flex; gap: 6px; }
  .msg-reply { font-size: 12px; color: var(--muted); margin-bottom: 2px; }
  .msg-text { font-size: 14px; line-height: 1.42; white-space: pre-wrap; word-break: break-word; }
  .msg-text a { color: var(--link); text-decoration: none; }
  .msg-text a:hover { text-decoration: underline; }
  .atts, .embeds, .reacts { margin-top: 6px; display: flex; flex-wrap: wrap; gap: 8px; }
  .att-card { display: flex; flex-direction: column; gap: 4px; max-width: 420px; }
  .att-img { max-width: 360px; max-height: 260px; border-radius: 6px; cursor: zoom-in; object-fit: contain; background: var(--bg-card); }
  .att-vid { max-width: 420px; max-height: 280px; border-radius: 6px; background: #000; }
  .att-voice { background: var(--bg-card); border: 1px solid var(--border); border-radius: 8px; padding: 8px 12px; width: min(360px, 100%); display: flex; flex-direction: column; gap: 6px; }
  .att-voice-top { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; font-size: 12px; color: var(--muted); }
  .att-voice-top strong { color: var(--strong); }
  .att-voice audio { width: 100%; height: 34px; }
  .att-link { font-size: 12px; color: var(--muted); background: var(--bg-card); padding: 5px 8px; border-radius: 6px; }
  .att-link a, .att-voice-top a, .embed-title a, .open-standalone { color: var(--link); text-decoration: none; font-size: 12px; }
  .embed { background: var(--bg-card); border-left: 4px solid var(--accent); border-radius: 4px; padding: 8px 12px; max-width: 500px; width: 100%; }
  .embed-meta { font-size: 11px; color: var(--muted); }
  .embed-title { font-weight: 600; color: var(--strong); margin: 2px 0; }
  .embed-desc { font-size: 13px; white-space: pre-wrap; }
  .react { font-size: 12px; padding: 2px 8px; border-radius: 12px; background: var(--bg-card); border: 1px solid var(--border); }
  .empty { color: var(--muted); padding: 32px; text-align: center; font-size: 14px; }
  #lightbox { display: none; position: fixed; inset: 0; background: rgba(0,0,0,0.88); z-index: 99; align-items: center; justify-content: center; flex-direction: column; gap: 10px; padding: 24px; }
  #lightbox.open { display: flex; }
  #lightbox img { max-width: 92vw; max-height: 82vh; border-radius: 8px; }
  #lightbox-cap { color: #fff; font-size: 13px; }
  @media (max-width: 760px) {
    .app { flex-direction: column; }
    .sidebar { width: 100%; height: 220px; border-right: none; border-bottom: 1px solid var(--border); }
  }
</style>
</head>
<body>
<div class="app">
  <aside class="sidebar">
    <div class="sb-top">
      <div class="sb-title-row">
        <span class="sb-title" id="archiveTitle"></span>
        <button class="pill" type="button" id="themeBtn">Theme</button>
      </div>
      <div class="sb-meta" id="archiveMeta"></div>
      <input id="chatSearch" type="search" placeholder="Find a person / chat..." />
    </div>
    <div class="sb-list" id="chatList"></div>
  </aside>
  <section class="main">
    <div class="topbar">
      <div class="tb-left">
        <div>
          <div class="tb-title" id="activeChatName">Select a chat</div>
          <div class="tb-sub" id="activeChatMeta"></div>
        </div>
        <a class="open-standalone" id="standaloneLink" target="_blank" rel="noopener noreferrer" style="display:none">Open Standalone</a>
      </div>
      <div class="tb-controls">
        <button class="pill" type="button" id="backToSearchBtn" style="display:none">← Back to Search</button>
        <input id="msgSearch" type="search" placeholder="Search in this chat..." />
        <button class="pill active" type="button" data-kind="all">All</button>
        <button class="pill" type="button" data-kind="image">Images</button>
        <button class="pill" type="button" data-kind="video">Videos</button>
        <button class="pill" type="button" data-kind="audio">Voice</button>
        <button class="pill" type="button" data-kind="file">Files</button>
      </div>
    </div>
    <div class="feed" id="feed"></div>
  </section>
</div>
<div id="lightbox" onclick="this.classList.remove('open')">
  <img id="lbImg" src="" alt="" />
  <div id="lbCap"></div>
</div>
<script id="mm-archive-data" type="application/json">${embeddedJson}</script>
<script>
(function () {
  var data = JSON.parse(document.getElementById("mm-archive-data").textContent || "{}");
  var chats = Array.isArray(data.chats) ? data.chats : [];
  var COMBINED_ID = "__ALL__";
  var RENDER_BATCH = 500;
  var activeChatId = chats.length ? chats[0].id : null;
  var activeKind = "all";
  var renderLimit = RENDER_BATCH;
  var COLORS = ["#5865f2", "#3ba55d", "#faa61a", "#eb459e", "#ed4245", "#00b0f4"];
  var combinedMessages = null;
  var lastSearchState = null;
  var highlightTimer = null;

  function updateBackToSearchBtn() {
    var btn = document.getElementById("backToSearchBtn");
    if (!btn) return;
    if (!lastSearchState) {
      btn.style.display = "none";
      return;
    }
    var trimmed = (lastSearchState.query || "").trim();
    if (trimmed) {
      var shortQ = trimmed.length > 18 ? trimmed.slice(0, 18) + "…" : trimmed;
      btn.textContent = '← Back to "' + shortQ + '"';
    } else {
      btn.textContent = "← Back to Search";
    }
    btn.style.display = "inline-block";
  }

  function syncKindPills() {
    var kindPills = document.querySelectorAll(".tb-controls .pill[data-kind]");
    for (var i = 0; i < kindPills.length; i++) {
      var k = kindPills[i].getAttribute("data-kind") || "all";
      kindPills[i].classList.toggle("active", k === activeKind);
    }
  }

  function getCombinedMessages() {
    if (combinedMessages !== null) return combinedMessages;
    var all = [];
    for (var i = 0; i < chats.length; i++) {
      var ch = chats[i];
      var msgs = ch.messages || [];
      for (var j = 0; j < msgs.length; j++) {
        all.push(msgs[j]);
      }
    }
    all.sort(function (a, b) {
      var ta = Date.parse(a.timestamp);
      var tb = Date.parse(b.timestamp);
      if (!isNaN(ta) && !isNaN(tb) && ta !== tb) return ta - tb;
      return String(a.id || "").localeCompare(String(b.id || ""));
    });
    combinedMessages = all;
    return combinedMessages;
  }

  document.getElementById("archiveTitle").textContent = data.title || "Discord Archive";
  document.getElementById("archiveMeta").textContent = chats.length + " chat(s) • " + (data.totalMessages || 0).toLocaleString() + " msgs";

  document.getElementById("themeBtn").onclick = function () {
    var root = document.documentElement;
    root.setAttribute("data-theme", root.getAttribute("data-theme") === "dark" ? "light" : "dark");
  };

  function avatarColor(seed) {
    var sum = 0;
    for (var i = 0; i < seed.length; i++) sum += seed.charCodeAt(i);
    return COLORS[sum % COLORS.length];
  }

  function appendHighlightedText(container, text, query) {
    var needle = (query || "").trim().toLowerCase();
    if (!needle) {
      container.appendChild(document.createTextNode(text));
      return;
    }
    var lower = text.toLowerCase();
    var pos = 0;
    while (pos < text.length) {
      var idx = lower.indexOf(needle, pos);
      if (idx === -1) {
        container.appendChild(document.createTextNode(text.slice(pos)));
        break;
      }
      if (idx > pos) container.appendChild(document.createTextNode(text.slice(pos, idx)));
      var mark = document.createElement("mark");
      mark.className = "search-hit";
      mark.textContent = text.slice(idx, idx + needle.length);
      container.appendChild(mark);
      pos = idx + needle.length;
    }
  }

  function renderRichText(container, text, query) {
    var re = /https?:\\/\\/[^\\s<]+/g;
    var last = 0;
    var m;
    while ((m = re.exec(text)) !== null) {
      if (m.index > last) appendHighlightedText(container, text.slice(last, m.index), query);
      var a = document.createElement("a");
      a.href = m[0];
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      appendHighlightedText(a, m[0], query);
      container.appendChild(a);
      last = m.index + m[0].length;
    }
    if (last < text.length) appendHighlightedText(container, text.slice(last), query);
  }

  function renderSidebar() {
    var q = document.getElementById("chatSearch").value.trim().toLowerCase();
    var list = document.getElementById("chatList");
    list.textContent = "";

    if (chats.length > 1 && (!q || "all chats combined".indexOf(q) !== -1)) {
      var allBtn = document.createElement("button");
      allBtn.type = "button";
      allBtn.className = "chat-item" + (activeChatId === COMBINED_ID ? " active" : "");
      allBtn.onclick = function () {
        lastSearchState = null;
        activeChatId = COMBINED_ID;
        renderLimit = RENDER_BATCH;
        updateBackToSearchBtn();
        renderSidebar();
        renderFeed();
      };
      var allAv = document.createElement("div");
      allAv.className = "chat-av";
      allAv.textContent = "ALL";
      var allInfo = document.createElement("div");
      allInfo.className = "chat-info";
      var allNr = document.createElement("div");
      allNr.className = "chat-name-row";
      var allNm = document.createElement("span");
      allNm.className = "chat-name";
      allNm.textContent = "All Chats Combined";
      var allCnt = document.createElement("span");
      allCnt.className = "chat-count";
      allCnt.textContent = String(data.totalMessages || 0);
      allNr.appendChild(allNm);
      allNr.appendChild(allCnt);
      var allPrev = document.createElement("div");
      allPrev.className = "chat-prev";
      allPrev.textContent = "Merged timeline across " + chats.length + " chats";
      allInfo.appendChild(allNr);
      allInfo.appendChild(allPrev);
      allBtn.appendChild(allAv);
      allBtn.appendChild(allInfo);
      list.appendChild(allBtn);
    }

    for (var i = 0; i < chats.length; i++) {
      var c = chats[i];
      if (q && (c.name + " " + c.id).toLowerCase().indexOf(q) === -1) continue;
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chat-item" + (c.id === activeChatId ? " active" : "");
      btn.onclick = (function (cid) {
        return function () {
          lastSearchState = null;
          activeChatId = cid;
          renderLimit = RENDER_BATCH;
          updateBackToSearchBtn();
          renderSidebar();
          renderFeed();
        };
      })(c.id);

      var av = document.createElement("div");
      av.className = "chat-av";
      av.style.background = avatarColor(c.id || c.name);
      av.textContent = (c.name || "?").replace(/^(DM:|Group:)\\s*/i, "").slice(0, 2).toUpperCase();

      var info = document.createElement("div");
      info.className = "chat-info";
      var nr = document.createElement("div");
      nr.className = "chat-name-row";
      var nm = document.createElement("span");
      nm.className = "chat-name";
      nm.textContent = c.name;
      var cnt = document.createElement("span");
      cnt.className = "chat-count";
      cnt.textContent = c.skippedReason ? "Skipped" : String(c.messageCount);
      nr.appendChild(nm);
      nr.appendChild(cnt);

      var prev = document.createElement("div");
      prev.className = "chat-prev";
      prev.textContent = c.preview || "";

      info.appendChild(nr);
      info.appendChild(prev);
      btn.appendChild(av);
      btn.appendChild(info);
      list.appendChild(btn);
    }
  }

  function jumpToMessage(targetChatId, targetMsgId, saveSearch) {
    var targetChat = null;
    for (var i = 0; i < chats.length; i++) {
      if (chats[i].id === targetChatId) { targetChat = chats[i]; break; }
    }
    if (!targetChat) return;

    var targetMsgs = targetChat.messages || [];
    var foundIdx = -1;
    for (var j = 0; j < targetMsgs.length; j++) {
      if (targetMsgs[j].id === targetMsgId) { foundIdx = j; break; }
    }
    if (!saveSearch && foundIdx === -1) return;

    if (saveSearch) {
      var curQ = document.getElementById("msgSearch").value;
      if (curQ.trim() || activeKind !== "all" || activeChatId === COMBINED_ID) {
        lastSearchState = { chatId: activeChatId, query: curQ, kind: activeKind };
      }
    }

    activeChatId = targetChat.id;
    document.getElementById("msgSearch").value = "";
    activeKind = "all";
    syncKindPills();
    renderLimit = foundIdx !== -1
      ? Math.max(RENDER_BATCH, targetMsgs.length - Math.max(0, foundIdx - 50))
      : RENDER_BATCH;

    renderSidebar();
    updateBackToSearchBtn();
    renderFeed(false, targetMsgId);
  }

  function renderFeed(preserveFromTop, focusMsgId) {
    var feed = document.getElementById("feed");
    var prevScrollHeight = preserveFromTop ? feed.scrollHeight : 0;
    feed.textContent = "";

    var isCombined = activeChatId === COMBINED_ID;
    var chat = null;
    if (!isCombined) {
      for (var i = 0; i < chats.length; i++) {
        if (chats[i].id === activeChatId) { chat = chats[i]; break; }
      }
      if (!chat) {
        var none = document.createElement("div");
        none.className = "empty";
        none.textContent = "No chats to display.";
        feed.appendChild(none);
        return;
      }
    }

    document.getElementById("activeChatName").textContent = isCombined ? "All Chats Combined" : chat.name;
    var link = document.getElementById("standaloneLink");
    if (!isCombined && chat.filename && chat.messageCount > 0) {
      link.href = chat.filename;
      link.style.display = "inline";
    } else {
      link.style.display = "none";
    }

    var q = document.getElementById("msgSearch").value.trim().toLowerCase();
    var msgs = isCombined ? getCombinedMessages() : (chat.messages || []);
    var filtered = [];
    for (var j = 0; j < msgs.length; j++) {
      var m = msgs[j];
      if (activeKind !== "all") {
        var hasKind = (m.attachments || []).some(function (a) { return a.kind === activeKind; });
        if (!hasKind) continue;
      }
      if (q) {
        var hay = ((m.authorName || "") + " " + (m.channelName || "") + " " + (m.content || "") + " " + (m.attachments || []).map(function (a) { return a.filename; }).join(" ")).toLowerCase();
        if (hay.indexOf(q) === -1) continue;
      }
      filtered.push(m);
    }

    document.getElementById("activeChatMeta").textContent = (!isCombined && chat.skippedReason)
      ? chat.skippedReason
      : filtered.length.toLocaleString() + " of " + msgs.length.toLocaleString() + " message(s)";

    if (!filtered.length) {
      var empty = document.createElement("div");
      empty.className = "empty";
      empty.textContent = (!isCombined && chat.skippedReason) ? ("Skipped: " + chat.skippedReason) : "No matching messages in this chat.";
      feed.appendChild(empty);
      return;
    }

    var visibleStart = Math.max(0, filtered.length - renderLimit);
    var visible = visibleStart > 0 ? filtered.slice(visibleStart) : filtered;

    if (visibleStart > 0) {
      var bar = document.createElement("div");
      bar.className = "load-more-bar";
      var barText = document.createElement("span");
      barText.textContent = "Showing latest " + visible.length.toLocaleString() + " of " + filtered.length.toLocaleString() + " messages";
      var barBtns = document.createElement("div");
      barBtns.className = "load-more-btns";
      var earlierBtn = document.createElement("button");
      earlierBtn.type = "button";
      earlierBtn.className = "pill";
      earlierBtn.textContent = "Load " + Math.min(RENDER_BATCH, visibleStart) + " earlier";
      earlierBtn.onclick = function () {
        renderLimit += RENDER_BATCH;
        renderFeed(true);
      };
      var allShowBtn = document.createElement("button");
      allShowBtn.type = "button";
      allShowBtn.className = "pill";
      allShowBtn.textContent = "Show all (" + filtered.length.toLocaleString() + ")";
      allShowBtn.onclick = function () {
        renderLimit = filtered.length;
        renderFeed(true);
      };
      barBtns.appendChild(earlierBtn);
      barBtns.appendChild(allShowBtn);
      bar.appendChild(barText);
      bar.appendChild(barBtns);
      feed.appendChild(bar);
    }

    var lastDate = "";
    var lastAuthor = "";
    var lastChatName = "";
    var lastTime = 0;

    for (var k = 0; k < visible.length; k++) {
      var msg = visible[k];
      var dt = new Date(msg.timestamp);
      var dateStr = isNaN(dt.getTime()) ? msg.timestamp : dt.toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
      var timeMs = isNaN(dt.getTime()) ? 0 : dt.getTime();
      if (dateStr !== lastDate) {
        var sep = document.createElement("div");
        sep.className = "date-sep";
        sep.textContent = dateStr;
        feed.appendChild(sep);
        lastDate = dateStr;
        lastAuthor = "";
        lastChatName = "";
      }

      var curChatName = msg.channelName || "";
      var isGroupStart = msg.authorId !== lastAuthor || (isCombined && curChatName !== lastChatName) || (timeMs - lastTime) > 420000 || Boolean(msg.replyId);
      lastAuthor = msg.authorId;
      lastChatName = curChatName;
      lastTime = timeMs;

      var row = document.createElement("div");
      row.id = "msg-" + msg.id;
      row.setAttribute("data-msg-id", msg.id);
      row.className = "msg" + (isGroupStart ? " group-start" : "");

      var gutter = document.createElement("div");
      gutter.className = "msg-gutter";
      if (isGroupStart) {
        if (msg.authorAvatar) {
          var imgAv = document.createElement("img");
          imgAv.className = "msg-av";
          imgAv.src = msg.authorAvatar;
          imgAv.alt = msg.authorName;
          imgAv.loading = "lazy";
          imgAv.onerror = function () { this.style.display = "none"; };
          gutter.appendChild(imgAv);
        } else {
          var fb = document.createElement("div");
          fb.className = "msg-av-fb";
          fb.style.background = avatarColor(msg.authorId || msg.authorName);
          fb.textContent = (msg.authorName || "?").slice(0, 2).toUpperCase();
          gutter.appendChild(fb);
        }
      } else {
        var mini = document.createElement("span");
        mini.className = "msg-mini-ts";
        mini.textContent = isNaN(dt.getTime()) ? "" : dt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
        gutter.appendChild(mini);
      }

      var body = document.createElement("div");
      body.className = "msg-body";

      if (isGroupStart) {
        var head = document.createElement("div");
        head.className = "msg-head";
        var au = document.createElement("span");
        au.className = "msg-author";
        au.textContent = msg.authorName;
        var ts = document.createElement("span");
        ts.className = "msg-ts";
        ts.textContent = isNaN(dt.getTime()) ? msg.timestamp : dt.toLocaleString();
        head.appendChild(au);
        if (isCombined && curChatName) {
          var cb = document.createElement("span");
          cb.className = "msg-chat-badge";
          cb.textContent = curChatName;
          head.appendChild(cb);
        }
        head.appendChild(ts);
        if (msg.edited) {
          var ed = document.createElement("span");
          ed.className = "msg-edited";
          ed.textContent = "(edited)";
          head.appendChild(ed);
        }
        if (msg.pinned) {
          var pn = document.createElement("span");
          pn.className = "msg-pin";
          pn.textContent = "Pinned";
          head.appendChild(pn);
        }
        body.appendChild(head);
      }

      if (msg.replyId) {
        var rep = document.createElement("button");
        rep.type = "button";
        rep.className = "msg-reply msg-reply-btn";
        rep.textContent = "↳ Replying to " + msg.replyId;
        rep.onclick = (function (cid, rid) {
          return function () { jumpToMessage(cid, rid, false); };
        })(msg.channelId || activeChatId, msg.replyId);
        body.appendChild(rep);
      }

      if (msg.content) {
        var txt = document.createElement("div");
        txt.className = "msg-text";
        renderRichText(txt, msg.content, q);
        body.appendChild(txt);
      }

      if (msg.attachments && msg.attachments.length) {
        var atts = document.createElement("div");
        atts.className = "atts";
        for (var aIdx = 0; aIdx < msg.attachments.length; aIdx++) {
          var att = msg.attachments[aIdx];
          if (att.kind === "image" && att.src !== "#") {
            var ic = document.createElement("div");
            ic.className = "att-card";
            var im = document.createElement("img");
            im.className = "att-img";
            im.src = att.src;
            im.alt = att.filename;
            im.loading = "lazy";
            im.onclick = (function (s, cap) {
              return function () {
                document.getElementById("lbImg").src = s;
                document.getElementById("lbCap").textContent = cap;
                document.getElementById("lightbox").classList.add("open");
              };
            })(att.src, att.filename);
            var cap = document.createElement("div");
            cap.className = "att-link";
            var il = document.createElement("a");
            il.href = att.src;
            il.target = "_blank";
            il.rel = "noopener noreferrer";
            il.textContent = att.filename;
            cap.appendChild(il);
            cap.appendChild(document.createTextNode(" (" + att.sizeLabel + ")"));
            ic.appendChild(im);
            ic.appendChild(cap);
            atts.appendChild(ic);
          } else if (att.kind === "video" && att.src !== "#") {
            var vc = document.createElement("div");
            vc.className = "att-card";
            var vid = document.createElement("video");
            vid.className = "att-vid";
            vid.controls = true;
            vid.preload = "metadata";
            vid.src = att.src;
            var vcap = document.createElement("div");
            vcap.className = "att-link";
            var vl = document.createElement("a");
            vl.href = att.src;
            vl.target = "_blank";
            vl.rel = "noopener noreferrer";
            vl.textContent = att.filename;
            vcap.appendChild(vl);
            vcap.appendChild(document.createTextNode(" (" + att.sizeLabel + ")"));
            vc.appendChild(vid);
            vc.appendChild(vcap);
            atts.appendChild(vc);
          } else if (att.kind === "audio" && att.src !== "#") {
            var ac = document.createElement("div");
            ac.className = "att-voice";
            var atop = document.createElement("div");
            atop.className = "att-voice-top";
            var ab = document.createElement("strong");
            ab.textContent = att.isVoice ? "🎤 Voice Message" : "🎵 Audio";
            atop.appendChild(ab);
            if (att.duration) {
              var ad = document.createElement("span");
              ad.textContent = att.duration;
              atop.appendChild(ad);
            }
            var al = document.createElement("a");
            al.href = att.src;
            al.target = "_blank";
            al.rel = "noopener noreferrer";
            al.textContent = att.filename;
            atop.appendChild(al);
            var aud = document.createElement("audio");
            aud.controls = true;
            aud.preload = "metadata";
            aud.src = att.src;
            ac.appendChild(atop);
            ac.appendChild(aud);
            atts.appendChild(ac);
          } else {
            var fc = document.createElement("div");
            fc.className = "att-link";
            var fl = document.createElement("a");
            fl.href = att.src;
            fl.target = "_blank";
            fl.rel = "noopener noreferrer";
            fl.textContent = att.filename;
            fc.appendChild(fl);
            fc.appendChild(document.createTextNode(" (" + att.sizeLabel + ")"));
            atts.appendChild(fc);
          }
        }
        body.appendChild(atts);
      }

      if (msg.embeds && msg.embeds.length) {
        var ems = document.createElement("div");
        ems.className = "embeds";
        for (var eIdx = 0; eIdx < msg.embeds.length; eIdx++) {
          var emb = msg.embeds[eIdx];
          var ec = document.createElement("div");
          ec.className = "embed";
          ec.style.borderLeftColor = emb.color || "#5865f2";
          if (emb.authorName) {
            var ea = document.createElement("div");
            ea.className = "embed-meta";
            ea.textContent = emb.authorName;
            ec.appendChild(ea);
          }
          if (emb.title) {
            var et = document.createElement("div");
            et.className = "embed-title";
            if (emb.url && emb.url !== "#") {
              var eaLink = document.createElement("a");
              eaLink.href = emb.url;
              eaLink.target = "_blank";
              eaLink.rel = "noopener noreferrer";
              eaLink.textContent = emb.title;
              et.appendChild(eaLink);
            } else {
              et.textContent = emb.title;
            }
            ec.appendChild(et);
          }
          if (emb.description) {
            var edsc = document.createElement("div");
            edsc.className = "embed-desc";
            edsc.textContent = emb.description;
            ec.appendChild(edsc);
          }
          ems.appendChild(ec);
        }
        body.appendChild(ems);
      }

      if (msg.reactions && msg.reactions.length) {
        var rcs = document.createElement("div");
        rcs.className = "reacts";
        for (var rIdx = 0; rIdx < msg.reactions.length; rIdx++) {
          var r = msg.reactions[rIdx];
          var rp = document.createElement("span");
          rp.className = "react";
          rp.textContent = r.name + " " + r.count;
          rcs.appendChild(rp);
        }
        body.appendChild(rcs);
      }

      row.appendChild(gutter);
      row.appendChild(body);
      if (Boolean(q) || activeKind !== "all" || isCombined) {
        var jumpBtn = document.createElement("button");
        jumpBtn.type = "button";
        jumpBtn.className = "msg-jump-btn";
        jumpBtn.textContent = "Jump";
        jumpBtn.onclick = (function (cid, mid) {
          return function () { jumpToMessage(cid, mid, true); };
        })(msg.channelId || activeChatId, msg.id);
        row.appendChild(jumpBtn);
      }
      feed.appendChild(row);
    }
    if (focusMsgId) {
      var targetEl = null;
      var msgNodes = feed.querySelectorAll("[data-msg-id]");
      for (var r = 0; r < msgNodes.length; r++) {
        if (msgNodes[r].getAttribute("data-msg-id") === focusMsgId) {
          targetEl = msgNodes[r];
          break;
        }
      }
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
        targetEl.classList.remove("msg-jump-highlight");
        void targetEl.offsetWidth;
        targetEl.classList.add("msg-jump-highlight");
        if (highlightTimer) clearTimeout(highlightTimer);
        highlightTimer = setTimeout(function () {
          targetEl.classList.remove("msg-jump-highlight");
        }, 2500);
        return;
      }
    }
    if (preserveFromTop && prevScrollHeight > 0) {
      feed.scrollTop = Math.max(0, feed.scrollHeight - prevScrollHeight);
    } else {
      feed.scrollTop = feed.scrollHeight;
    }
  }

  document.getElementById("backToSearchBtn").onclick = function () {
    if (!lastSearchState) return;
    activeChatId = lastSearchState.chatId;
    document.getElementById("msgSearch").value = lastSearchState.query || "";
    activeKind = lastSearchState.kind || "all";
    syncKindPills();
    renderLimit = RENDER_BATCH;
    lastSearchState = null;
    updateBackToSearchBtn();
    renderSidebar();
    renderFeed();
  };

  document.getElementById("chatSearch").oninput = renderSidebar;
  document.getElementById("msgSearch").oninput = function () {
    lastSearchState = null;
    renderLimit = RENDER_BATCH;
    updateBackToSearchBtn();
    renderFeed();
  };
  var pills = document.querySelectorAll(".tb-controls .pill[data-kind]");
  for (var p = 0; p < pills.length; p++) {
    pills[p].onclick = function () {
      lastSearchState = null;
      activeKind = this.getAttribute("data-kind") || "all";
      syncKindPills();
      renderLimit = RENDER_BATCH;
      updateBackToSearchBtn();
      renderFeed();
    };
  }

  updateBackToSearchBtn();
  renderSidebar();
  renderFeed();
})();
</script>
</body>
</html>`;
}

async function collectExportMedia(
    sorted: ManagedMessage[],
    maxFileBytes: number,
    maxTotalBytes: number,
    mediaDownloader: MediaDownloader,
    onProgress?: (label: string, completed: number, total: number) => void,
    onAccepted?: (messageId: string, flags: number | undefined, att: ManagedMessage["attachments"][number], bytes: Uint8Array) => void
): Promise<{ bundledCount: number; skipped: Array<{ messageId: string; filename: string; reason: string; }>; }> {
    const skipped: Array<{ messageId: string; filename: string; reason: string; }> = [];
    const attachments = sorted.flatMap(m => m.attachments.map(a => ({ messageId: m.id, flags: m.flags, att: a })));
    if (attachments.length === 0) {
        return { bundledCount: 0, skipped };
    }

    // Track duplicate URLs so identical files aren't downloaded multiple times, freeing references once consumed.
    const urlTotalUses = new Map<string, number>();
    for (const { att } of attachments) {
        if (att.size > maxFileBytes) continue;
        const url = att.url || att.proxyUrl;
        if (!url || !/^https?:\/\//i.test(url)) continue;
        urlTotalUses.set(url, (urlTotalUses.get(url) ?? 0) + 1);
    }
    const urlRemainingUses = new Map(urlTotalUses);

    const sharedDownloads = new Map<string, Promise<Uint8Array | null>>();
    const releaseSharedUse = (url: string) => {
        if ((urlTotalUses.get(url) ?? 1) <= 1) return;
        const left = (urlRemainingUses.get(url) ?? 1) - 1;
        urlRemainingUses.set(url, left);
        if (left <= 0) {
            sharedDownloads.delete(url);
        }
    };

    const fetchWithDedupe = async (url: string): Promise<Uint8Array | null> => {
        const totalUses = urlTotalUses.get(url) ?? 1;
        if (totalUses <= 1) {
            return mediaDownloader(url);
        }
        let promise = sharedDownloads.get(url);
        if (!promise) {
            promise = mediaDownloader(url);
            sharedDownloads.set(url, promise);
        }
        try {
            return await promise;
        } finally {
            releaseSharedUse(url);
        }
    };

    let nextIndex = 0;
    let done = 0;
    let totalBytes = 0;
    let bundledCount = 0;
    const workerCount = Math.min(MEDIA_DOWNLOAD_CONCURRENCY, attachments.length);

    const runWorker = async () => {
        while (nextIndex < attachments.length) {
            const idx = nextIndex++;
            if (idx >= attachments.length) break;
            const { messageId, flags, att } = attachments[idx];

            if (att.size > maxFileBytes) {
                done++;
                onProgress?.(`Skipped ${att.filename}`, done, attachments.length);
                skipped.push({ messageId, filename: att.filename, reason: "Exceeds per-file size limit" });
                continue;
            }
            const url = att.url || att.proxyUrl;
            if (!url || !/^https?:\/\//i.test(url)) {
                done++;
                onProgress?.(`Skipped ${att.filename}`, done, attachments.length);
                skipped.push({ messageId, filename: att.filename, reason: "No valid HTTP URL" });
                continue;
            }
            if (totalBytes >= maxTotalBytes) {
                releaseSharedUse(url);
                done++;
                onProgress?.(`Skipped ${att.filename}`, done, attachments.length);
                skipped.push({ messageId, filename: att.filename, reason: "Exceeds total inline media budget" });
                continue;
            }

            const bytes = await fetchWithDedupe(url);
            done++;
            onProgress?.(`Downloading ${att.filename}`, done, attachments.length);

            if (!bytes) {
                skipped.push({ messageId, filename: att.filename, reason: "Fetch failed" });
                continue;
            }
            if (bytes.byteLength > maxFileBytes) {
                skipped.push({ messageId, filename: att.filename, reason: "Downloaded size exceeds per-file limit" });
                continue;
            }
            if (totalBytes + bytes.byteLength > maxTotalBytes) {
                skipped.push({ messageId, filename: att.filename, reason: "Exceeds total inline media budget" });
                continue;
            }

            totalBytes += bytes.byteLength;
            bundledCount++;
            onAccepted?.(messageId, flags, att, bytes);
        }
    };

    await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
    return { bundledCount, skipped };
}

/**
 * Exports all DM chats into one standalone file (HTML viewer with embedded offline
 * images/videos/voice messages, sectioned TXT, JSON, or CSV).
 */
export async function exportMultiChatToSingleFile(
    messages: ManagedMessage[],
    summaries: ZipChannelSummary[],
    options: ExportOptions,
    meta: ExportMetadata,
    mediaDownloader: MediaDownloader = defaultMediaDownloader,
    onProgress?: (label: string, completed: number, total: number) => void
): Promise<SingleFileExportResult> {
    const sorted = sortChronological(messages);
    const innerFormat = options.innerZipFormat;
    const inlineMediaMap = new Map<string, string>();
    let mediaEmbeddedCount = 0;
    let mediaSkippedCount = 0;

    if (innerFormat === "html" && options.bundleMediaInZip) {
        const maxBytes = Math.max(1, options.maxMediaSizeMb) * 1024 * 1024;
        const result = await collectExportMedia(
            sorted,
            maxBytes,
            MAX_TOTAL_INLINE_MEDIA_BYTES,
            mediaDownloader,
            onProgress,
            (messageId, flags, att, bytes) => {
                const mime = inferAttachmentMime(att, flags);
                const dataUri = `data:${mime};base64,${bytesToBase64(bytes)}`;
                inlineMediaMap.set(getMediaAttachmentKey(messageId, att.id), dataUri);
            }
        );
        mediaEmbeddedCount = result.bundledCount;
        mediaSkippedCount = result.skipped.length;
    }

    const finalMeta: ExportMetadata = {
        ...meta,
        totalMessages: sorted.length,
    };

    switch (innerFormat) {
        case "html":
            return {
                content: buildDiscordMultiChatHtml(sorted, summaries, options, finalMeta, inlineMediaMap),
                mimeType: "text/html;charset=utf-8",
                extension: "html",
                mediaEmbeddedCount,
                mediaSkippedCount,
            };
        case "txt":
            return {
                content: exportMultiChatToTxt(sorted, summaries, finalMeta),
                mimeType: "text/plain;charset=utf-8",
                extension: "txt",
                mediaEmbeddedCount: 0,
                mediaSkippedCount: 0,
            };
        case "json":
            return {
                content: JSON.stringify(
                    {
                        metadata: finalMeta,
                        channels: summaries,
                        messages: sorted,
                    },
                    null,
                    2
                ),
                mimeType: "application/json;charset=utf-8",
                extension: "json",
                mediaEmbeddedCount: 0,
                mediaSkippedCount: 0,
            };
        case "csv":
            return {
                content: exportToCsv(sorted),
                mimeType: "text/csv;charset=utf-8",
                extension: "csv",
                mediaEmbeddedCount: 0,
                mediaSkippedCount: 0,
            };
    }
}

/**
 * Packages exported transcripts (single file or split per channel) plus optional
 * downloaded media attachments (images, videos, voice messages, files) into a ZIP archive.
 */
export async function exportToZip(
    messages: ManagedMessage[],
    options: ExportOptions,
    meta: ExportMetadata,
    mediaDownloader: MediaDownloader = defaultMediaDownloader,
    onProgress?: (label: string, completed: number, total: number) => void,
    channelSummary?: ZipChannelSummary[]
): Promise<Uint8Array> {
    const sorted = sortChronological(messages);
    const files: Zippable = {};
    const innerExt = options.innerZipFormat;

    let mediaSkipped: Array<{ messageId: string; filename: string; reason: string; }> = [];
    const rootMediaMap = new Map<string, string>();
    const channelMediaMap = new Map<string, string>();
    let mediaBundledCount = 0;

    if (options.bundleMediaInZip) {
        const maxBytes = Math.max(1, options.maxMediaSizeMb) * 1024 * 1024;
        const collected = await collectExportMedia(
            sorted,
            maxBytes,
            Infinity,
            mediaDownloader,
            onProgress,
            (messageId, _flags, att, bytes) => {
                const safeName = sanitizeFilename(att.filename, "attachment");
                const relRootPath = `media/${messageId}_${att.id}_${safeName}`;
                // Store already-compressed binary media without wasted DEFLATE passes.
                files[relRootPath] = [bytes, { level: 0 }];

                const key = getMediaAttachmentKey(messageId, att.id);
                rootMediaMap.set(key, relRootPath);
                channelMediaMap.set(key, `../${relRootPath}`);
            }
        );
        mediaBundledCount = collected.bundledCount;
        mediaSkipped = collected.skipped;
    }

    const summaryRows: ZipChannelSummary[] = [];
    const filenameByChannelId = new Map<string, string>();

    if (options.splitByChannel) {
        const byChannel = new Map<string, ManagedMessage[]>();
        for (const msg of sorted) {
            const list = byChannel.get(msg.channelId) ?? [];
            list.push(msg);
            byChannel.set(msg.channelId, list);
        }

        for (const [channelId, chMessages] of byChannel.entries()) {
            const chName = chMessages[0]?.channelName || channelId;
            const filename = `channels/${sanitizeFilename(chName, "channel")}_${channelId}.${innerExt}`;
            const chMeta: ExportMetadata = {
                ...meta,
                title: `${meta.title} — ${chName}`,
                totalMessages: chMessages.length,
            };
            files[filename] = strToU8(serializeByFormat(innerExt, chMessages, options, chMeta, channelMediaMap));
            filenameByChannelId.set(channelId, filename);
            if (!channelSummary) {
                summaryRows.push({
                    channelId,
                    channelName: chName,
                    messageCount: chMessages.length,
                    filename,
                });
            }
        }
    } else {
        files[`messages.${innerExt}`] = strToU8(serializeByFormat(innerExt, sorted, options, meta, rootMediaMap));
    }

    const finalSummaries: ZipChannelSummary[] = channelSummary
        ? channelSummary.map(s => ({
            ...s,
            filename: s.filename ?? filenameByChannelId.get(s.channelId),
        }))
        : summaryRows;

    if (options.splitByChannel && innerExt === "html" && finalSummaries.length > 0) {
        files["index.html"] = strToU8(
            buildDiscordMultiChatHtml(
                sorted,
                finalSummaries,
                options,
                { ...meta, totalMessages: sorted.length },
                rootMediaMap
            )
        );
    }

    files["manifest.json"] = strToU8(
        JSON.stringify(
            {
                ...meta,
                totalMessages: sorted.length,
                innerFormat: innerExt,
                splitByChannel: options.splitByChannel,
                channels: finalSummaries,
                mediaBundledCount,
                mediaSkipped,
            },
            null,
            2
        )
    );

    return zipSync(files, { level: 1 });
}
