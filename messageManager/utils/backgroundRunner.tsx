/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { ConfirmModal } from "@components/ConfirmModal";
import { Span } from "@components/Span";
import { saveFile } from "@utils/web";
import { openModal, React, showToast, useEffect, useState } from "@webpack/common";

import {
    type ChannelChoice,
    discoverClosedDmChannels,
    exportAllDirectMessageChats,
    fetchAllPrivateChannels,
    fetchMessagesForScope,
    getCurrentUserInfo,
    getDirectMessageChannels,
    resolveManualDmIds,
    runMassDelete,
    runMassEdit,
} from "../api/discordApi";
import { getStoredRateLimitConfig, persistRateLimitConfig, settings } from "../settings";
import type {
    BulkEditConfig,
    DmDiscoveryDepth,
    ExportFormat,
    ExportMetadata,
    ExportOptions,
    JobProgress,
    ManagedMessage,
    MassDeleteOptions,
    RateLimitConfig,
    SearchFilters,
    TargetScope,
} from "../types";
import { getDepthLimits, mergeChannelChoices, parseBulkDiscordIds } from "./dmDiscovery";
import { exportMultiChatToSingleFile, exportToZip } from "./exporters";
import {
    createJobStateStore,
    type JobStateStore,
    type JobStoreSnapshot,
    type PartialExportBatchState,
} from "./jobState";
import { SafeRateLimiter, sanitizeRateLimitConfig } from "./rateLimiter";

export interface ExportAllDmsJobOptions {
    currentUsername?: string;
    outputMode: "single_file" | "zip";
    innerFormat: Exclude<ExportFormat, "zip">;
    htmlTheme: "dark" | "light";
    bundleMedia: boolean;
    maxMediaSizeMb: number;
    loadOnly?: boolean;
}

const MAX_CACHED_DMS = 10_000;

let storeInstance: JobStateStore | null = null;
let limiterInstance: SafeRateLimiter | null = null;
let currentAbortController: AbortController | null = null;
let openModalRefs = 0;
let hydratedUserId: string | undefined;

function getDmStorageKey(userId?: string): string {
    return `vc-mm-discovered-dms:${userId || "default"}`;
}

function loadCachedDiscoveredDms(userId?: string): ChannelChoice[] {
    try {
        if (typeof localStorage === "undefined") return [];
        const raw = localStorage.getItem(getDmStorageKey(userId));
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];
        const clean: ChannelChoice[] = [];
        for (const item of parsed) {
            if (!item || typeof item.id !== "string" || typeof item.name !== "string") continue;
            clean.push({
                id: item.id,
                name: item.name,
                isDm: true,
                isGroupDm: Boolean(item.isGroupDm),
                isThread: false,
                recipientId: typeof item.recipientId === "string" ? item.recipientId : undefined,
                discoverySource: typeof item.discoverySource === "string" ? item.discoverySource : "store",
            });
            if (clean.length >= MAX_CACHED_DMS) break;
        }
        return clean;
    } catch {
        return [];
    }
}

function saveCachedDiscoveredDms(userId: string | undefined, channels: ChannelChoice[]): void {
    try {
        if (typeof localStorage === "undefined") return;
        const capped = channels.slice(0, MAX_CACHED_DMS);
        localStorage.setItem(getDmStorageKey(userId), JSON.stringify(capped));
    } catch {
        // Ignore storage quota / restricted environment errors
    }
}

function ensureInitialized(): { store: JobStateStore; limiter: SafeRateLimiter; } {
    if (!storeInstance || !limiterInstance) {
        const cfg = getStoredRateLimitConfig();
        storeInstance = createJobStateStore(cfg);
        limiterInstance = new SafeRateLimiter(cfg);
        const userId = getCurrentUserInfo()?.id;
        hydratedUserId = userId;
        const initial = mergeChannelChoices(
            getDirectMessageChannels(),
            loadCachedDiscoveredDms(userId)
        ).merged;
        storeInstance.setDiscoveredDms(initial);
    }
    return { store: storeInstance, limiter: limiterInstance };
}

