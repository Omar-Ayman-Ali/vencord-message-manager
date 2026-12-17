/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Button } from "@components/Button";
import { ConfirmModal } from "@components/ConfirmModal";
import { FormSwitch } from "@components/FormSwitch";
import { Heading } from "@components/Heading";
import { Span } from "@components/Span";
import { openModal, React, showToast, useMemo, useState } from "@webpack/common";

import { canManageMessagesInChannel, isDmChannel } from "../api/discordApi";
import { settings } from "../settings";
import type {
    JobLogEntry,
    JobProgress,
    ManagedMessage,
    MassDeleteOptions,
    RateLimitConfig,
    RateLimitPreset,
} from "../types";
import { isMessageDeletable } from "../utils/filterEngine";
import {
    estimateDurationMs,
    HARD_MIN_DELAY_MS,
    RATE_LIMIT_PRESETS,
    RECOMMENDED_MIN_DELAY_MS,
    sanitizeRateLimitConfig,
} from "../utils/rateLimiter";
import { formatDurationMs, JobDashboard } from "./JobDashboard";

interface PurgeTabProps {
    filteredMessages: ManagedMessage[];
    selectedMessages: ManagedMessage[];
    currentUserId: string;
    rateLimitConfig: RateLimitConfig;
    onUpdateRateLimitConfig: (next: RateLimitConfig) => void;
    autoRunInBackground: boolean;
    onToggleAutoRunInBackground: (val: boolean) => void;
    activeJob: JobProgress | null;
    logs: JobLogEntry[];
    isPaused: boolean;
    isJobActive: boolean;
    onStartPurge: (targets: ManagedMessage[], options: MassDeleteOptions) => Promise<void>;
    onPauseToggle: () => void;
    onSkipBreak: () => void;
    onCancelJob: () => void;
    onMinimize?: () => void;
    onClearLogs: () => void;
}

