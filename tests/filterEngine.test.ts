import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { ManagedMessage } from "../messageManager/types";
import {
    computeBulkEditContent,
    filterMessages,
    getDefaultClientFilters,
    isMessageDeletable,
    isMessageEditable,
    normalizeUnicode,
} from "../messageManager/utils/filterEngine";

function makeMsg(overrides: Partial<ManagedMessage> = {}): ManagedMessage {
    return {
        id: "100000000000000001",
        channelId: "200000000000000001",
        channelName: "general",
        guildId: "300000000000000001",
        authorId: "user-1",
        authorUsername: "alice",
        authorDisplayName: "Alice",
        content: "hello world",
        timestamp: "2026-01-15T12:00:00.000Z",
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
        ...overrides,
    };
}

describe("filterEngine", () => {
    it("normalizes stylized mathematical Unicode, fullwidth, and diacritic text", () => {
        assert.equal(normalizeUnicode("𝐇𝐞𝐥𝐥𝐨 𝒲𝑜𝓇𝓁𝒹 ｈｉ Ⓒⓐⓕé"), "Hello World hi Cafe");
    });

    it("enforces Discord deletability and editability rules accurately", () => {
        // Own normal message
        assert.equal(isMessageDeletable(makeMsg({ authorId: "u1", type: 0 }), "u1", false, false).ok, true);
        // Reply & slash command messages
        assert.equal(isMessageDeletable(makeMsg({ authorId: "u1", type: 19 }), "u1", false, false).ok, true);
        assert.equal(isMessageDeletable(makeMsg({ authorId: "u1", type: 20 }), "u1", false, false).ok, true);
        // Someone else's message without MANAGE_MESSAGES
        assert.equal(isMessageDeletable(makeMsg({ authorId: "u2", type: 0 }), "u1", false, false).ok, false);
        // Someone else's message WITH MANAGE_MESSAGES
        assert.equal(isMessageDeletable(makeMsg({ authorId: "u2", type: 0 }), "u1", true, false).ok, true);
        // Pin system message (type 6) in DM vs Guild without Manage Messages
        assert.equal(isMessageDeletable(makeMsg({ authorId: "u1", type: 6 }), "u1", false, false).ok, false);
        assert.equal(isMessageDeletable(makeMsg({ authorId: "u1", type: 6 }), "u1", false, true).ok, true);
        // Call/join system message (type 3 or 7) never deletable
        assert.equal(isMessageDeletable(makeMsg({ authorId: "u1", type: 7 }), "u1", true, true).ok, false);

        // Editability: only own type 0 or 19
        assert.equal(isMessageEditable(makeMsg({ authorId: "u1", type: 0 }), "u1").ok, true);
        assert.equal(isMessageEditable(makeMsg({ authorId: "u1", type: 19 }), "u1").ok, true);
        assert.equal(isMessageEditable(makeMsg({ authorId: "u1", type: 20 }), "u1").ok, false);
        assert.equal(isMessageEditable(makeMsg({ authorId: "u2", type: 0 }), "u1").ok, false);
    });

    it("filters by text, regex, Unicode normalization, attachments, links, and mine", () => {
        const msgs = [
            makeMsg({ id: "1", authorId: "u1", content: "𝐒𝐞𝐜𝐫𝐞𝐭 meeting tomorrow" }),
            makeMsg({ id: "2", authorId: "u2", content: "Check https://example.com" }),
            makeMsg({
                id: "3",
                authorId: "u1",
                content: "",
                attachments: [{ id: "a1", filename: "photo.png", url: "https://cdn/photo.png", size: 100 }],
            }),
            makeMsg({ id: "4", authorId: "u1", content: "joined", type: 7 }),
        ];

        const f1 = filterMessages(
            msgs,
            { ...getDefaultClientFilters(), text: "secret meeting", normalizeUnicode: true },
            { currentUserId: "u1" }
        );
        assert.deepEqual(f1.filtered.map(m => m.id), ["1"]);

        const f2 = filterMessages(
            msgs,
            { ...getDefaultClientFilters(), hasLinks: true },
            { currentUserId: "u1" }
        );
        assert.deepEqual(f2.filtered.map(m => m.id), ["2"]);

        const f3 = filterMessages(
            msgs,
            { ...getDefaultClientFilters(), hasAttachments: true, onlyMine: true },
            { currentUserId: "u1" }
        );
        assert.deepEqual(f3.filtered.map(m => m.id), ["3"]);

        const invalidRegex = filterMessages(
            msgs,
            { ...getDefaultClientFilters(), text: "[unclosed", isRegex: true },
            { currentUserId: "u1" }
        );
        assert.ok(invalidRegex.regexError);
        assert.equal(invalidRegex.filtered.length, 0);
    });

    it("computes bulk edits across all modes and blocks >2000 character results", () => {
        assert.deepEqual(
            computeBulkEditContent("hello foo FOO", {
                mode: "find_replace",
                newContent: "",
                findText: "foo",
                replaceText: "bar",
                useRegex: false,
                caseSensitive: false,
                prefix: "",
                suffix: "",
                redactChar: "█",
            }),
            { nextContent: "hello bar bar", changed: true }
        );

        assert.deepEqual(
            computeBulkEditContent("hi there", {
                mode: "redact",
                newContent: "",
                findText: "",
                replaceText: "",
                useRegex: false,
                caseSensitive: false,
                prefix: "",
                suffix: "",
                redactChar: "█",
            }),
            { nextContent: "██ █████", changed: true }
        );

        const tooLong = computeBulkEditContent("a".repeat(1995), {
            mode: "prefix_suffix",
            newContent: "",
            findText: "",
            replaceText: "",
            useRegex: false,
            caseSensitive: false,
            prefix: "PREFIX-",
            suffix: "",
            redactChar: "█",
        });
        assert.equal(tooLong.changed, false);
        assert.ok(tooLong.error?.includes("2000"));
    });
});