function hydrateCacheIfUserChanged(store: JobStateStore): string | undefined {
    const userId = getCurrentUserInfo()?.id;
    if (userId && userId !== hydratedUserId) {
        hydratedUserId = userId;
        store.mergeDiscoveredDms([
            ...getDirectMessageChannels(),
            ...loadCachedDiscoveredDms(userId),
        ]);
    }
    return userId;
}

function syncIdleConfig(): RateLimitConfig {
    const { store, limiter } = ensureInitialized();
    const stored = getStoredRateLimitConfig();
    if (!store.isActive()) {
        limiter.updateConfig(stored);
        store.setRateLimitConfig(stored);
    }
    return stored;
}

export function useBackgroundJobState(): JobStoreSnapshot {
    const { store } = ensureInitialized();
    const [snap, setSnap] = useState<JobStoreSnapshot>(() => store.getSnapshot());

    useEffect(() => {
        setSnap(store.getSnapshot());
        return store.subscribe(() => {
            setSnap(store.getSnapshot());
        });
    }, [store]);

    return snap;
}

export function getBackgroundJobState(): JobStoreSnapshot {
    return ensureInitialized().store.getSnapshot();
}

function createThrottledProgressEmitter(store: JobStateStore, intervalMs = 120): {
    emit: (progress: JobProgress) => void;
    flush: () => void;
} {
    let lastEmitAt = 0;
    let lastPhase: JobProgress["phase"] | null = null;
    let pending: JobProgress | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const flushNow = () => {
        if (timer) {
            clearTimeout(timer);
            timer = null;
        }
        if (pending) {
            const next = pending;
            pending = null;
            lastEmitAt = Date.now();
            lastPhase = next.phase;
            store.setProgress(next);
        }
    };

    const emit = (progress: JobProgress) => {
        const now = Date.now();
        if (progress.phase !== lastPhase || progress.phase !== "running" || now - lastEmitAt >= intervalMs) {
            pending = progress;
            flushNow();
            return;
        }
        pending = progress;
        if (!timer) {
            timer = setTimeout(flushNow, Math.max(20, intervalMs - (now - lastEmitAt)));
        }
    };

    return { emit, flush: flushNow };
}

function createBufferedMessageAppender(store: JobStateStore, intervalMs = 300): {
    push: (batch: ManagedMessage[]) => void;
    flush: () => void;
} {
    let buffer: ManagedMessage[] = [];
    let lastFlushAt = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const flush = () => {
        if (timer) {
            clearTimeout(timer);
            timer = null;
        }
        if (buffer.length > 0) {
            const chunk = buffer;
            buffer = [];
            lastFlushAt = Date.now();
            store.appendMessages(chunk);
        }
    };

    const push = (batch: ManagedMessage[]) => {
        if (batch.length === 0) return;
        buffer.push(...batch);
        const now = Date.now();
        if (lastFlushAt === 0 || now - lastFlushAt >= intervalMs) {
            flush();
            return;
        }
        if (!timer) {
            timer = setTimeout(flush, Math.max(30, intervalMs - (now - lastFlushAt)));
        }
    };

    return { push, flush };
}

export function updateSharedRateLimitConfig(next: RateLimitConfig): void {
    const { store, limiter } = ensureInitialized();
    const clean = sanitizeRateLimitConfig(next);
    persistRateLimitConfig(clean);
    limiter.updateConfig(clean);
    store.setRateLimitConfig(clean);
}

export function setModalOpen(open: boolean): void {
    openModalRefs = Math.max(0, openModalRefs + (open ? 1 : -1));
    ensureInitialized().store.setModalOpen(openModalRefs > 0);
}

export function setSelectedIds(next: Set<string> | ((prev: Set<string>) => Set<string>)): void {
    ensureInitialized().store.setSelectedIds(next);
}

export function applySingleMessageDeleted(messageId: string): void {
    ensureInitialized().store.removeDeletedMessage(messageId);
}

export function applySingleMessageEdited(messageId: string, nextContent: string): void {
    ensureInitialized().store.applyEditedMessage(messageId, nextContent);
}

export function importArchiveMessages(messages: ManagedMessage[], label: string): void {
    const { store } = ensureInitialized();
    store.setMessages(messages);
    store.setSelectedIds(new Set());
    store.setLoadedScope(null, label);
}

