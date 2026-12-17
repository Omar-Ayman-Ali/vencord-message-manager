import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { ManagedMessage } from "../messageManager/types";
import { computeAnalytics } from "../messageManager/utils/analytics";

describe("analytics", () => {
    it("computes counts, histograms, top authors/channels, and excludes stopwords", () => {
        const messages: ManagedMessage[] = [
            {
                id: "1",
                channelId: "c1",
                channelName: "general",
                authorId: "u1",
                authorUsername: "alice",
                content: "Building Vencord plugin for messages with TypeScript",
                timestamp: "2026-03-10T14:00:00.000Z",
                editedTimestamp: "2026-03-10T14:01:00.000Z",
                type: 0,
                pinned: true,
                attachments: [{ id: "a1", filename: "a.png", url: "https://x/a.png", size: 2048 }],
                embeds: [],
                reactions: [{ emojiName: "👍", count: 4 }],
                mentionIds: ["u2"],
                mentionRoles: [],
                mentionEveryone: false,
                stickerCount: 0,
                source: "api",
            },
            {
                id: "2",
                channelId: "c1",
                channelName: "general",
                authorId: "u1",
                authorUsername: "alice",
                content: "Vencord plugin testing continues today",
                timestamp: "2026-03-10T14:30:00.000Z",
                editedTimestamp: null,
                type: 0,
                pinned: false,
                attachments: [],
                embeds: [],
                reactions: [],
                mentionIds: [],
                mentionRoles: [],
                mentionEveryone: false,
                stickerCount: 0,
                source: "api",
            },
            {
                id: "3",
                channelId: "c2",
                channelName: "dev",
                authorId: "u2",
                authorUsername: "bob",
                content: "Testing message deletion safety",
                timestamp: "2026-04-01T02:00:00.000Z",
                editedTimestamp: null,
                type: 0,
                pinned: false,
                attachments: [],
                embeds: [],
                reactions: [],
                mentionIds: ["u2"],
                mentionRoles: [],
                mentionEveryone: false,
                stickerCount: 0,
                source: "api",
            },
        ];

        const summary = computeAnalytics(messages);
        assert.equal(summary.totalMessages, 3);
        assert.equal(summary.uniqueAuthors, 2);
        assert.equal(summary.uniqueChannels, 2);
        assert.equal(summary.attachmentCount, 1);
        assert.equal(summary.totalAttachmentBytes, 2048);
        assert.equal(summary.reactionCount, 4);
        assert.equal(summary.editedCount, 1);
        assert.equal(summary.pinnedCount, 1);

        assert.equal(summary.topAuthors[0].label, "alice");
        assert.equal(summary.topAuthors[0].count, 2);
        assert.equal(summary.topChannels[0].label, "#general");
        assert.equal(summary.hourlyActivity[14], 2);
        assert.equal(summary.hourlyActivity[2], 1);
        assert.equal(summary.monthlyActivity.length, 2);
        assert.equal(summary.topMentions[0].key, "u2");
        assert.equal(summary.topMentions[0].count, 2);
        assert.ok(summary.topWords.some(w => w.label === "vencord" && w.count === 2));
        assert.equal(summary.topWords.some(w => w.label === "the" || w.label === "with"), false);
    });
});
