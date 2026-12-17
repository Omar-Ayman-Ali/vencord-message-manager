/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import type { ChannelChoice, DmDiscoveryDepth, DmDiscoverySource } from "../types";
import { dateToSnowflake, DISCORD_EPOCH, isValidSnowflake, snowflakeToTimestamp } from "./snowflake";

export const SEARCH_TAB_NAMES = ["messages", "links", "media", "files", "pins"] as const;
export type SearchTabName = typeof SEARCH_TAB_NAMES[number];
export type SearchTabProbeStrategy = "unfiltered" | "self_author" | "keyword_fallback";

export interface TimeWindow {
    startMs: number;
    endMs: number;
    depth: number;
}

export interface SearchTabExtraction {
    channels: ChannelChoice[];
    messageCount: number;
    totalResults: number;
    oldestMessageMs: number | null;
}

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const MINUTE_MS = 60_000;

export function getDepthLimits(depth: DmDiscoveryDepth): {
    minWindowMs: number;
    maxRequests: number;
    label: string;
} {
    switch (depth) {
        case "exhaustive":
            return {
                minWindowMs: MINUTE_MS,
                maxRequests: 5000,
                label: "Exhaustive Scan",
            };
        case "deep":
            return {
                minWindowMs: 6 * HOUR_MS,
                maxRequests: 600,
                label: "Deep Scan",
            };
        case "fast":
        default:
            return {
                minWindowMs: 3 * DAY_MS,
                maxRequests: 120,
                label: "Fast Sweep",
            };
    }
}

export function isPlaceholderChannelName(name: string, channelId: string): boolean {
    const trimmed = name.trim();
    if (!trimmed) return true;
    if (trimmed === channelId) return true;
    if (trimmed === "Unknown Channel") return true;
    if (trimmed === `DM (${channelId})`) return true;
    if (trimmed === `Group DM (${channelId})`) return true;
    if (trimmed === `Channel ${channelId}`) return true;
    return false;
}

function pickUserDisplayName(user: any): string {
    if (!user || typeof user !== "object") return "";
    const global = user.global_name ?? user.globalName;
    const uname = user.username;
    return String(global || uname || "").trim();
}

export function formatRawDmChannelName(
    rawChannel: any,
    currentUserId?: string
): { name: string; isGroupDm: boolean; recipientId?: string; } {
    const id = String(rawChannel?.id ?? "");
    const isGroupDm = rawChannel?.type === 3 || rawChannel?.type === "GROUP_DM";
    const recipients: any[] = Array.isArray(rawChannel?.recipients)
        ? rawChannel.recipients
        : Array.isArray(rawChannel?.rawRecipients)
            ? rawChannel.rawRecipients
            : [];

    if (isGroupDm) {
        const rawName = String(rawChannel?.name ?? "").trim();
        if (rawName) {
            return { name: rawName.startsWith("Group:") ? rawName : `Group: ${rawName}`, isGroupDm: true };
        }
        const otherRecipients = currentUserId
            ? recipients.filter(r => String(r?.id ?? "") !== currentUserId)
            : recipients;
        const pool = otherRecipients.length > 0 ? otherRecipients : recipients;
        const names = pool.map(pickUserDisplayName).filter(Boolean).slice(0, 3);
        return {
            name: names.length > 0 ? `Group: ${names.join(", ")}` : `Group DM (${id})`,
            isGroupDm: true,
        };
    }

    const otherRecipient = (currentUserId
        ? recipients.find(r => String(r?.id ?? "") !== currentUserId)
        : undefined) ?? recipients[0];

    const fallbackRecipientId = Array.isArray(rawChannel?.recipient_ids)
        ? rawChannel.recipient_ids.find((uid: any) => String(uid) !== currentUserId) ?? rawChannel.recipient_ids[0]
        : undefined;

    const recipientId = otherRecipient?.id
        ? String(otherRecipient.id)
        : fallbackRecipientId
            ? String(fallbackRecipientId)
            : undefined;

    const label = pickUserDisplayName(otherRecipient);
    if (label) {
        return { name: `DM: ${label}`, isGroupDm: false, recipientId };
    }

    const rawName = String(rawChannel?.name ?? "").trim();
    if (rawName && !isPlaceholderChannelName(rawName, id)) {
        return {
            name: rawName.startsWith("DM:") ? rawName : `DM: ${rawName}`,
            isGroupDm: false,
            recipientId,
        };
    }

    return {
        name: `DM (${id})`,
        isGroupDm: false,
        recipientId,
    };
}

