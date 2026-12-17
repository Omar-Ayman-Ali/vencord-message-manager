/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import type { AnalyticsSummary, CountStat, ManagedMessage } from "../types";

const STOPWORDS = new Set([
    "the", "and", "for", "are", "but", "not", "you", "all", "can", "had", "her", "was",
    "one", "our", "out", "day", "get", "has", "him", "his", "how", "man", "new", "now",
    "old", "see", "two", "way", "who", "boy", "did", "its", "let", "put", "say", "she",
    "too", "use", "that", "with", "have", "this", "will", "your", "from", "they", "know",
    "want", "been", "good", "much", "some", "time", "very", "when", "come", "here", "just",
    "like", "long", "make", "many", "more", "only", "over", "such", "take", "than", "them",
    "well", "were", "what", "about", "there", "their", "which", "would", "could", "should",
    "these", "those", "being", "where", "after", "first", "never", "other", "still", "think",
    "https", "http", "www", "com", "discord", "tenor",
]);

function sortStatsDesc(map: Map<string, CountStat>, limit = 15): CountStat[] {
    return Array.from(map.values())
        .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
        .slice(0, limit);
}

/**
 * Computes message, author, channel, temporal, and vocabulary analytics for loaded messages.
 */
export function computeAnalytics(messages: ManagedMessage[]): AnalyticsSummary {
    const authors = new Map<string, CountStat>();
    const channels = new Map<string, CountStat>();
    const months = new Map<string, CountStat>();
    const words = new Map<string, CountStat>();
    const mentions = new Map<string, CountStat>();

    const hourlyActivity = Array<number>(24).fill(0);
    const weekdayActivity = Array<number>(7).fill(0);

    let totalWords = 0;
    let totalCharacters = 0;
    let attachmentCount = 0;
    let totalAttachmentBytes = 0;
    let embedCount = 0;
    let reactionCount = 0;
    let editedCount = 0;
    let pinnedCount = 0;
    let earliestMs = Infinity;
    let latestMs = -Infinity;
    let earliestTimestamp: string | null = null;
    let latestTimestamp: string | null = null;

    for (const msg of messages) {
        const content = msg.content || "";
        totalCharacters += content.length;

        const tokens = content
            .toLowerCase()
            .replace(/<[@#][!&]?\d+>/g, " ")
            .replace(/https?:\/\/\S+/g, " ")
            .split(/[^a-z0-9_'-]+/i)
            .filter(Boolean);

        totalWords += tokens.length;

        for (const token of tokens) {
            if (token.length < 3 || STOPWORDS.has(token) || /^\d+$/.test(token)) continue;
            const prev = words.get(token);
            if (prev) prev.count++;
            else words.set(token, { key: token, label: token, count: 1 });
        }

        for (const mentionedId of msg.mentionIds) {
            const prev = mentions.get(mentionedId);
            if (prev) prev.count++;
            else mentions.set(mentionedId, { key: mentionedId, label: `<@${mentionedId}>`, count: 1 });
        }

        const authorLabel = msg.authorDisplayName || msg.authorUsername || msg.authorId;
        const authorEntry = authors.get(msg.authorId);
        if (authorEntry) {
            authorEntry.count++;
            authorEntry.extra = (authorEntry.extra ?? 0) + tokens.length;
        } else {
            authors.set(msg.authorId, {
                key: msg.authorId,
                label: authorLabel,
                count: 1,
                extra: tokens.length,
            });
        }

        const channelLabel = msg.channelName ? `#${msg.channelName}` : msg.channelId;
        const channelEntry = channels.get(msg.channelId);
        if (channelEntry) {
            channelEntry.count++;
        } else {
            channels.set(msg.channelId, {
                key: msg.channelId,
                label: channelLabel,
                count: 1,
            });
        }

        attachmentCount += msg.attachments.length;
        for (const att of msg.attachments) {
            totalAttachmentBytes += att.size || 0;
        }

        embedCount += msg.embeds.length;
        for (const r of msg.reactions) {
            reactionCount += r.count || 0;
        }
        if (msg.editedTimestamp) editedCount++;
        if (msg.pinned) pinnedCount++;

        const d = new Date(msg.timestamp);
        const ms = d.getTime();
        if (!Number.isNaN(ms)) {
            if (ms < earliestMs) {
                earliestMs = ms;
                earliestTimestamp = msg.timestamp;
            }
            if (ms > latestMs) {
                latestMs = ms;
                latestTimestamp = msg.timestamp;
            }

            hourlyActivity[d.getUTCHours()]++;
            weekdayActivity[d.getUTCDay()]++;

            const monthKey = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
            const monthEntry = months.get(monthKey);
            if (monthEntry) monthEntry.count++;
            else months.set(monthKey, { key: monthKey, label: monthKey, count: 1 });
        }
    }

    const monthlyActivity = Array.from(months.values()).sort((a, b) => a.key.localeCompare(b.key));

    return {
        totalMessages: messages.length,
        totalWords,
        totalCharacters,
        uniqueAuthors: authors.size,
        uniqueChannels: channels.size,
        attachmentCount,
        totalAttachmentBytes,
        embedCount,
        reactionCount,
        editedCount,
        pinnedCount,
        earliestTimestamp,
        latestTimestamp,
        topAuthors: sortStatsDesc(authors, 12),
        topChannels: sortStatsDesc(channels, 12),
        hourlyActivity,
        weekdayActivity,
        monthlyActivity,
        topWords: sortStatsDesc(words, 20),
        topMentions: sortStatsDesc(mentions, 12),
    };
}