export function prepareScopeOnModalOpen(scope: TargetScope, label: string, resumeJob: boolean): void {
    const { store } = ensureInitialized();
    syncIdleConfig();
    if (!resumeJob) {
        store.resetIdleScopeIfDifferent(scope, label);
    }
}

export function togglePauseJob(): void {
    const { store, limiter } = ensureInitialized();
    if (limiter.isPaused()) {
        limiter.resume();
        store.setPaused(false);
    } else {
        limiter.pause();
        store.setPaused(true);
    }
}

export function skipRestBreak(): void {
    ensureInitialized().limiter.skipCurrentBreak();
}

export function cancelActiveJob(): void {
    const { store, limiter } = ensureInitialized();
    currentAbortController?.abort();
    limiter.resume();
    store.setPaused(false);
}

export function clearJobLogs(): void {
    ensureInitialized().store.clearLogs();
}

export function dismissFloatingPill(): void {
    ensureInitialized().store.dismissPill();
}

export function toggleFloatingPillCollapsed(): void {
    ensureInitialized().store.togglePillCollapsed();
}

export function disposeBackgroundRunner(): void {
    currentAbortController?.abort();
    currentAbortController = null;
    openModalRefs = 0;
    if (limiterInstance) {
        limiterInstance.resume();
    }
    if (storeInstance) {
        storeInstance.setPaused(false);
        storeInstance.setModalOpen(false);
    }
}

export async function startFetchJob(
    scope: TargetScope,
    scopeLabel: string,
    filters: SearchFilters
): Promise<void> {
    const { store, limiter } = ensureInitialized();
    if (store.isActive()) return;

    syncIdleConfig();
    const controller = new AbortController();
    currentAbortController = controller;

    store.beginJob("Loading Messages", scopeLabel, {
        clearLogs: true,
        clearMessages: true,
        scope,
    });

    const progressEmitter = createThrottledProgressEmitter(store);
    const messageAppender = createBufferedMessageAppender(store);

    try {
        const loaded = await fetchMessagesForScope(
            scope,
            filters,
            limiter,
            {
                signal: controller.signal,
                onProgress: p => progressEmitter.emit(p),
                onLog: entry => store.appendLog(entry),
                onMessagesBatch: batch => messageAppender.push(batch),
            }
        );
        messageAppender.flush();
        progressEmitter.flush();
        if (!controller.signal.aborted) {
            showToast({
                text: `Loaded ${loaded.length.toLocaleString()} message(s) in ${scopeLabel}`,
                variant: "success",
            });
        }
    } catch (err: any) {
        messageAppender.flush();
        progressEmitter.flush();
        showToast({
            text: err?.body?.message || err?.message || "Failed to load messages",
            variant: "critical",
        });
    } finally {
        messageAppender.flush();
        progressEmitter.flush();
        store.setPaused(false);
        if (currentAbortController === controller) {
            currentAbortController = null;
        }
    }
}

export async function startPurgeJob(
    targets: ManagedMessage[],
    options: MassDeleteOptions,
    scopeLabel: string,
    scope?: TargetScope
): Promise<void> {
    const { store, limiter } = ensureInitialized();
    if (store.isActive()) return;

    syncIdleConfig();
    const controller = new AbortController();
    currentAbortController = controller;

    store.beginJob(options.dryRun ? "Simulating Purge" : "Mass Delete", scopeLabel, {
        clearLogs: true,
        ...(scope ? { scope } : {}),
    });

    try {
        const final = await runMassDelete(
            targets,
            options,
            limiter,
            {
                signal: controller.signal,
                onProgress: p => store.setProgress(p),
                onLog: entry => store.appendLog(entry),
                onMessageDeleted: id => store.removeDeletedMessage(id),
            }
        );
        if (final.phase === "completed") {
            showToast({
                text: `${options.dryRun ? "[Dry Run] " : ""}Deleted ${final.succeeded} message(s) in ${scopeLabel}`,
                variant: "success",
            });
        }
    } catch (err: any) {
        showToast({
            text: err?.message || "Purge encountered an unexpected error",
            variant: "critical",
        });
    } finally {
        store.setPaused(false);
        if (currentAbortController === controller) {
            currentAbortController = null;
        }
    }
}

