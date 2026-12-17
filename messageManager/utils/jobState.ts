/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import type {
    ChannelChoice,
    JobActionKind,
    JobLogEntry,
    JobPhase,
    JobProgress,
    ManagedMessage,
    ManagerTabId,
    RateLimitConfig,
    TargetScope,
} from "../types";
import { mergeChannelChoices } from "./dmDiscovery";

export interface PartialExportBatchState {
    messages: ManagedMessage[];
    channelSummaries: Array<{
        channelId: string;
        channelName: string;
        messageCount: number;
        skippedReason?: string;
    }>;
    cancelled: boolean;
}

export interface JobStoreSnapshot {
    activeJob: JobProgress | null;
    isActive: boolean;
    jobTitle: string;
    jobScopeLabel: string;
    isPaused: boolean;
    logs: JobLogEntry[];
    messages: ManagedMessage[];
    selectedIds: Set<string>;
    loadedScope: TargetScope | null;
    loadedScopeLabel: string | null;
    rateLimitConfig: RateLimitConfig;
    modalOpen: boolean;
    pillDismissed: boolean;
    pillCollapsed: boolean;
    exportPackingStatus: string;
    partialExportBatch: PartialExportBatchState | null;
    discoveredDms: ChannelChoice[];
    lastDiscoverySummary: string;
}

export function isJobPhaseActive(phase: JobPhase | null | undefined): boolean {
    return phase === "running"
        || phase === "paused"
        || phase === "rate_limited"
        || phase === "resting";
}

export function getTabForJobKind(kind: JobActionKind): ManagerTabId {
    switch (kind) {
        case "fetch":
            return "messages";
        case "purge":
            return "purge";
        case "export":
        case "discover_dms":
            return "all_dms";
        case "bulk_edit":
            return "tools";
    }
}

export function formatJobHeadline(kind: JobActionKind, _progress: JobProgress, scopeLabel: string): string {
    const label = scopeLabel.trim();
    switch (kind) {
        case "fetch":
            return label ? `Loading • ${label}` : "Loading Messages";
        case "purge":
            return label ? `Deleting • ${label}` : "Mass Deleting";
        case "bulk_edit":
            return label ? `Editing • ${label}` : "Bulk Editing";
        case "export":
            return "Exporting DMs";
        case "discover_dms":
            return "Finding Closed DMs";
    }
}

function areScopesEqual(a: TargetScope | null, b: TargetScope | null): boolean {
    if (!a || !b) return false;
    if (a.mode !== b.mode) return false;
    if ((a.guildId ?? "") !== (b.guildId ?? "")) return false;
    if (a.channelIds.length !== b.channelIds.length) return false;
    for (let i = 0; i < a.channelIds.length; i++) {
        if (a.channelIds[i] !== b.channelIds[i]) return false;
    }
    return true;
}

export class JobStateStore {
    private state: JobStoreSnapshot;
    private readonly listeners = new Set<() => void>();

    constructor(initialConfig: RateLimitConfig) {
        this.state = {
            activeJob: null,
            isActive: false,
            jobTitle: "",
            jobScopeLabel: "",
            isPaused: false,
            logs: [],
            messages: [],
            selectedIds: new Set(),
            loadedScope: null,
            loadedScopeLabel: null,
            rateLimitConfig: { ...initialConfig },
            modalOpen: false,
            pillDismissed: false,
            pillCollapsed: false,
            exportPackingStatus: "",
            partialExportBatch: null,
            discoveredDms: [],
            lastDiscoverySummary: "",
        };
    }

    private emit(patch: Partial<JobStoreSnapshot>) {
        const nextJob = patch.activeJob !== undefined ? patch.activeJob : this.state.activeJob;
        this.state = {
            ...this.state,
            ...patch,
            isActive: isJobPhaseActive(nextJob?.phase),
        };
        for (const listener of this.listeners) {
            listener();
        }
    }

    getSnapshot(): JobStoreSnapshot {
        return this.state;
    }

    subscribe(listener: () => void): () => void {
        this.listeners.add(listener);
        return () => {
            this.listeners.delete(listener);
        };
    }

    isActive(): boolean {
        return this.state.isActive;
    }

