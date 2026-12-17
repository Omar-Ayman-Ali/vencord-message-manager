import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { JobProgress, ManagedMessage, TargetScope } from "../messageManager/types";
import {
    createJobStateStore,
    formatJobHeadline,
    getTabForJobKind,
    isJobPhaseActive,
} from "../messageManager/utils/jobState";
import { DEFAULT_RATE_LIMIT_CONFIG } from "../messageManager/utils/rateLimiter";

function makeMessage(id: string, channelId = "chan_1", content = "hello"): ManagedMessage {
    return {
        id,
        channelId,
        channelName: "general",
        authorId: "user_1",
        authorUsername: "alice",
        content,
        timestamp: "2026-12-16T12:00:00.000Z",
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
    };
}

function makeProgress(kind: JobProgress["kind"], phase: JobProgress["phase"], processed = 3, total = 10): JobProgress {
    return {
        kind,
        phase,
        total,
        processed,
        succeeded: processed,
        skipped: 0,
        failed: 0,
        rateLimitHits: 0,
        waitRemainingMs: 0,
        restRemainingSec: 0,
        startedAt: 1000,
        etaMs: 5000,
    };
}

describe("JobStateStore & helpers", () => {
    it("maps phases, tabs, and headlines accurately", () => {
        assert.equal(isJobPhaseActive("running"), true);
        assert.equal(isJobPhaseActive("paused"), true);
        assert.equal(isJobPhaseActive("rate_limited"), true);
        assert.equal(isJobPhaseActive("resting"), true);
        assert.equal(isJobPhaseActive("completed"), false);
        assert.equal(isJobPhaseActive("cancelled"), false);
        assert.equal(isJobPhaseActive("error"), false);
        assert.equal(isJobPhaseActive("idle"), false);
        assert.equal(isJobPhaseActive(null), false);

        assert.equal(getTabForJobKind("fetch"), "messages");
        assert.equal(getTabForJobKind("purge"), "purge");
        assert.equal(getTabForJobKind("bulk_edit"), "tools");
        assert.equal(getTabForJobKind("export"), "all_dms");
        assert.equal(getTabForJobKind("discover_dms"), "all_dms");

        const p = makeProgress("purge", "running");
        assert.equal(formatJobHeadline("purge", p, "@alice"), "Deleting • @alice");
        assert.equal(formatJobHeadline("fetch", makeProgress("fetch", "running"), "#general"), "Loading • #general");
        assert.equal(formatJobHeadline("bulk_edit", makeProgress("bulk_edit", "running"), "@alice"), "Editing • @alice");
        assert.equal(formatJobHeadline("export", makeProgress("export", "running"), "10 chat(s)"), "Exporting DMs");
        assert.equal(formatJobHeadline("discover_dms", makeProgress("discover_dms", "running"), "Fast Sweep"), "Finding Closed DMs");
    });

    it("preserves active job state across modal close and reopen cycles", () => {
        const store = createJobStateStore(DEFAULT_RATE_LIMIT_CONFIG);
        const scope: TargetScope = {
            mode: "dm",
            channelIds: ["dm_1"],
            channelNames: { dm_1: "@alice" },
        };

        let notifications = 0;
        const unsub = store.subscribe(() => {
            notifications++;
        });

        store.setModalOpen(true);
        store.beginJob("Mass Delete", "@alice", { clearLogs: true, scope });
        store.setMessages([makeMessage("1", "dm_1"), makeMessage("2", "dm_1")]);
        store.setSelectedIds(new Set(["1", "2"]));
        store.setProgress(makeProgress("purge", "running", 1, 2));

        assert.equal(store.isActive(), true);
        assert.equal(store.getSnapshot().modalOpen, true);

        // Close modal while job continues running
        store.setModalOpen(false);
        assert.equal(store.getSnapshot().modalOpen, false);
        assert.equal(store.isActive(), true);
        assert.equal(store.getSnapshot().activeJob?.processed, 1);

        // Live delete/edit updates while modal is closed
        store.removeDeletedMessage("1");
        assert.deepEqual(store.getSnapshot().messages.map(m => m.id), ["2"]);
        assert.equal(store.getSnapshot().selectedIds.has("1"), false);
        assert.equal(store.getSnapshot().selectedIds.has("2"), true);

        store.applyEditedMessage("2", "updated", "2026-12-16T12:05:00.000Z");
        assert.equal(store.getSnapshot().messages[0].content, "updated");
        assert.equal(store.getSnapshot().messages[0].editedTimestamp, "2026-12-16T12:05:00.000Z");

        // Reopen modal
        store.setModalOpen(true);
        assert.equal(store.getSnapshot().modalOpen, true);
        assert.equal(store.isActive(), true);
        assert.equal(store.getSnapshot().loadedScope?.channelIds[0], "dm_1");
        assert.ok(notifications > 0);
        unsub();
    });

    it("caps log buffer when exceeding 300 entries", () => {
        const store = createJobStateStore(DEFAULT_RATE_LIMIT_CONFIG);
        for (let i = 0; i < 305; i++) {
            store.appendLog({
                id: `log_${i}`,
                timestamp: 1000 + i,
                level: "info",
                message: `Entry ${i}`,
            });
        }
        const logs = store.getSnapshot().logs;
        assert.ok(logs.length <= 205);
        assert.equal(logs[logs.length - 1].id, "log_304");
        store.clearLogs();
        assert.equal(store.getSnapshot().logs.length, 0);
    });

    it("protects active or matching scopes while clearing stale messages on idle scope change", () => {
        const store = createJobStateStore(DEFAULT_RATE_LIMIT_CONFIG);
        const scopeA: TargetScope = {
            mode: "current_channel",
            guildId: "g_1",
            channelIds: ["c_1"],
            channelNames: { c_1: "#general" },
        };
        const scopeB: TargetScope = {
            mode: "dm",
            channelIds: ["dm_2"],
            channelNames: { dm_2: "@bob" },
        };

        store.beginJob("Loading", "#general", { scope: scopeA });
        store.setMessages([makeMessage("10", "c_1")]);
        store.setProgress(makeProgress("fetch", "running", 1, 1));

        // While active, changing modal scope must NOT wipe messages or switch scope
        assert.equal(store.resetIdleScopeIfDifferent(scopeB, "@bob"), false);
        assert.equal(store.getSnapshot().messages.length, 1);
        assert.equal(store.getSnapshot().loadedScope?.channelIds[0], "c_1");

        // Mark job completed -> same scope preserves messages
        store.setProgress(makeProgress("fetch", "completed", 1, 1));
        assert.equal(store.resetIdleScopeIfDifferent({ ...scopeA }, "#general"), false);
        assert.equal(store.getSnapshot().messages.length, 1);

        // Idle + different scope clears stale messages
        assert.equal(store.resetIdleScopeIfDifferent(scopeB, "@bob"), true);
        assert.equal(store.getSnapshot().messages.length, 0);
        assert.equal(store.getSnapshot().loadedScope?.channelIds[0], "dm_2");
        assert.equal(store.getSnapshot().loadedScopeLabel, "@bob");
    });

    it("manages pill collapse, dismissal, and automatic un-dismiss on new job", () => {
        const store = createJobStateStore(DEFAULT_RATE_LIMIT_CONFIG);
        assert.equal(store.getSnapshot().pillCollapsed, false);
        store.togglePillCollapsed();
        assert.equal(store.getSnapshot().pillCollapsed, true);

        store.dismissPill();
        assert.equal(store.getSnapshot().pillDismissed, true);

        store.beginJob("Mass Delete", "@alice");
        assert.equal(store.getSnapshot().pillDismissed, false);
    });

    it("stores and merges discovered closed DMs cleanly", () => {
        const store = createJobStateStore(DEFAULT_RATE_LIMIT_CONFIG);
        store.setDiscoveredDms([
            { id: "dm_1", name: "DM (dm_1)", isDm: true, isGroupDm: false, isThread: false, discoverySource: "open" },
        ]);
        const merge1 = store.mergeDiscoveredDms([
            { id: "dm_1", name: "DM: Alice", isDm: true, isGroupDm: false, isThread: false, recipientId: "u_1", discoverySource: "search" },
            { id: "dm_2", name: "DM: Bob", isDm: true, isGroupDm: false, isThread: false, discoverySource: "data_package" },
        ]);
        assert.equal(merge1.addedCount, 1);
        assert.equal(merge1.totalCount, 2);
        assert.equal(store.getSnapshot().discoveredDms[0].name, "DM: Alice");

        store.setLastDiscoverySummary("Found 2 DMs");
        assert.equal(store.getSnapshot().lastDiscoverySummary, "Found 2 DMs");
    });
});