export async function startBulkEditJob(
    targets: ManagedMessage[],
    config: BulkEditConfig,
    scopeLabel: string
): Promise<void> {
    const { store, limiter } = ensureInitialized();
    if (store.isActive()) return;

    syncIdleConfig();
    const controller = new AbortController();
    currentAbortController = controller;

    store.beginJob("Bulk Edit", scopeLabel, { clearLogs: true });

    try {
        const final = await runMassEdit(
            targets,
            config,
            limiter,
            {
                signal: controller.signal,
                onProgress: p => store.setProgress(p),
                onLog: entry => store.appendLog(entry),
                onMessageEdited: (id, nextContent) => store.applyEditedMessage(id, nextContent),
            }
        );
        if (final.phase === "completed") {
            showToast({
                text: `Edited ${final.succeeded} message(s) in ${scopeLabel}`,
                variant: "success",
            });
        }
    } catch (err: any) {
        showToast({
            text: err?.message || "Bulk edit encountered an unexpected error",
            variant: "critical",
        });
    } finally {
        store.setPaused(false);
        if (currentAbortController === controller) {
            currentAbortController = null;
        }
    }
}

export async function packageAndSaveBatch(
    batch: PartialExportBatchState,
    opts: ExportAllDmsJobOptions
): Promise<void> {
    const { store } = ensureInitialized();
    if (batch.messages.length === 0) {
        showToast({ text: "No messages were found in the selected chats.", variant: "critical" });
        return;
    }

    const meta: ExportMetadata = {
        exportedAt: new Date().toISOString(),
        title: "All Discord Chats",
        scopeLabel: `${batch.channelSummaries.length} Direct Message chat(s)`,
        totalMessages: batch.messages.length,
        exportedBy: opts.currentUsername,
    };

    const dateTag = new Date().toISOString().slice(0, 10);

    if (opts.outputMode === "single_file") {
        const options: ExportOptions = {
            format: opts.innerFormat,
            innerZipFormat: opts.innerFormat,
            htmlTheme: opts.htmlTheme,
            includeEmbeds: true,
            includeReactions: true,
            includeAttachmentsMetadata: true,
            splitByChannel: false,
            bundleMediaInZip: opts.bundleMedia,
            maxMediaSizeMb: opts.maxMediaSizeMb,
        };

        store.setExportPackingStatus(`Building 1 big .${opts.innerFormat.toUpperCase()} file...`);
        const res = await exportMultiChatToSingleFile(
            batch.messages,
            batch.channelSummaries,
            options,
            meta,
            undefined,
            (label, done, total) => store.setExportPackingStatus(`${label} (${done}/${total})`)
        );

        const filename = `all-discord-dms_${dateTag}.${res.extension}`;
        saveFile(new File([res.content], filename, { type: res.mimeType }));
        const mediaNote = res.extension === "html" && opts.bundleMedia
            ? ` • ${res.mediaEmbeddedCount} media embedded${res.mediaSkippedCount > 0 ? `, ${res.mediaSkippedCount} skipped` : ""}`
            : "";
        store.setExportPackingStatus(
            `Saved ${filename} (${batch.messages.length.toLocaleString()} messages${mediaNote}).`
        );
        showToast({
            text: `Saved ${filename} (${batch.messages.length.toLocaleString()} messages across ${batch.channelSummaries.length} DM(s))!`,
            variant: "success",
        });
        return;
    }

    const options: ExportOptions = {
        format: "zip",
        innerZipFormat: opts.innerFormat,
        htmlTheme: opts.htmlTheme,
        includeEmbeds: true,
        includeReactions: true,
        includeAttachmentsMetadata: true,
        splitByChannel: true,
        bundleMediaInZip: opts.bundleMedia,
        maxMediaSizeMb: opts.maxMediaSizeMb,
    };

    store.setExportPackingStatus("Building ZIP archive...");
    const zipBytes = await exportToZip(
        batch.messages,
        options,
        meta,
        undefined,
        (label, done, total) => store.setExportPackingStatus(`${label} (${done}/${total})`),
        batch.channelSummaries
    );

    const copy = new Uint8Array(zipBytes.byteLength);
    copy.set(zipBytes);
    const filename = `all-discord-dms_${dateTag}.zip`;
    saveFile(new File([copy.buffer], filename, { type: "application/zip" }));
    store.setExportPackingStatus(`Saved ${filename} (${batch.messages.length.toLocaleString()} messages).`);
    showToast({
        text: `Exported ${batch.messages.length.toLocaleString()} messages across ${batch.channelSummaries.length} chat(s)!`,
        variant: "success",
    });
}

