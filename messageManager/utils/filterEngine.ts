/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import type { BulkEditConfig, ClientFilters, ManagedMessage } from "../types";
import { dateToSnowflake } from "./snowflake";

/**
 * Discord message types that users can delete cleanly.
 * 0 = DEFAULT, 19 = REPLY, 20 = CHAT_INPUT_COMMAND, 23 = CONTEXT_MENU_COMMAND.
 * 6 = CHANNEL_PINNED_MESSAGE (system message deletable with MANAGE_MESSAGES or in DMs).
 */
export const DELETABLE_MESSAGE_TYPES = new Set([0, 19, 20, 23]);
export const PIN_SYSTEM_TYPE = 6;
export const EDITABLE_MESSAGE_TYPES = new Set([0, 19]);
export const DISCORD_MAX_MESSAGE_LENGTH = 2000;

const URL_REGEX = /https?:\/\/[^\s<]+/i;

/**
 * Unicode Mathematical Alphanumeric Symbols block offset tables (bold, italic, script,
 * fraktur, double-struck, sans-serif, monospace) mapped back to plain ASCII characters.
 */
const MATH_RANGES: Array<{ start: number; end: number; baseCharCode: number; }> = [
    // Bold A-Z, a-z, 0-9
    { start: 0x1d400, end: 0x1d419, baseCharCode: 65 },
    { start: 0x1d41a, end: 0x1d433, baseCharCode: 97 },
    { start: 0x1d7ce, end: 0x1d7d7, baseCharCode: 48 },
    // Italic A-Z, a-z
    { start: 0x1d434, end: 0x1d44d, baseCharCode: 65 },
    { start: 0x1d44e, end: 0x1d467, baseCharCode: 97 },
    // Bold Italic A-Z, a-z
    { start: 0x1d468, end: 0x1d481, baseCharCode: 65 },
    { start: 0x1d482, end: 0x1d49b, baseCharCode: 97 },
    // Script A-Z, a-z
    { start: 0x1d49c, end: 0x1d4b5, baseCharCode: 65 },
    { start: 0x1d4b6, end: 0x1d4cf, baseCharCode: 97 },
    // Bold Script A-Z, a-z
    { start: 0x1d4d0, end: 0x1d4e9, baseCharCode: 65 },
    { start: 0x1d4ea, end: 0x1d503, baseCharCode: 97 },
    // Fraktur A-Z, a-z
    { start: 0x1d504, end: 0x1d51d, baseCharCode: 65 },
    { start: 0x1d51e, end: 0x1d537, baseCharCode: 97 },
    // Double-struck A-Z, a-z, 0-9
    { start: 0x1d538, end: 0x1d551, baseCharCode: 65 },
    { start: 0x1d552, end: 0x1d56b, baseCharCode: 97 },
    { start: 0x1d7d8, end: 0x1d7e1, baseCharCode: 48 },
    // Bold Fraktur A-Z, a-z
    { start: 0x1d56c, end: 0x1d585, baseCharCode: 65 },
    { start: 0x1d586, end: 0x1d59f, baseCharCode: 97 },
    // Sans-serif A-Z, a-z, 0-9
    { start: 0x1d5a0, end: 0x1d5b9, baseCharCode: 65 },
    { start: 0x1d5ba, end: 0x1d5d3, baseCharCode: 97 },
    { start: 0x1d7e2, end: 0x1d7eb, baseCharCode: 48 },
    // Sans-serif Bold A-Z, a-z, 0-9
    { start: 0x1d5d4, end: 0x1d5ed, baseCharCode: 65 },
    { start: 0x1d5ee, end: 0x1d607, baseCharCode: 97 },
    { start: 0x1d7ec, end: 0x1d7f5, baseCharCode: 48 },
    // Sans-serif Italic A-Z, a-z
    { start: 0x1d608, end: 0x1d621, baseCharCode: 65 },
    { start: 0x1d622, end: 0x1d63b, baseCharCode: 97 },
    // Sans-serif Bold Italic A-Z, a-z
    { start: 0x1d63c, end: 0x1d655, baseCharCode: 65 },
    { start: 0x1d656, end: 0x1d66f, baseCharCode: 97 },
    // Monospace A-Z, a-z, 0-9
    { start: 0x1d670, end: 0x1d689, baseCharCode: 65 },
    { start: 0x1d68a, end: 0x1d6a3, baseCharCode: 97 },
    { start: 0x1d7f6, end: 0x1d7ff, baseCharCode: 48 },
];

