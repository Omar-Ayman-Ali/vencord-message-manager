/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { strToU8, type Zippable, zipSync } from "fflate";

import type { ExportFormat, ExportMetadata, ExportOptions, ManagedMessage } from "../types";
import {
    type ArchiveViewerChat,
    type ArchiveViewerMessage,
    buildArchiveHtml,
} from "./viewer/buildHtml";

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

function toViewerMessage(
    m: ManagedMessage,
    channelId: string,
    channelName: string,
    options: Pick<ExportOptions, "includeEmbeds" | "includeReactions" | "includeAttachmentsMetadata">,
    localMediaMap?: Map<string, string>
): ArchiveViewerMessage {
    return {
        id: m.id,
        channelId,
        channelName,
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
                    src: resolveAttachmentSrc(m.id, a, localMediaMap),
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
    };
}

export function exportToHtml(
    messages: ManagedMessage[],
    options: Pick<ExportOptions, "htmlTheme" | "includeEmbeds" | "includeReactions" | "includeAttachmentsMetadata">,
    meta: ExportMetadata,
    localMediaMap?: Map<string, string>
): string {
    const sorted = sortChronological(messages);
    const grouped = new Map<string, ManagedMessage[]>();
    for (const m of sorted) {
        const list = grouped.get(m.channelId) ?? [];
        list.push(m);
        grouped.set(m.channelId, list);
    }

    const chatsPayload: ArchiveViewerChat[] = Array.from(grouped.entries()).map(([channelId, chMsgs]) => {
        const chName = chMsgs[0]?.channelName || channelId;
        const lastMsg = chMsgs[chMsgs.length - 1];
        const previewText = lastMsg
            ? (lastMsg.content || (lastMsg.attachments.length ? `[${lastMsg.attachments.length} attachment(s)]` : ""))
            : "No messages";

        return {
            id: channelId,
            name: chName,
            messageCount: chMsgs.length,
            skippedReason: "",
            filename: "",
            preview: previewText.slice(0, 70),
            messages: chMsgs.map(m => toViewerMessage(m, channelId, m.channelName || chName, options, localMediaMap)),
        };
    });

    const themeAttr = options.htmlTheme === "light" ? "light" : "dark";
    return buildArchiveHtml(
        {
            title: meta.title,
            scopeLabel: meta.scopeLabel,
            exportedAt: formatIsoDisplay(meta.exportedAt),
            totalMessages: sorted.length,
            chats: chatsPayload,
        },
        themeAttr
    );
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

/**
 * Generates a Discord-like multi-pane web viewer (`index.html`) for multi-chat
 * ZIP exports, supporting left-sidebar chat switching, search, media filters (images,
 * videos, voice messages, files), rich markdown, info drawer, lightbox, and theming.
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

    const chatsPayload: ArchiveViewerChat[] = summaries.map(summary => {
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
            messages: chMsgs.map(m =>
                toViewerMessage(
                    m,
                    summary.channelId,
                    m.channelName || summary.channelName || summary.channelId,
                    options,
                    rootMediaMap
                )
            ),
        };
    });

    return buildArchiveHtml(
        {
            title: meta.title,
            scopeLabel: meta.scopeLabel,
            exportedAt: formatIsoDisplay(meta.exportedAt),
            totalMessages: sortedMessages.length,
            chats: chatsPayload,
        },
        themeAttr
    );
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
