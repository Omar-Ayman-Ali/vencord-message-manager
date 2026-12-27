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
import { describeLocations, plural, ScopeSummary } from "./ScopeSummary";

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
        const eligible: ManagedMessage[] = [];
        let byOthers = 0;
        let withoutFiles = 0;
        let notAllowed = 0;

        for (const msg of rawTargets) {
            if (onlyMine && msg.authorId !== currentUserId) {
                byOthers++;
                continue;
            }
            if (attachmentsOnly && msg.attachments.length === 0) {
                withoutFiles++;
                continue;
            }
            const { ok } = isMessageDeletable(
                msg,
                currentUserId,
                canManageMessagesInChannel(msg.channelId),
                isDmChannel(msg.channelId)
            );
            if (ok) {
                eligible.push(msg);
            } else {
                notAllowed++;
            }
        }

        const eligibleCount = eligible.length;
        const skipped = [
            byOthers > 0 && `${byOthers.toLocaleString()} by other people`,
            withoutFiles > 0 && `${withoutFiles.toLocaleString()} without attachments`,
            notAllowed > 0 && `${notAllowed.toLocaleString()} you can't delete`,
        ].filter(Boolean).join(", ");

        return {
            eligibleCount,
            othersCount: eligible.filter(m => m.authorId !== currentUserId).length,
            locations: describeLocations(eligible.length ? eligible : rawTargets),
            skipped,
            etaMs: estimateDurationMs(eligibleCount, "delete", rateLimitConfig),
        };
    }, [rawTargets, onlyMine, attachmentsOnly, currentUserId, rateLimitConfig]);

    const countLabel = plural(eligibility.eligibleCount, "message");
    const needsConfirm = !dryRun && Boolean(settings.store.confirmBeforeMassAction);
    const secondsEach = (rateLimitConfig.deleteDelayMs / 1000).toFixed(2);

    const writtenBy = eligibility.othersCount === 0
        ? "You only"
        : <span className="vc-mm-text-danger">Includes {plural(eligibility.othersCount, "message")} by other people</span>;

    const scopeFacts: Parameters<typeof ScopeSummary>[0]["facts"] = [
        ["Where", eligibility.locations],
        ["Written by", writtenBy],
        ["Picked from", effectiveSource === "selected"
            ? `Your selection of ${selectedMessages.length.toLocaleString()}`
            : `All ${filteredMessages.length.toLocaleString()} filtered messages`],
        Boolean(eligibility.skipped) && ["Left alone", eligibility.skipped],
        editBeforeDelete && ["First", `Each message is overwritten with "${editBeforeDeleteText}"`],
        ["Takes", eligibility.etaMs > 0 ? `About ${formatDurationMs(eligibility.etaMs)}, one every ${secondsEach}s` : "A moment"],
    ];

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
                title={`Delete ${countLabel} from ${eligibility.locations}?`}
                subtitle="This can't be undone. Discord cannot restore deleted messages."
                confirmText={`Delete ${countLabel}`}
                cancelText="Cancel"
                variant="critical"
                onConfirm={() => {
                    void onStartPurge(rawTargets, options);
                }}
            >
                <div className="vc-mm-card vc-mm-card-danger">
                    <ScopeSummary facts={scopeFacts} />
                </div>
                <Span size="xs" className="vc-mm-msg-muted">
                    {autoRunInBackground
                        ? "This window closes and deleting continues in the background. Stop it from the corner widget."
                        : "You can close this window while it runs. Stop it from the corner widget."}
                </Span>
            </ConfirmModal>
        ));
    };

    const dashboard = (activeJob || logs.length > 0) && (
        <JobDashboard
            title="Mass delete progress"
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
    );

    return (
        <>
            {activeJob && dashboard}

            <div className="vc-mm-card">
                <div className="vc-mm-between">
                    <Heading tag="h4">Mass delete</Heading>
                    <span className="vc-mm-chip">
                        1 message every {secondsEach}s
                        {rateLimitConfig.enableJitter ? " + jitter" : ""}
                    </span>
                </div>

                <div className="vc-mm-pill-group" role="group" aria-label="Which messages">
                    <button
                        type="button"
                        aria-pressed={effectiveSource === "selected"}
                        className={`vc-mm-pill ${effectiveSource === "selected" ? "vc-mm-pill-active" : ""}`}
                        onClick={() => setTargetSource("selected")}
                        disabled={isJobActive || selectedMessages.length === 0}
                    >
                        Selected ({selectedMessages.length})
                    </button>
                    <button
                        type="button"
                        aria-pressed={effectiveSource === "filtered"}
                        className={`vc-mm-pill ${effectiveSource === "filtered" ? "vc-mm-pill-active" : ""}`}
                        onClick={() => setTargetSource("filtered")}
                        disabled={isJobActive}
                    >
                        All filtered ({filteredMessages.length})
                    </button>
                </div>

                <div className="vc-mm-stack">
                    <FormSwitch
                        title="Only delete my own messages"
                        value={onlyMine}
                        disabled={isJobActive}
                        hideBorder
                        onChange={setOnlyMine}
                    />
                    <FormSwitch
                        title="Only messages with attachments"
                        value={attachmentsOnly}
                        disabled={isJobActive}
                        hideBorder
                        onChange={setAttachmentsOnly}
                    />
                </div>

                <div className="vc-mm-field">
                    <span className="vc-mm-label">Delete speed (slower is safer for your account)</span>
                    <div className="vc-mm-pill-group" role="group" aria-label="Delete speed">
                        {([
                            ["fast", "Fast 1.0s"],
                            ["standard", "Safe 1.5s (default)"],
                            ["conservative", "Slower 2.5s"],
                            ["ultraSafe", "Ultra-safe 5.0s"],
                        ] as const).map(([key, label]) => (
                            <button
                                key={key}
                                type="button"
                                aria-pressed={activePreset === key}
                                className={`vc-mm-pill ${activePreset === key ? "vc-mm-pill-active" : ""}`}
                                onClick={() => applyPreset(key)}
                                disabled={isJobActive}
                            >
                                {label}
                            </button>
                        ))}
                    </div>
                </div>

                <FormSwitch
                    title="Run in background automatically"
                    description="Closes this window when deleting starts so you can keep chatting"
                    value={autoRunInBackground}
                    disabled={isJobActive}
                    hideBorder
                    onChange={onToggleAutoRunInBackground}
                />

                <div>
                    <Button size="small" variant="secondary" aria-expanded={showAdvanced} onClick={() => setShowAdvanced(v => !v)}>
                        {showAdvanced ? "Hide advanced" : "Advanced"}
                    </Button>
                </div>
            </div>

            {showAdvanced && (
                <div className="vc-mm-card">
                    <Heading tag="h5">Advanced pacing and delete options</Heading>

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
                                aria-label={`Delay (ms, min ${HARD_MIN_DELAY_MS})`}
                                onChange={e => {
                                    const parsed = Number(e.target.value);
                                    if (Number.isFinite(parsed)) {
                                        onUpdateRateLimitConfig(sanitizeRateLimitConfig({ ...rateLimitConfig, deleteDelayMs: parsed }));
                                    }
                                }}
                            />
                        </div>
                        <div className="vc-mm-field">
                            <span className="vc-mm-label">Max jitter (ms)</span>
                            <input
                                className="vc-mm-input"
                                type="number"
                                min={0}
                                max={5000}
                                step={50}
                                disabled={isJobActive || !rateLimitConfig.enableJitter}
                                value={rateLimitConfig.jitterMaxMs}
                                aria-label="Max jitter (ms)"
                                onChange={e => onUpdateRateLimitConfig(sanitizeRateLimitConfig({
                                    ...rateLimitConfig,
                                    jitterMaxMs: Number(e.target.value),
                                }))}
                            />
                        </div>
                        <div className="vc-mm-field">
                            <span className="vc-mm-label">Rest every (messages)</span>
                            <input
                                className="vc-mm-input"
                                type="number"
                                min={10}
                                max={1000}
                                disabled={isJobActive || !rateLimitConfig.restBreakEnabled}
                                value={rateLimitConfig.restBreakEveryCount}
                                aria-label="Rest every (messages)"
                                onChange={e => onUpdateRateLimitConfig(sanitizeRateLimitConfig({
                                    ...rateLimitConfig,
                                    restBreakEveryCount: Number(e.target.value),
                                }))}
                            />
                        </div>
                        <div className="vc-mm-field">
                            <span className="vc-mm-label">Rest length (s)</span>
                            <input
                                className="vc-mm-input"
                                type="number"
                                min={5}
                                max={600}
                                disabled={isJobActive || !rateLimitConfig.restBreakEnabled}
                                value={rateLimitConfig.restBreakDurationSec}
                                aria-label="Rest length (s)"
                                onChange={e => onUpdateRateLimitConfig(sanitizeRateLimitConfig({
                                    ...rateLimitConfig,
                                    restBreakDurationSec: Number(e.target.value),
                                }))}
                            />
                        </div>
                    </div>

                    <FormSwitch
                        title="Edit message before deleting"
                        value={editBeforeDelete}
                        disabled={isJobActive}
                        onChange={setEditBeforeDelete}
                    />
                    {editBeforeDelete && (
                        <input
                            className="vc-mm-input"
                            type="text"
                            value={editBeforeDeleteText}
                            aria-label="Text to write before deleting"
                            disabled={isJobActive}
                            onChange={e => setEditBeforeDeleteText(e.target.value)}
                            placeholder="Overwrite text before deleting..."
                            maxLength={2000}
                        />
                    )}
                    <FormSwitch
                        title="Random delay jitter and rest breaks"
                        value={rateLimitConfig.enableJitter && rateLimitConfig.restBreakEnabled}
                        disabled={isJobActive}
                        onChange={v => onUpdateRateLimitConfig(sanitizeRateLimitConfig({
                            ...rateLimitConfig,
                            enableJitter: v,
                            restBreakEnabled: v,
                        }))}
                    />
                    <FormSwitch
                        title="Dry run (simulate only)"
                        value={dryRun}
                        disabled={isJobActive}
                        hideBorder
                        onChange={setDryRun}
                    />
                </div>
            )}

            {!activeJob && dashboard}

            {!isJobActive && (
                <div className={`vc-mm-action-bar ${dryRun ? "" : "vc-mm-action-bar-danger"}`}>
                    <div className="vc-mm-action-scope" role="status">
                        <div className="vc-mm-scope-count">
                            {eligibility.eligibleCount === 0
                                ? "No messages to delete"
                                : dryRun
                                    ? `Dry run: ${countLabel}, nothing is deleted`
                                    : `${countLabel} will be deleted`}
                        </div>
                        <div className="vc-mm-msg-muted" dir="auto">
                            {eligibility.eligibleCount > 0 && (
                                <>
                                    From {eligibility.locations}
                                    {eligibility.othersCount === 0
                                        ? " · yours only"
                                        : <> · <span className="vc-mm-text-danger">{eligibility.othersCount.toLocaleString()} by other people</span></>}
                                    {eligibility.etaMs > 0 && ` · about ${formatDurationMs(eligibility.etaMs)}`}
                                </>
                            )}
                            {eligibility.skipped && `${eligibility.eligibleCount > 0 ? " · " : ""}leaving ${eligibility.skipped}`}
                        </div>
                    </div>
                    <Button
                        variant={dryRun ? "primary" : "dangerPrimary"}
                        disabled={eligibility.eligibleCount === 0}
                        onClick={handleStartClick}
                    >
                        {dryRun
                            ? `Simulate (${eligibility.eligibleCount})`
                            : `Delete ${countLabel}${needsConfirm ? "…" : ""}`}
                    </Button>
                </div>
            )}
        </>
    );
}