export function mergeChannelChoices(
    existing: ChannelChoice[],
    incoming: ChannelChoice[]
): { merged: ChannelChoice[]; addedCount: number; updatedCount: number; } {
    const byId = new Map<string, ChannelChoice>();
    for (const ch of existing) {
        if (!ch?.id) continue;
        byId.set(ch.id, { ...ch });
    }

    let addedCount = 0;
    let updatedCount = 0;

    for (const item of incoming) {
        if (!item?.id) continue;
        const prev = byId.get(item.id);
        if (!prev) {
            byId.set(item.id, { ...item });
            addedCount++;
            continue;
        }

        let changed = false;
        const prevPlaceholder = isPlaceholderChannelName(prev.name, prev.id);
        const nextPlaceholder = isPlaceholderChannelName(item.name, item.id);
        let nextName = prev.name;

        if (prevPlaceholder && !nextPlaceholder) {
            nextName = item.name;
            changed = true;
        } else if (!prev.name && item.name) {
            nextName = item.name;
            changed = true;
        }

        const nextRecipientId = prev.recipientId || item.recipientId;
        if (nextRecipientId !== prev.recipientId) changed = true;

        const nextIsGroupDm = prev.isGroupDm || item.isGroupDm;
        if (nextIsGroupDm !== prev.isGroupDm) changed = true;

        const nextSource: DmDiscoverySource | undefined = prev.discoverySource ?? item.discoverySource;

        if (changed) {
            updatedCount++;
            byId.set(item.id, {
                ...prev,
                name: nextName,
                recipientId: nextRecipientId,
                isGroupDm: nextIsGroupDm,
                discoverySource: nextSource,
            });
        }
    }

    return {
        merged: Array.from(byId.values()),
        addedCount,
        updatedCount,
    };
}

export function buildInitialTimelineWindows(
    accountCreatedMs: number,
    nowMs: number,
    maxInitialWindows = 160
): TimeWindow[] {
    const epochMs = Number(DISCORD_EPOCH);
    const startBound = Math.max(epochMs, Math.floor(Number.isFinite(accountCreatedMs) ? accountCreatedMs : epochMs));
    const endBound = Math.max(startBound + 1, Math.floor(Number.isFinite(nowMs) ? nowMs : Date.now()));
    const span = endBound - startBound;
    const totalMs = span + 1;
    const cap = Math.max(1, Math.floor(maxInitialWindows));

    const twoYearsMs = 2 * 365 * DAY_MS;
    let windowMs = span <= twoYearsMs ? 14 * DAY_MS : 30 * DAY_MS;
    if (Math.ceil(totalMs / windowMs) > cap) {
        windowMs = Math.ceil(totalMs / cap);
    }

    const windows: TimeWindow[] = [];
    let cursor = startBound;
    while (cursor <= endBound) {
        const winEnd = Math.min(endBound, cursor + windowMs - 1);
        windows.push({
            startMs: cursor,
            endMs: winEnd,
            depth: 0,
        });
        if (winEnd >= endBound) break;
        cursor = winEnd + 1;
    }

    windows.reverse();
    return windows;
}

export function splitUncoveredWindow(
    window: TimeWindow,
    oldestReturnedMs: number | null,
    minWindowMs: number
): TimeWindow[] {
    const upperBound = oldestReturnedMs !== null
        ? Math.min(window.endMs - 1, Math.floor(oldestReturnedMs) - 1)
        : window.endMs;

    const remainingSpan = upperBound - window.startMs;
    if (remainingSpan <= minWindowMs) {
        return [];
    }

    const nextDepth = window.depth + 1;
    if (remainingSpan <= minWindowMs * 2) {
        return [{
            startMs: window.startMs,
            endMs: upperBound,
            depth: nextDepth,
        }];
    }

    const mid = Math.floor((window.startMs + upperBound) / 2);
    return [
        {
            startMs: mid + 1,
            endMs: upperBound,
            depth: nextDepth,
        },
        {
            startMs: window.startMs,
            endMs: mid,
            depth: nextDepth,
        },
    ];
}

const KEYWORD_FALLBACK_FILTERS: Array<Record<string, any>> = [
    { content: "i" },
    { has: ["link"] },
    { has: ["image", "video", "sound"] },
    { has: ["file", "embed", "sticker"] },
    { content: "ok" },
];

export function buildSearchTabsRequestBody(
    windows: TimeWindow[],
    strategy: SearchTabProbeStrategy,
    currentUserId?: string
): Record<string, any> {
    const tabs: Record<string, Record<string, any>> = {};
    const slice = windows.slice(0, SEARCH_TAB_NAMES.length);

    for (let i = 0; i < slice.length; i++) {
        const w = slice[i];
        const tabName = SEARCH_TAB_NAMES[i];
        const minMs = Math.max(Number(DISCORD_EPOCH), Math.floor(w.startMs));
        const maxMs = Math.max(minMs, Math.floor(w.endMs));

        const tabQuery: Record<string, any> = {
            min_id: dateToSnowflake(minMs),
            max_id: dateToSnowflake(maxMs),
            sort_by: "timestamp",
            sort_order: "desc",
            limit: 25,
        };

        if (strategy === "self_author" && currentUserId) {
            tabQuery.author_id = [currentUserId];
        } else if (strategy === "keyword_fallback") {
            Object.assign(tabQuery, KEYWORD_FALLBACK_FILTERS[i] ?? { content: "a" });
        }

        tabs[tabName] = tabQuery;
    }

    return {
        tabs,
        track_exact_total_hits: false,
    };
}