export function PurgeTab({
    filteredMessages,
    selectedMessages,
    currentUserId,
    rateLimitConfig,
    onUpdateRateLimitConfig,
    autoRunInBackground,
    onToggleAutoRunInBackground,
    activeJob,
    logs,
    isPaused,
    isJobActive,
    onStartPurge,
    onPauseToggle,
    onSkipBreak,
    onCancelJob,
    onMinimize,
    onClearLogs,
}: PurgeTabProps) {
    const [targetSource, setTargetSource] = useState<"selected" | "filtered">(
        selectedMessages.length > 0 ? "selected" : "filtered"
    );
    const [onlyMine, setOnlyMine] = useState<boolean>(() => Boolean(settings.store.defaultOnlyMine));
    const [attachmentsOnly, setAttachmentsOnly] = useState(false);
    const [editBeforeDelete, setEditBeforeDelete] = useState(false);
    const [editBeforeDeleteText, setEditBeforeDeleteText] = useState("[deleted]");
    const [dryRun, setDryRun] = useState(false);
    const [showAdvanced, setShowAdvanced] = useState(false);

    const activePreset: RateLimitPreset = useMemo(() => {
        for (const [key, preset] of Object.entries(RATE_LIMIT_PRESETS)) {
            if (
                preset.deleteDelayMs === rateLimitConfig.deleteDelayMs
                && preset.enableJitter === rateLimitConfig.enableJitter
                && preset.jitterMaxMs === rateLimitConfig.jitterMaxMs
                && preset.restBreakEnabled === rateLimitConfig.restBreakEnabled
                && preset.restBreakEveryCount === rateLimitConfig.restBreakEveryCount
                && preset.restBreakDurationSec === rateLimitConfig.restBreakDurationSec
            ) {
                return key as RateLimitPreset;
            }
        }
        return "custom";
    }, [rateLimitConfig]);

    const effectiveSource = selectedMessages.length > 0 ? targetSource : "filtered";
    const rawTargets = effectiveSource === "selected" ? selectedMessages : filteredMessages;

    const eligibility = useMemo(() => {
        let eligibleCount = 0;
        let skippedCount = 0;
        const channelSet = new Set<string>();

        for (const msg of rawTargets) {
            if (onlyMine && msg.authorId !== currentUserId) {
                skippedCount++;
                continue;
            }
            if (attachmentsOnly && msg.attachments.length === 0) {
                skippedCount++;
                continue;
            }
            const { ok } = isMessageDeletable(
                msg,
                currentUserId,
                canManageMessagesInChannel(msg.channelId),
                isDmChannel(msg.channelId)
            );
            if (ok) {
                eligibleCount++;
                channelSet.add(msg.channelId);
            } else {
                skippedCount++;
            }
        }

        return {
            eligibleCount,
            skippedCount,
            channelCount: channelSet.size,
            etaMs: estimateDurationMs(eligibleCount, "delete", rateLimitConfig),
        };
    }, [rawTargets, onlyMine, attachmentsOnly, currentUserId, rateLimitConfig]);

    const applyPreset = (preset: Exclude<RateLimitPreset, "custom">) => {
        onUpdateRateLimitConfig({ ...RATE_LIMIT_PRESETS[preset] });
    };

    const handleStartClick = () => {
        if (eligibility.eligibleCount === 0) {
            showToast({ text: "No eligible messages to delete.", variant: "critical" });
            return;
        }

        const options: MassDeleteOptions = {
            onlyMine,
            attachmentsOnly,
            editBeforeDelete,
            editBeforeDeleteText,
            dryRun,
        };

        if (dryRun || !settings.store.confirmBeforeMassAction) {
            void onStartPurge(rawTargets, options);
            return;
        }

        openModal(props => (
            <ConfirmModal
                {...props}
                title="Confirm Safe Mass Delete"
                subtitle="Deleted messages cannot be recovered by Discord."
                confirmText={`Delete ${eligibility.eligibleCount} Message${eligibility.eligibleCount === 1 ? "" : "s"}`}
                cancelText="Cancel"
                variant="critical"
                onConfirm={() => {
                    void onStartPurge(rawTargets, options);
                }}
            >
                <div className="vc-mm-card">
                    <Span size="sm">
                        Deleting <strong>{eligibility.eligibleCount}</strong> message(s) at{" "}
                        <strong>1 per {(rateLimitConfig.deleteDelayMs / 1000).toFixed(2)}s</strong>{" "}
                        (est. ~{formatDurationMs(eligibility.etaMs)}).
                    </Span>
                    <Span size="xs" className="vc-mm-msg-muted">
                        {autoRunInBackground
                            ? "This popup will close automatically so Mass Delete runs in the background while you speak in other DMs."
                            : "You can minimize this popup anytime while it deletes in the background."}
                    </Span>
                </div>
            </ConfirmModal>
        ));
    };

    return (
        <>
            <div className="vc-mm-card">
                <div className="vc-mm-between">
                    <Heading tag="h4">Safe Mass Delete</Heading>
                    <span className="vc-mm-chip">
                        1 msg / {(rateLimitConfig.deleteDelayMs / 1000).toFixed(2)}s
                        {rateLimitConfig.enableJitter ? " + jitter" : ""}
                    </span>
                </div>

                <div className="vc-mm-pill-group">
                    <button
                        type="button"
                        className={`vc-mm-pill ${effectiveSource === "selected" ? "vc-mm-pill-active" : ""}`}
                        onClick={() => setTargetSource("selected")}
                        disabled={isJobActive || selectedMessages.length === 0}
                    >
                        Selected ({selectedMessages.length})
                    </button>
                    <button
                        type="button"
                        className={`vc-mm-pill ${effectiveSource === "filtered" ? "vc-mm-pill-active" : ""}`}
                        onClick={() => setTargetSource("filtered")}
                        disabled={isJobActive}
                    >
                        All Filtered ({filteredMessages.length})
                    </button>
                </div>

                <div>
                    <span className="vc-mm-label">Delete Speed (Anti-Ban Pacing)</span>
                    <div className="vc-mm-pill-group" style={{ marginTop: 6 }}>
                        <button
                            type="button"
                            className={`vc-mm-pill ${activePreset === "fast" ? "vc-mm-pill-active" : ""}`}
                            onClick={() => applyPreset("fast")}
                            disabled={isJobActive}
                        >
                            Fast 1.0s
                        </button>
                        <button
                            type="button"
                            className={`vc-mm-pill ${activePreset === "standard" ? "vc-mm-pill-active" : ""}`}
                            onClick={() => applyPreset("standard")}
                            disabled={isJobActive}
                        >
                            Safe 1.5s (Default)
                        </button>
                        <button
                            type="button"
                            className={`vc-mm-pill ${activePreset === "conservative" ? "vc-mm-pill-active" : ""}`}
                            onClick={() => applyPreset("conservative")}
                            disabled={isJobActive}
                        >
                            Slower 2.5s
                        </button>
                        <button
                            type="button"
                            className={`vc-mm-pill ${activePreset === "ultraSafe" ? "vc-mm-pill-active" : ""}`}
                            onClick={() => applyPreset("ultraSafe")}
                            disabled={isJobActive}
                        >
                            Ultra-Safe 5.0s
                        </button>
                    </div>
                </div>

                <FormSwitch
                    title="Run in Background Automatically"
                    description="Closes this popup when Mass Delete starts so you can chat in other DMs"
                    value={autoRunInBackground}
                    disabled={isJobActive}
                    hideBorder
                    onChange={onToggleAutoRunInBackground}
                />

                <div className="vc-mm-between">
                    <Span size="sm">
                        Ready to delete: <strong>{eligibility.eligibleCount}</strong> message(s)
                        {eligibility.skippedCount > 0 ? ` (${eligibility.skippedCount} skipped)` : ""} •{" "}
                        Est. <strong>~{formatDurationMs(eligibility.etaMs)}</strong>
                    </Span>
                    <div className="vc-mm-row">
                        <Button size="small" variant="secondary" onClick={() => setShowAdvanced(v => !v)}>
                            {showAdvanced ? "Hide Advanced" : "Advanced"}
                        </Button>
                        <Button
                            variant={dryRun ? "primary" : "dangerPrimary"}
                            disabled={isJobActive || eligibility.eligibleCount === 0}
                            onClick={handleStartClick}
                        >
                            {dryRun ? `Simulate (${eligibility.eligibleCount})` : `Start Safe Delete (${eligibility.eligibleCount})`}
                        </Button>
                    </div>
                </div>
            </div>

            {showAdvanced && (
                <div className="vc-mm-card">
                    <Heading tag="h5">Advanced Rate Limit & Delete Options</Heading>

                    {rateLimitConfig.deleteDelayMs < RECOMMENDED_MIN_DELAY_MS && (
                        <div className="vc-mm-banner vc-mm-banner-warn">
                            Delays below {RECOMMENDED_MIN_DELAY_MS}ms increase risk of HTTP 429 rate limits. 1500ms+ is recommended.
                        </div>
                    )}

                    <div className="vc-mm-row">
                        <div className="vc-mm-field">
                            <span className="vc-mm-label">Delay (ms, min {HARD_MIN_DELAY_MS})</span>
                            <input
                                className="vc-mm-input"
                                type="number"
                                min={HARD_MIN_DELAY_MS}
                                max={60000}
                                step={100}
                                disabled={isJobActive}
                                value={rateLimitConfig.deleteDelayMs}
                                onChange={e => {
                                    const parsed = Number(e.target.value);
                                    if (Number.isFinite(parsed)) {
                                        onUpdateRateLimitConfig(sanitizeRateLimitConfig({ ...rateLimitConfig, deleteDelayMs: parsed }));
                                    }
                                }}
                            />
                        </div>
                        <div className="vc-mm-field">
                            <span className="vc-mm-label">Max Jitter (ms)</span>
                            <input
                                className="vc-mm-input"
                                type="number"
                                min={0}
                                max={5000}
                                step={50}
                                disabled={isJobActive || !rateLimitConfig.enableJitter}
                                value={rateLimitConfig.jitterMaxMs}
                                onChange={e => onUpdateRateLimitConfig(sanitizeRateLimitConfig({
                                    ...rateLimitConfig,
                                    jitterMaxMs: Number(e.target.value),
                                }))}
                            />
                        </div>
                        <div className="vc-mm-field">
                            <span className="vc-mm-label">Rest Every (msgs)</span>
                            <input
                                className="vc-mm-input"
                                type="number"
                                min={10}
                                max={1000}
                                disabled={isJobActive || !rateLimitConfig.restBreakEnabled}
                                value={rateLimitConfig.restBreakEveryCount}
                                onChange={e => onUpdateRateLimitConfig(sanitizeRateLimitConfig({
                                    ...rateLimitConfig,
                                    restBreakEveryCount: Number(e.target.value),
                                }))}
                            />
                        </div>
                        <div className="vc-mm-field">
                            <span className="vc-mm-label">Rest Sec</span>
                            <input
                                className="vc-mm-input"
                                type="number"
                                min={5}
                                max={600}
                                disabled={isJobActive || !rateLimitConfig.restBreakEnabled}
                                value={rateLimitConfig.restBreakDurationSec}
                                onChange={e => onUpdateRateLimitConfig(sanitizeRateLimitConfig({
                                    ...rateLimitConfig,
                                    restBreakDurationSec: Number(e.target.value),
                                }))}
                            />
                        </div>
                    </div>

                    <FormSwitch
                        title="Only Delete My Own Messages"
                        value={onlyMine}
                        disabled={isJobActive}
                        onChange={setOnlyMine}
                    />
                    <FormSwitch
                        title="Only Messages With Attachments"
                        value={attachmentsOnly}
                        disabled={isJobActive}
                        onChange={setAttachmentsOnly}
                    />
                    <FormSwitch
                        title="Edit Message Before Deleting"
                        value={editBeforeDelete}
                        disabled={isJobActive}
                        onChange={setEditBeforeDelete}
                    />
                    {editBeforeDelete && (
                        <input
                            className="vc-mm-input"
                            type="text"
                            value={editBeforeDeleteText}
                            disabled={isJobActive}
                            onChange={e => setEditBeforeDeleteText(e.target.value)}
                            placeholder="Overwrite text before deleting..."
                            maxLength={2000}
                        />
                    )}
                    <FormSwitch
                        title="Random Delay Jitter & Rest Breaks"
                        value={rateLimitConfig.enableJitter && rateLimitConfig.restBreakEnabled}
                        disabled={isJobActive}
                        onChange={v => onUpdateRateLimitConfig(sanitizeRateLimitConfig({
                            ...rateLimitConfig,
                            enableJitter: v,
                            restBreakEnabled: v,
                        }))}
                    />
                    <FormSwitch
                        title="Dry Run (Simulate Only)"
                        value={dryRun}
                        disabled={isJobActive}
                        hideBorder
                        onChange={setDryRun}
                    />
                </div>
            )}

            {(activeJob || logs.length > 0) && (
                <JobDashboard
                    title="Mass Delete Progress"
                    progress={activeJob ?? {
                        kind: "purge",
                        phase: "idle",
                        total: 0,
                        processed: 0,
                        succeeded: 0,
                        skipped: 0,
                        failed: 0,
                        rateLimitHits: 0,
                        waitRemainingMs: 0,
                        restRemainingSec: 0,
                        startedAt: 0,
                        etaMs: 0,
                    }}
                    logs={logs}
                    isPaused={isPaused}
                    onPauseToggle={onPauseToggle}
                    onSkipBreak={onSkipBreak}
                    onCancel={onCancelJob}
                    onMinimize={onMinimize}
                    onClearLogs={onClearLogs}
                    dangerFill={!dryRun}
                />
            )}
        </>
    );
}
