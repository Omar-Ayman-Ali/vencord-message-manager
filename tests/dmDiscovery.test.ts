import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
    buildInitialTimelineWindows,
    buildSearchTabsRequestBody,
    extractChannelsFromSearchTabResult,
    getDepthLimits,
    isCaptchaOrAuthBlockError,
    isPlaceholderChannelName,
    mergeChannelChoices,
    parseBulkDiscordIds,
    SEARCH_TAB_NAMES,
    splitUncoveredWindow,
} from "../messageManager/utils/dmDiscovery";
import { dateToSnowflake, DISCORD_EPOCH, snowflakeToTimestamp } from "../messageManager/utils/snowflake";

describe("Closed-DM discovery utilities", () => {
    it("builds newest-first contiguous timeline windows and clamps pre-epoch timestamps", () => {
        const startTooOld = Number(DISCORD_EPOCH) - 5_000_000_000;
        const end = Date.UTC(2020, 0, 1);
        const windows = buildInitialTimelineWindows(startTooOld, end, 40);

        assert.ok(windows.length > 1 && windows.length <= 40);
        // Sorted newest-first
        for (let i = 1; i < windows.length; i++) {
            assert.ok(windows[i - 1].startMs > windows[i].startMs);
            assert.equal(windows[i - 1].startMs, windows[i].endMs + 1);
        }
        // Covers clamped epoch to end completely
        assert.equal(windows[windows.length - 1].startMs, Number(DISCORD_EPOCH));
        assert.equal(windows[0].endMs, end);
    });

    it("subdivides uncovered remainder windows cleanly and respects minWindowMs", () => {
        const minMs = getDepthLimits("fast").minWindowMs; // 3 days
        const parent = {
            startMs: Date.UTC(2024, 0, 1),
            endMs: Date.UTC(2024, 0, 31),
            depth: 0,
        };
        const oldestReturned = Date.UTC(2024, 0, 21);

        const children = splitUncoveredWindow(parent, oldestReturned, minMs);
        assert.equal(children.length, 2);
        // Newest child ends strictly before oldestReturnedMs
        assert.equal(children[0].endMs, oldestReturned - 1);
        assert.equal(children[1].startMs, parent.startMs);
        assert.equal(children[0].startMs, children[1].endMs + 1);
        assert.equal(children[0].depth, 1);

        // Null oldestReturned splits full remaining span
        const nullSplit = splitUncoveredWindow(parent, null, minMs);
        assert.equal(nullSplit.length, 2);
        assert.equal(nullSplit[0].endMs, parent.endMs);

        // Stops below minWindowMs
        const tiny = {
            startMs: Date.UTC(2024, 0, 1),
            endMs: Date.UTC(2024, 0, 2),
            depth: 2,
        };
        assert.deepEqual(splitUncoveredWindow(tiny, null, minMs), []);
    });

    it("packs up to 5 windows into search/tabs body for each probe strategy", () => {
        const base = Date.UTC(2025, 0, 1);
        const windows = Array.from({ length: 7 }, (_, i) => ({
            startMs: base + i * 86_400_000,
            endMs: base + (i + 1) * 86_400_000 - 1,
            depth: 0,
        }));

        const unfiltered = buildSearchTabsRequestBody(windows, "unfiltered", "100000000000000001");
        assert.deepEqual(Object.keys(unfiltered.tabs), [...SEARCH_TAB_NAMES]);
        assert.equal(unfiltered.track_exact_total_hits, false);
        assert.equal(unfiltered.tabs.messages.author_id, undefined);
        assert.equal(unfiltered.tabs.messages.content, undefined);

        const selfAuthor = buildSearchTabsRequestBody(windows.slice(0, 2), "self_author", "100000000000000001");
        assert.deepEqual(Object.keys(selfAuthor.tabs), ["messages", "links"]);
        assert.deepEqual(selfAuthor.tabs.messages.author_id, ["100000000000000001"]);
        assert.deepEqual(selfAuthor.tabs.links.author_id, ["100000000000000001"]);

        const fallback = buildSearchTabsRequestBody(windows, "keyword_fallback", "100000000000000001");
        for (const tabName of SEARCH_TAB_NAMES) {
            const tab = fallback.tabs[tabName];
            assert.ok(tab.content || Array.isArray(tab.has), `Expected filter criterion on ${tabName}`);
        }
    });

    it("extracts DM and Group DM channels from search results while skipping guild channels", () => {
        const selfId = "100000000000000001";
        const msgOldId = dateToSnowflake(Date.UTC(2024, 5, 1));
        const msgNewId = dateToSnowflake(Date.UTC(2024, 5, 10));

        const tabData = {
            total_results: 42,
            channels: [
                {
                    id: "200000000000000001",
                    type: 1,
                    recipients: [
                        { id: selfId, username: "me" },
                        { id: "300000000000000002", username: "alice", global_name: "Alice" },
                    ],
                },
                {
                    id: "200000000000000002",
                    type: 3,
                    name: "",
                    recipients: [
                        { id: selfId, username: "me" },
                        { id: "300000000000000003", username: "bob" },
                        { id: "300000000000000004", username: "carol", global_name: "Carol" },
                    ],
                },
                {
                    id: "200000000000000003",
                    type: 0,
                    guild_id: "900000000000000001",
                    name: "general",
                },
            ],
            messages: [
                [
                    {
                        id: msgNewId,
                        channel_id: "200000000000000001",
                        author: { id: selfId, username: "me" },
                    },
                ],
                [
                    {
                        id: msgOldId,
                        channel_id: "200000000000000099",
                        author: { id: "300000000000000099", username: "stranger", global_name: "Stranger" },
                    },
                ],
            ],
        };

        const extracted = extractChannelsFromSearchTabResult(tabData, selfId);
        assert.equal(extracted.messageCount, 2);
        assert.equal(extracted.totalResults, 42);
        assert.equal(extracted.oldestMessageMs, snowflakeToTimestamp(msgOldId));

        assert.equal(extracted.channels.length, 3);
        const dm1 = extracted.channels.find(c => c.id === "200000000000000001")!;
        assert.equal(dm1.name, "DM: Alice");
        assert.equal(dm1.recipientId, "300000000000000002");
        assert.equal(dm1.isGroupDm, false);

        const grp = extracted.channels.find(c => c.id === "200000000000000002")!;
        assert.equal(grp.name, "Group: bob, Carol");
        assert.equal(grp.isGroupDm, true);

        // Fallback DM derived from message channel_id when omitted from channels[]
        const fallbackDm = extracted.channels.find(c => c.id === "200000000000000099")!;
        assert.equal(fallbackDm.name, "DM: Stranger");
        assert.equal(fallbackDm.recipientId, "300000000000000099");
    });

    it("deduplicates channels and upgrades placeholder names without downgrading", () => {
        assert.equal(isPlaceholderChannelName("DM (12345)", "12345"), true);
        assert.equal(isPlaceholderChannelName("DM: Alice", "12345"), false);

        const res = mergeChannelChoices(
            [
                { id: "c1", name: "DM (c1)", isDm: true, isGroupDm: false, isThread: false, discoverySource: "data_package" },
                { id: "c2", name: "DM: Bob", isDm: true, isGroupDm: false, isThread: false, recipientId: "u2", discoverySource: "open" },
            ],
            [
                { id: "c1", name: "DM: Alice", isDm: true, isGroupDm: false, isThread: false, recipientId: "u1", discoverySource: "search" },
                { id: "c2", name: "DM (c2)", isDm: true, isGroupDm: false, isThread: false, discoverySource: "store" },
                { id: "c3", name: "Group: Friends", isDm: true, isGroupDm: true, isThread: false, discoverySource: "read_state" },
            ]
        );

        assert.equal(res.addedCount, 1);
        assert.equal(res.updatedCount, 1);
        assert.equal(res.merged.length, 3);
        assert.equal(res.merged.find(c => c.id === "c1")?.name, "DM: Alice");
        assert.equal(res.merged.find(c => c.id === "c1")?.recipientId, "u1");
        // Never downgrades real name to placeholder
        assert.equal(res.merged.find(c => c.id === "c2")?.name, "DM: Bob");
    });

    it("parses bulk Discord IDs and detects CAPTCHA / auth blocks accurately", () => {
        const parsed = parseBulkDiscordIds(`
            123456789012345678, <@223456789012345678>
            <@!323456789012345678>; <#423456789012345678>
            123456789012345678 not_an_id 999
        `);
        assert.deepEqual(parsed, [
            "123456789012345678",
            "223456789012345678",
            "323456789012345678",
            "423456789012345678",
        ]);

        assert.equal(isCaptchaOrAuthBlockError({ status: 400, body: { captcha_key: ["captcha-required"] } }), true);
        assert.equal(isCaptchaOrAuthBlockError({ status: 401 }), true);
        assert.equal(isCaptchaOrAuthBlockError({ status: 403, body: { code: 40002 } }), true);
        assert.equal(isCaptchaOrAuthBlockError({ status: 404 }), false);
        assert.equal(isCaptchaOrAuthBlockError({ status: 429 }), false);
    });
});