const SPECIAL_MATH_EXCEPTIONS: Record<number, string> = {
    0x2102: "C", 0x210a: "g", 0x210b: "H", 0x210c: "H", 0x210d: "H", 0x210e: "h",
    0x2110: "I", 0x2111: "I", 0x2112: "L", 0x2115: "N", 0x2119: "P", 0x211a: "Q",
    0x211b: "R", 0x211c: "R", 0x211d: "R", 0x2124: "Z", 0x2128: "Z", 0x212c: "B",
    0x212d: "C", 0x212f: "e", 0x2130: "E", 0x2131: "F", 0x2133: "M", 0x2134: "o",
};

/**
 * Normalizes stylized Unicode fonts (math bold/italic/fraktur/monospace, fullwidth,
 * circled characters, and combining diacritics) into searchable plain text.
 */
export function normalizeUnicode(input: string): string {
    if (!input) return "";

    let out = "";
    for (const ch of input) {
        const cp = ch.codePointAt(0)!;
        if (SPECIAL_MATH_EXCEPTIONS[cp]) {
            out += SPECIAL_MATH_EXCEPTIONS[cp];
            continue;
        }
        // Fullwidth ASCII variants (FF01..FF5E -> 0021..007E)
        if (cp >= 0xff01 && cp <= 0xff5e) {
            out += String.fromCharCode(cp - 0xfee0);
            continue;
        }
        // Circled uppercase A-Z (24B6..24CF) & lowercase a-z (24D0..24E9)
        if (cp >= 0x24b6 && cp <= 0x24cf) {
            out += String.fromCharCode(65 + (cp - 0x24b6));
            continue;
        }
        if (cp >= 0x24d0 && cp <= 0x24e9) {
            out += String.fromCharCode(97 + (cp - 0x24d0));
            continue;
        }

        let mapped = false;
        for (const range of MATH_RANGES) {
            if (cp >= range.start && cp <= range.end) {
                out += String.fromCharCode(range.baseCharCode + (cp - range.start));
                mapped = true;
                break;
            }
        }
        if (!mapped) out += ch;
    }

    return out
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "");
}

export function isSystemMessage(msg: Pick<ManagedMessage, "type">): boolean {
    return !DELETABLE_MESSAGE_TYPES.has(msg.type);
}

/**
 * Checks whether the current user can delete `msg` in the target channel.
 */
export function isMessageDeletable(
    msg: Pick<ManagedMessage, "authorId" | "type">,
    currentUserId: string,
    canManageMessages: boolean,
    isDm: boolean
): { ok: boolean; reason?: string; } {
    const isOwn = msg.authorId === currentUserId;

    if (msg.type === PIN_SYSTEM_TYPE) {
        if (canManageMessages || isDm) return { ok: true };
        return { ok: false, reason: "Pin system messages require Manage Messages or DM access" };
    }

    if (!DELETABLE_MESSAGE_TYPES.has(msg.type)) {
        return { ok: false, reason: `System message (type ${msg.type}) cannot be deleted` };
    }

    if (!isOwn && !canManageMessages) {
        return { ok: false, reason: "Requires Manage Messages permission to delete others' messages" };
    }

    return { ok: true };
}

/**
 * Checks whether the current user can edit `msg`. Discord only allows editing your own standard/reply messages.
 */
export function isMessageEditable(
    msg: Pick<ManagedMessage, "authorId" | "type">,
    currentUserId: string
): { ok: boolean; reason?: string; } {
    if (msg.authorId !== currentUserId) {
        return { ok: false, reason: "Only your own messages can be edited" };
    }
    if (!EDITABLE_MESSAGE_TYPES.has(msg.type)) {
        return { ok: false, reason: `Message type ${msg.type} is not editable` };
    }
    return { ok: true };
}