export async function startExportAllDmsJob(
    channels: ChannelChoice[],
    opts: ExportAllDmsJobOptions
): Promise<void> {
    const { store, limiter } = ensureInitialized();
    if (store.isActive() || channels.length === 0) return;

    syncIdleConfig();
    const controller = new AbortController();
    currentAbortController = controller;

    const dmScope: TargetScope = {
        mode: "multi_channel",
        channelIds: channels.map(c => c.id),
        channelNames: Object.fromEntries(channels.map(c => [c.id, c.name])),
    };
    const scopeLabel = `All DMs (${channels.length} chat${channels.length === 1 ? "" : "s"})`;

    store.beginJob(opts.loadOnly ? "Reading All DMs" : "Exporting All DM Chats", `${channels.length} chat(s)`, {
        clearLogs: true,
    });
    store.setPartialExportBatch(null);
    store.setExportPackingStatus("");

    const progressEmitter = createThrottledProgressEmitter(store);

    try {
        const result = await exportAllDirectMessageChats(
            channels,
            limiter,
            {
                signal: controller.signal,
                onProgress: p => progressEmitter.emit(p),
                onLog: entry => store.appendLog(entry),
            }
        );
        progressEmitter.flush();

        if (result.messages.length > 0) {
            store.setMessages(result.messages);
            store.setSelectedIds(new Set());
            store.setLoadedScope(dmScope, scopeLabel);
            store.setPartialExportBatch(result);
        }

        if (result.cancelled) {
            if (result.messages.length > 0) {
                store.setExportPackingStatus(
                    `Stopped with ${result.messages.length.toLocaleString()} loaded messages ready to view or save.`
                );
                showToast({
                    text: `Stopped — ${result.messages.length.toLocaleString()} loaded messages ready in MessageManager.`,
                    variant: "default",
                });
            } else {
                store.setExportPackingStatus("Cancelled before loading messages.");
            }
            return;
        }

        if (opts.loadOnly) {
            store.setExportPackingStatus(
                `Loaded ${result.messages.length.toLocaleString()} messages across ${result.channelSummaries.length} DM(s). Open the Messages tab to read them or click Save 1 Big File below.`
            );
            showToast({
                text: `Loaded ${result.messages.length.toLocaleString()} messages across ${result.channelSummaries.length} DM(s)!`,
                variant: "success",
            });
            return;
        }

        await packageAndSaveBatch(result, opts);
    } catch (err: any) {
        progressEmitter.flush();
        const msg = err?.body?.message || err?.message || "Failed exporting DM chats";
        store.setExportPackingStatus(`Error: ${msg}`);
        showToast({ text: msg, variant: "critical" });
    } finally {
        progressEmitter.flush();
        store.setPaused(false);
        if (currentAbortController === controller) {
            currentAbortController = null;
        }
    }
}

export async function refreshKnownDmChannels(): Promise<ChannelChoice[]> {
    const { store } = ensureInitialized();
    const userId = hydrateCacheIfUserChanged(store);
    const fresh = await fetchAllPrivateChannels();
    const { merged } = mergeChannelChoices(
        mergeChannelChoices(store.getSnapshot().discoveredDms, loadCachedDiscoveredDms(userId)).merged,
        fresh
    );
    store.setDiscoveredDms(merged);
    saveCachedDiscoveredDms(userId, merged);
    return merged;
}

export function mergeImportedDmChannels(
    channels: ChannelChoice[],
    summaryNote?: string
): { addedCount: number; totalCount: number; } {
    const { store } = ensureInitialized();
    const userId = hydrateCacheIfUserChanged(store);
    const res = store.mergeDiscoveredDms(channels);
    saveCachedDiscoveredDms(userId, store.getSnapshot().discoveredDms);
    if (summaryNote) {
        store.setLastDiscoverySummary(summaryNote);
    }
    return res;
}