    beginJob(
        title: string,
        scopeLabel: string,
        options?: { clearLogs?: boolean; clearMessages?: boolean; scope?: TargetScope; }
    ): void {
        const patch: Partial<JobStoreSnapshot> = {
            jobTitle: title,
            jobScopeLabel: scopeLabel,
            pillDismissed: false,
            isPaused: false,
        };
        if (options?.clearLogs) {
            patch.logs = [];
        }
        if (options?.clearMessages) {
            patch.messages = [];
            patch.selectedIds = new Set();
        }
        if (options?.scope) {
            patch.loadedScope = options.scope;
            patch.loadedScopeLabel = scopeLabel;
        }
        this.emit(patch);
    }

    setProgress(progress: JobProgress | null): void {
        this.emit({ activeJob: progress ? { ...progress } : null });
    }

    appendLog(entry: JobLogEntry): void {
        const prev = this.state.logs;
        const next = prev.length > 300 ? [...prev.slice(-200), entry] : [...prev, entry];
        this.emit({ logs: next });
    }

    clearLogs(): void {
        this.emit({ logs: [] });
    }

    setPaused(paused: boolean): void {
        this.emit({ isPaused: paused });
    }

    setRateLimitConfig(config: RateLimitConfig): void {
        this.emit({ rateLimitConfig: { ...config } });
    }

    setMessages(messages: ManagedMessage[]): void {
        this.emit({ messages: [...messages] });
    }

    appendMessages(batch: ManagedMessage[]): void {
        if (batch.length === 0) return;
        this.emit({ messages: [...this.state.messages, ...batch] });
    }

    removeDeletedMessage(messageId: string): void {
        const nextMessages = this.state.messages.filter(m => m.id !== messageId);
        let nextSelected = this.state.selectedIds;
        if (nextSelected.has(messageId)) {
            nextSelected = new Set(nextSelected);
            nextSelected.delete(messageId);
        }
        this.emit({
            messages: nextMessages,
            selectedIds: nextSelected,
        });
    }

    applyEditedMessage(messageId: string, nextContent: string, editedIso = new Date().toISOString()): void {
        const nextMessages = this.state.messages.map(m =>
            m.id === messageId
                ? { ...m, content: nextContent, editedTimestamp: editedIso }
                : m
        );
        this.emit({ messages: nextMessages });
    }

    setSelectedIds(next: Set<string> | ((prev: Set<string>) => Set<string>)): void {
        const resolved = typeof next === "function"
            ? next(this.state.selectedIds)
            : new Set(next);
        this.emit({ selectedIds: resolved });
    }

    setLoadedScope(scope: TargetScope | null, label: string | null): void {
        this.emit({
            loadedScope: scope,
            loadedScopeLabel: label,
        });
    }

    setModalOpen(open: boolean): void {
        if (this.state.modalOpen === open) return;
        this.emit({ modalOpen: open });
    }

    dismissPill(): void {
        this.emit({ pillDismissed: true });
    }

    togglePillCollapsed(): void {
        this.emit({ pillCollapsed: !this.state.pillCollapsed });
    }

    setExportPackingStatus(status: string): void {
        this.emit({ exportPackingStatus: status });
    }

    setPartialExportBatch(batch: PartialExportBatchState | null): void {
        this.emit({ partialExportBatch: batch });
    }

    setDiscoveredDms(channels: ChannelChoice[]): void {
        this.emit({ discoveredDms: [...channels] });
    }

    mergeDiscoveredDms(channels: ChannelChoice[]): { addedCount: number; totalCount: number; } {
        const res = mergeChannelChoices(this.state.discoveredDms, channels);
        if (res.addedCount > 0 || res.updatedCount > 0) {
            this.emit({ discoveredDms: res.merged });
        }
        return {
            addedCount: res.addedCount,
            totalCount: res.merged.length,
        };
    }

    setLastDiscoverySummary(summary: string): void {
        this.emit({ lastDiscoverySummary: summary });
    }

    resetIdleScopeIfDifferent(nextScope: TargetScope, nextLabel: string): boolean {
        if (this.isActive()) return false;
        if (areScopesEqual(this.state.loadedScope, nextScope)) {
            return false;
        }
        this.emit({
            loadedScope: nextScope,
            loadedScopeLabel: nextLabel,
            messages: [],
            selectedIds: new Set(),
        });
        return true;
    }
}

export function createJobStateStore(initialConfig: RateLimitConfig): JobStateStore {
    return new JobStateStore(initialConfig);
}