export interface FilterContext {
    currentUserId: string;
    canManageInChannel?: (channelId: string) => boolean;
    isDmChannel?: (channelId: string) => boolean;
}

export interface FilterResult {
    filtered: ManagedMessage[];
    regexError?: string;
}

export function getDefaultClientFilters(): ClientFilters {
    return {
        text: "",
        isRegex: false,
        caseSensitive: false,
        normalizeUnicode: true,
        authorId: "",
        channelId: "",
        hasAttachments: false,
        hasLinks: false,
        hasEmbeds: false,
        pinnedOnly: false,
        includeSystemMessages: false,
        onlyMine: false,
        onlyDeletable: false,
        afterDate: "",
        beforeDate: "",
    };
}

/**
 * Applies Discrub-style instant client-side refinement filters without API calls.
 */
export function filterMessages(
    messages: ManagedMessage[],
    filters: ClientFilters,
    context: FilterContext
): FilterResult {
    let compiledRegex: RegExp | null = null;
    let needle = filters.text.trim();

    if (needle) {
        if (filters.isRegex) {
            try {
                compiledRegex = new RegExp(needle, filters.caseSensitive ? "" : "i");
            } catch (err: any) {
                return { filtered: [], regexError: err?.message ?? "Invalid regular expression" };
            }
        } else {
            if (filters.normalizeUnicode) needle = normalizeUnicode(needle);
            if (!filters.caseSensitive) needle = needle.toLowerCase();
        }
    }

    let minTimestamp: number | null = null;
    let maxTimestamp: number | null = null;
    if (filters.afterDate) {
        const parsed = Date.parse(filters.afterDate);
        if (Number.isFinite(parsed)) minTimestamp = parsed;
    }
    if (filters.beforeDate) {
        const parsed = Date.parse(filters.beforeDate);
        if (Number.isFinite(parsed)) maxTimestamp = parsed;
    }

    const filtered: ManagedMessage[] = [];
    for (const msg of messages) {
        if (!filters.includeSystemMessages && isSystemMessage(msg)) continue;
        if (filters.onlyMine && msg.authorId !== context.currentUserId) continue;
        if (filters.authorId && msg.authorId !== filters.authorId) continue;
        if (filters.channelId && msg.channelId !== filters.channelId) continue;
        if (filters.hasAttachments && msg.attachments.length === 0) continue;
        if (filters.hasEmbeds && msg.embeds.length === 0) continue;
        if (filters.pinnedOnly && !msg.pinned) continue;

        if (filters.hasLinks) {
            const hasLinkInEmbed = msg.embeds.some(e => Boolean(e.url));
            if (!URL_REGEX.test(msg.content) && !hasLinkInEmbed) continue;
        }

        if (minTimestamp !== null || maxTimestamp !== null) {
            const ts = Date.parse(msg.timestamp);
            if (Number.isFinite(ts)) {
                if (minTimestamp !== null && ts < minTimestamp) continue;
                if (maxTimestamp !== null && ts > maxTimestamp) continue;
            }
        }

        if (filters.onlyDeletable) {
            const canManage = context.canManageInChannel?.(msg.channelId) ?? false;
            const isDm = context.isDmChannel?.(msg.channelId) ?? false;
            if (!isMessageDeletable(msg, context.currentUserId, canManage, isDm).ok) continue;
        }

        if (needle) {
            const searchableParts = [
                msg.content,
                msg.authorUsername,
                msg.authorDisplayName ?? "",
                ...msg.attachments.map(a => a.filename),
                ...msg.embeds.map(e => `${e.title ?? ""} ${e.description ?? ""}`),
            ].join(" ");

            const haystackRaw = filters.normalizeUnicode && !filters.isRegex
                ? normalizeUnicode(searchableParts)
                : searchableParts;

            if (compiledRegex) {
                if (!compiledRegex.test(haystackRaw)) continue;
            } else {
                const haystack = filters.caseSensitive ? haystackRaw : haystackRaw.toLowerCase();
                if (!haystack.includes(needle)) continue;
            }
        }

        filtered.push(msg);
    }

    return { filtered };
}

/**
 * Checks if a message satisfies server-like filter rules when scanning channel history directly.
 */