export async function clearCachedDiscoveredDms(): Promise<ChannelChoice[]> {
    const { store } = ensureInitialized();
    const userId = getCurrentUserInfo()?.id;
    try {
        if (typeof localStorage !== "undefined") {
            localStorage.removeItem(getDmStorageKey(userId));
        }
    } catch {
        // Ignore storage errors
    }
    store.setLastDiscoverySummary("");
    const fresh = await fetchAllPrivateChannels();
    store.setDiscoveredDms(fresh);
    return fresh;
}

export async function resolveAndAddManualDmIds(rawText: string): Promise<{
    addedCount: number;
    failedCount: number;
    totalCount: number;
    abortedReason?: string;
}> {
    const { store, limiter } = ensureInitialized();
    const ids = parseBulkDiscordIds(rawText);
    if (ids.length === 0) {
        return {
            addedCount: 0,
            failedCount: 0,
            totalCount: store.getSnapshot().discoveredDms.length,
        };
    }

    syncIdleConfig();
    const { resolved, failedIds, abortedReason } = await resolveManualDmIds(ids, limiter);
    const userId = hydrateCacheIfUserChanged(store);
    const mergedRes = store.mergeDiscoveredDms(resolved);
    saveCachedDiscoveredDms(userId, store.getSnapshot().discoveredDms);

    const summary = `Added ${mergedRes.addedCount} DM(s) from ${ids.length} ID(s) (${resolved.length} resolved${failedIds.length > 0 ? `, ${failedIds.length} could not be resolved` : ""}).`;
    store.setLastDiscoverySummary(abortedReason ? `${summary} ${abortedReason}` : summary);

    return {
        addedCount: mergedRes.addedCount,
        failedCount: failedIds.length,
        totalCount: mergedRes.totalCount,
        abortedReason,
    };
}

export async function startDiscoverClosedDmsJob(depth: DmDiscoveryDepth): Promise<void> {
    const { store, limiter } = ensureInitialized();
    if (store.isActive()) return;

    syncIdleConfig();
    const userId = hydrateCacheIfUserChanged(store);
    const controller = new AbortController();
    currentAbortController = controller;

    const limits = getDepthLimits(depth);
    store.beginJob("Finding Closed DMs", limits.label, { clearLogs: true });

    let pendingPersist = 0;
    const progressEmitter = createThrottledProgressEmitter(store);

    try {
        const result = await discoverClosedDmChannels(
            store.getSnapshot().discoveredDms,
            { depth },
            limiter,
            {
                signal: controller.signal,
                onProgress: p => progressEmitter.emit(p),
                onLog: entry => store.appendLog(entry),
                onChannelsDiscovered: batch => {
                    const merged = store.mergeDiscoveredDms(batch);
                    pendingPersist += merged.addedCount;
                    if (pendingPersist >= 15) {
                        pendingPersist = 0;
                        saveCachedDiscoveredDms(userId, store.getSnapshot().discoveredDms);
                    }
                },
            }
        );
        progressEmitter.flush();

        saveCachedDiscoveredDms(userId, store.getSnapshot().discoveredDms);
        const total = store.getSnapshot().discoveredDms.length;
        const summary = result.stoppedReason
            ? `${result.stoppedReason} (${total} total DMs ready, +${result.addedCount} new)`
            : result.cancelled
                ? `Stopped scan. Kept ${total} total DMs (+${result.addedCount} new).`
                : `Found ${total} total DMs (+${result.addedCount} closed/historical DMs uncovered).`;
        store.setLastDiscoverySummary(summary);

        if (!result.cancelled) {
            showToast({
                text: summary,
                variant: result.stoppedReason ? "default" : "success",
            });
        }
    } catch (err: any) {
        const msg = err?.body?.message || err?.message || "Closed-DM discovery failed";
        store.setLastDiscoverySummary(`Scan error: ${msg}`);
        showToast({ text: msg, variant: "critical" });
    } finally {
        saveCachedDiscoveredDms(userId, store.getSnapshot().discoveredDms);
        store.setPaused(false);
        if (currentAbortController === controller) {
            currentAbortController = null;
        }
    }
}