function getMessageTimestampMs(msg: any): number | null {
    const idStr = msg?.id ? String(msg.id) : "";
    if (/^\d{15,21}$/.test(idStr)) {
        try {
            return snowflakeToTimestamp(idStr);
        } catch {
            // Fall through to ISO timestamp
        }
    }
    if (typeof msg?.timestamp === "string") {
        const parsed = Date.parse(msg.timestamp);
        if (Number.isFinite(parsed)) return parsed;
    }
    return null;
}

export function extractChannelsFromSearchTabResult(
    tabData: any,
    currentUserId?: string
): SearchTabExtraction {
    const channelMap = new Map<string, ChannelChoice>();

    const rawChannels: any[] = Array.isArray(tabData?.channels) ? tabData.channels : [];
    for (const rawCh of rawChannels) {
        if (!rawCh?.id || rawCh?.guild_id) continue;
        const isPrivate = rawCh.type === 1 || rawCh.type === 3 || rawCh.type === "DM" || rawCh.type === "GROUP_DM";
        if (!isPrivate) continue;

        const id = String(rawCh.id);
        const formatted = formatRawDmChannelName(rawCh, currentUserId);
        channelMap.set(id, {
            id,
            name: formatted.name,
            isDm: true,
            isGroupDm: formatted.isGroupDm,
            isThread: false,
            recipientId: formatted.recipientId,
            discoverySource: "search",
        });
    }

    const rawMessageGroups: any[] = Array.isArray(tabData?.messages) ? tabData.messages : [];
    let messageCount = 0;
    let oldestMessageMs: number | null = null;

    for (const entry of rawMessageGroups) {
        const group = Array.isArray(entry) ? entry : [entry];
        for (const msg of group) {
            if (!msg || typeof msg !== "object") continue;
            messageCount++;

            const msgTs = getMessageTimestampMs(msg);
            if (msgTs !== null && (oldestMessageMs === null || msgTs < oldestMessageMs)) {
                oldestMessageMs = msgTs;
            }

            const chId = msg.channel_id ? String(msg.channel_id) : "";
            if (!chId) continue;

            const { author } = msg;
            const authorId = author?.id ? String(author.id) : "";
            const authorLabel = pickUserDisplayName(author);

            const existing = channelMap.get(chId);
            if (!existing) {
                const isOtherAuthor = Boolean(authorId && authorId !== currentUserId);
                channelMap.set(chId, {
                    id: chId,
                    name: isOtherAuthor && authorLabel ? `DM: ${authorLabel}` : `DM (${chId})`,
                    isDm: true,
                    isGroupDm: false,
                    isThread: false,
                    recipientId: isOtherAuthor ? authorId : undefined,
                    discoverySource: "search",
                });
            } else if (
                !existing.isGroupDm
                && isPlaceholderChannelName(existing.name, chId)
                && authorId
                && authorId !== currentUserId
            ) {
                existing.name = authorLabel ? `DM: ${authorLabel}` : existing.name;
                existing.recipientId = existing.recipientId || authorId;
            }
        }
    }

    const totalResults = Number.isFinite(Number(tabData?.total_results))
        ? Number(tabData.total_results)
        : messageCount;

    return {
        channels: Array.from(channelMap.values()),
        messageCount,
        totalResults,
        oldestMessageMs,
    };
}

export function parseBulkDiscordIds(input: string): string[] {
    const tokens = input.split(/[\s,;]+/).map(t => t.trim()).filter(Boolean);
    const seen = new Set<string>();
    const result: string[] = [];

    for (const token of tokens) {
        let candidate: string | null = null;
        if (isValidSnowflake(token)) {
            candidate = token;
        } else {
            const mentionMatch = token.match(/^<(?:@!?|#)(\d{17,20})>$/);
            if (mentionMatch) {
                candidate = mentionMatch[1];
            }
        }
        if (candidate && !seen.has(candidate)) {
            seen.add(candidate);
            result.push(candidate);
        }
    }

    return result;
}

export function isCaptchaOrAuthBlockError(err: any): boolean {
    if (!err || typeof err !== "object") return false;
    const status = Number(err.status ?? err.statusCode ?? 0);
    const code = Number(err.body?.code ?? err.code ?? 0);
    const captchaKey = err.body?.captcha_key ?? err.captcha_key;
    if (Array.isArray(captchaKey) && captchaKey.length > 0) return true;
    if (typeof captchaKey === "string" && captchaKey.length > 0) return true;
    if (status === 401 || code === 40002) return true;
    return false;
}