export function matchesDirectScanFilters(
    msg: ManagedMessage,
    opts: {
        authorId?: string;
        query?: string;
        afterDate?: string;
        beforeDate?: string;
        hasTypes?: string[];
        pinnedOnly?: boolean | null;
    }
): boolean {
    if (opts.authorId && msg.authorId !== opts.authorId) return false;
    if (opts.pinnedOnly !== null && opts.pinnedOnly !== undefined && msg.pinned !== opts.pinnedOnly) {
        return false;
    }

    if (opts.afterDate) {
        const minSnow = BigInt(dateToSnowflake(opts.afterDate));
        if (BigInt(msg.id) < minSnow) return false;
    }
    if (opts.beforeDate) {
        const maxSnow = BigInt(dateToSnowflake(opts.beforeDate));
        if (BigInt(msg.id) > maxSnow) return false;
    }

    if (opts.query?.trim()) {
        const q = normalizeUnicode(opts.query.trim()).toLowerCase();
        const haystack = normalizeUnicode(
            `${msg.content} ${msg.attachments.map(a => a.filename).join(" ")}`
        ).toLowerCase();
        if (!haystack.includes(q)) return false;
    }

    if (opts.hasTypes && opts.hasTypes.length > 0) {
        const hasMatch = opts.hasTypes.every(t => {
            switch (t) {
                case "link":
                    return URL_REGEX.test(msg.content) || msg.embeds.some(e => Boolean(e.url));
                case "embed":
                    return msg.embeds.length > 0;
                case "file":
                    return msg.attachments.length > 0;
                case "image":
                    return msg.attachments.some(a =>
                        a.contentType?.startsWith("image/")
                        || /\.(png|jpe?g|gif|webp|avif)$/i.test(a.filename)
                    );
                case "video":
                    return msg.attachments.some(a =>
                        a.contentType?.startsWith("video/")
                        || /\.(mp4|webm|mov|mkv)$/i.test(a.filename)
                    );
                case "sound":
                    return msg.attachments.some(a =>
                        a.contentType?.startsWith("audio/")
                        || /\.(mp3|ogg|wav|flac|m4a)$/i.test(a.filename)
                    );
                case "sticker":
                    return msg.stickerCount > 0;
                default:
                    return true;
            }
        });
        if (!hasMatch) return false;
    }

    return true;
}

/**
 * Computes the next content string for bulk editing a message, enforcing Discord's
 * 2000-character limit and validating regex replacements.
 */
export function computeBulkEditContent(
    original: string,
    config: BulkEditConfig
): { nextContent: string; changed: boolean; error?: string; } {
    let nextContent = original;

    switch (config.mode) {
        case "replace_all": {
            nextContent = config.newContent;
            break;
        }
        case "find_replace": {
            if (!config.findText) {
                return { nextContent: original, changed: false, error: "Find pattern is empty" };
            }
            if (config.useRegex) {
                try {
                    const flags = config.caseSensitive ? "g" : "gi";
                    const regex = new RegExp(config.findText, flags);
                    nextContent = original.replace(regex, config.replaceText);
                } catch (err: any) {
                    return { nextContent: original, changed: false, error: err?.message ?? "Invalid regex" };
                }
            } else if (config.caseSensitive) {
                nextContent = original.split(config.findText).join(config.replaceText);
            } else {
                const escaped = config.findText.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
                nextContent = original.replace(new RegExp(escaped, "gi"), config.replaceText);
            }
            break;
        }
        case "prefix_suffix": {
            nextContent = `${config.prefix}${original}${config.suffix}`;
            break;
        }
        case "redact": {
            const char = (config.redactChar || "█").slice(0, 2) || "█";
            nextContent = original.replace(/[^\s]/g, char);
            break;
        }
    }

    if (nextContent.length > DISCORD_MAX_MESSAGE_LENGTH) {
        return {
            nextContent,
            changed: false,
            error: `Result exceeds ${DISCORD_MAX_MESSAGE_LENGTH} chars (${nextContent.length})`,
        };
    }

    return {
        nextContent,
        changed: nextContent !== original,
    };
}