export async function startQuickBackgroundPurge(
    scope: TargetScope,
    scopeLabel: string
): Promise<void> {
    const { store, limiter } = ensureInitialized();
    if (store.isActive()) return;
    if (scope.channelIds.length === 0) {
        showToast({ text: "Select a channel or DM first.", variant: "critical" });
        return;
    }

    syncIdleConfig();
    const controller = new AbortController();
    currentAbortController = controller;

    store.beginJob("Background Purge", scopeLabel, {
        clearLogs: true,
        clearMessages: true,
        scope,
    });

    const filters: SearchFilters = {
        query: "",
        authorId: "",
        afterDate: "",
        beforeDate: "",
        hasTypes: [],
        pinnedOnly: null,
        sortOrder: "desc",
        includeNsfw: true,
        onlyMine: true,
        maxMessages: 0,
        searchMode: scope.guildId ? "search_api" : "channel_scan",
    };

    const progressEmitter = createThrottledProgressEmitter(store);
    const messageAppender = createBufferedMessageAppender(store);

    try {
        const loaded = await fetchMessagesForScope(
            scope,
            filters,
            limiter,
            {
                signal: controller.signal,
                onProgress: p => progressEmitter.emit(p),
                onLog: entry => store.appendLog(entry),
                onMessagesBatch: batch => messageAppender.push(batch),
            }
        );
        messageAppender.flush();
        progressEmitter.flush();

        if (controller.signal.aborted) {
            return;
        }

        if (loaded.length === 0) {
            showToast({
                text: `No messages of yours found in ${scopeLabel}.`,
                variant: "default",
            });
            return;
        }

        const final = await runMassDelete(
            loaded,
            {
                onlyMine: true,
                attachmentsOnly: false,
                editBeforeDelete: false,
                editBeforeDeleteText: "[deleted]",
                dryRun: false,
            },
            limiter,
            {
                signal: controller.signal,
                onProgress: p => store.setProgress(p),
                onLog: entry => store.appendLog(entry),
                onMessageDeleted: id => store.removeDeletedMessage(id),
            }
        );

        if (final.phase === "completed") {
            showToast({
                text: `Deleted ${final.succeeded} message(s) in ${scopeLabel}.`,
                variant: "success",
            });
        }
    } catch (err: any) {
        messageAppender.flush();
        progressEmitter.flush();
        showToast({
            text: err?.body?.message || err?.message || "Background purge failed",
            variant: "critical",
        });
    } finally {
        messageAppender.flush();
        progressEmitter.flush();
        store.setPaused(false);
        if (currentAbortController === controller) {
            currentAbortController = null;
        }
    }
}

export function promptQuickBackgroundPurge(
    scope: TargetScope,
    scopeLabel: string,
    openModalFallback: () => void
): void {
    const { store } = ensureInitialized();
    if (store.isActive()) {
        showToast({
            text: "A MessageManager job is already running. Stop it first before starting another.",
            variant: "critical",
        });
        openModalFallback();
        return;
    }

    if (scope.channelIds.length === 0) {
        showToast({ text: "Select a channel or DM first.", variant: "critical" });
        return;
    }

    const cfg = syncIdleConfig();
    if (!settings.store.confirmBeforeMassAction) {
        showToast({
            text: `Background purge started in ${scopeLabel} — you can chat in other DMs freely.`,
            variant: "success",
        });
        void startQuickBackgroundPurge(scope, scopeLabel);
        return;
    }

    const delaySec = (cfg.deleteDelayMs / 1000).toFixed(1);
    openModal(props => (
        <ConfirmModal
            {...props}
            title="Purge Your Messages in Background?"
            subtitle="Deleted messages cannot be recovered by Discord."
            confirmText="Start Background Purge"
            cancelText="Cancel"
            variant="critical"
            onConfirm={() => {
                showToast({
                    text: `Background purge started in ${scopeLabel} — you can chat in other DMs freely.`,
                    variant: "success",
                });
                void startQuickBackgroundPurge(scope, scopeLabel);
            }}
        >
            <div className="vc-mm-card">
                <Span size="sm">
                    This will load and delete <strong>only your own messages</strong> in{" "}
                    <strong>{scopeLabel}</strong> at a safe pacing of{" "}
                    <strong>1 per {delaySec}s</strong> (+ jitter & 429 protection).
                </Span>
                <Span size="xs" className="vc-mm-msg-muted">
                    Runs quietly in the background with a small corner progress widget so you can switch DMs and keep chatting.
                </Span>
            </div>
        </ConfirmModal>
    ));
}
