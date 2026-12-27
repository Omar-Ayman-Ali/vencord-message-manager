/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Button } from "@components/Button";
import { ConfirmModal } from "@components/ConfirmModal";
import { Heading } from "@components/Heading";
import { Span } from "@components/Span";
import { openModal, React, showToast, useMemo, useState } from "@webpack/common";

import { settings } from "../settings";
import type {
    BulkEditConfig,
    BulkEditMode,
    JobLogEntry,
    JobProgress,
    ManagedMessage,
    RateLimitConfig,
} from "../types";
import { computeBulkEditContent, isMessageEditable } from "../utils/filterEngine";
import { estimateDurationMs, HARD_MIN_DELAY_MS, sanitizeRateLimitConfig } from "../utils/rateLimiter";
import { formatDurationMs, JobDashboard } from "./JobDashboard";
import { describeChannel, describeLocations, plural, ScopeSummary } from "./ScopeSummary";

interface BulkEditTabProps {
    filteredMessages: ManagedMessage[];
    selectedMessages: ManagedMessage[];
    currentUserId: string;
    rateLimitConfig: RateLimitConfig;
    onUpdateRateLimitConfig: (next: RateLimitConfig) => void;
    activeJob: JobProgress | null;
    logs: JobLogEntry[];
    isPaused: boolean;
    isJobActive: boolean;
    onStartBulkEdit: (targets: ManagedMessage[], config: BulkEditConfig) => Promise<void>;
    onPauseToggle: () => void;
    onSkipBreak: () => void;
    onCancelJob: () => void;
    onMinimize?: () => void;
    onClearLogs: () => void;
}

export function BulkEditTab({
    filteredMessages,
    selectedMessages,
    currentUserId,
    rateLimitConfig,
    onUpdateRateLimitConfig,
    activeJob,
    logs,
    isPaused,
    isJobActive,
    onStartBulkEdit,
    onPauseToggle,
    onSkipBreak,
    onCancelJob,
    onMinimize,
    onClearLogs,
}: BulkEditTabProps) {
    const [targetSource, setTargetSource] = useState<"selected" | "filtered">(
        selectedMessages.length > 0 ? "selected" : "filtered"
    );
    const [mode, setMode] = useState<BulkEditMode>("find_replace");
    const [newContent, setNewContent] = useState("[edited]");
    const [findText, setFindText] = useState("");
    const [replaceText, setReplaceText] = useState("");
    const [useRegex, setUseRegex] = useState(false);
    const [caseSensitive, setCaseSensitive] = useState(false);
    const [prefix, setPrefix] = useState("");
    const [suffix, setSuffix] = useState("");
    const [redactChar, setRedactChar] = useState("█");

    const effectiveSource = selectedMessages.length > 0 ? targetSource : "filtered";
    const rawTargets = effectiveSource === "selected" ? selectedMessages : filteredMessages;

    const editConfig: BulkEditConfig = {
        mode,
        newContent,
        findText,
        replaceText,
        useRegex,
        caseSensitive,
        prefix,
        suffix,
        redactChar,
    };

    const preview = useMemo(() => {
        const ownEditable = rawTargets.filter(m => isMessageEditable(m, currentUserId).ok);
        const rows: Array<{
            msg: ManagedMessage;
            nextContent: string;
            changed: boolean;
            error?: string;
        }> = [];
        const ready: ManagedMessage[] = [];
        let errorCount = 0;

        for (const msg of ownEditable) {
            const res = computeBulkEditContent(msg.content, editConfig);
            if (res.error) errorCount++;
            else if (res.changed) ready.push(msg);
            if (rows.length < 10) {
                rows.push({ msg, ...res });
            }
        }

        return {
            ownCount: ownEditable.length,
            nonOwnOrSystemCount: rawTargets.length - ownEditable.length,
            readyCount: ready.length,
            errorCount,
            locations: describeLocations(ready.length ? ready : rawTargets),
            etaMs: estimateDurationMs(ready.length, "edit", rateLimitConfig),
            rows,
        };
    }, [rawTargets, currentUserId, mode, newContent, findText, replaceText, useRegex, caseSensitive, prefix, suffix, redactChar, rateLimitConfig]);

    const countLabel = plural(preview.readyCount, "message");
    const skippedText = [
        preview.nonOwnOrSystemCount > 0 && `${preview.nonOwnOrSystemCount.toLocaleString()} not yours or not editable`,
        preview.errorCount > 0 && `${preview.errorCount.toLocaleString()} with errors`,
    ].filter(Boolean).join(", ");
    const needsConfirm = Boolean(settings.store.confirmBeforeMassAction);

    const scopeFacts: Parameters<typeof ScopeSummary>[0]["facts"] = [
        ["Where", preview.locations],
        ["Change", {
            find_replace: `Replace "${findText}" with "${replaceText}"`,
            replace_all: "Overwrite the whole message",
            prefix_suffix: "Add a prefix and suffix",
            redact: "Redact every character",
        }[mode]],
        ["Picked from", effectiveSource === "selected"
            ? `Your selection of ${selectedMessages.length.toLocaleString()}`
            : `All ${filteredMessages.length.toLocaleString()} filtered messages`],
        Boolean(skippedText) && ["Left alone", skippedText],
        ["Takes", preview.etaMs > 0 ? `About ${formatDurationMs(preview.etaMs)}, one every ${rateLimitConfig.editDelayMs}ms` : "A moment"],
    ];

    const handleStart = () => {
        if (preview.readyCount === 0) {
            showToast({ text: "No editable messages would change with these rules.", variant: "critical" });
            return;
        }
        if (!settings.store.confirmBeforeMassAction) {
            void onStartBulkEdit(rawTargets, editConfig);
            return;
        }
        openModal(props => (
            <ConfirmModal
                {...props}
                title={`Overwrite ${countLabel} in ${preview.locations}?`}
                subtitle="This can't be undone. The original text is replaced on Discord."
                confirmText={`Edit ${countLabel}`}
                cancelText="Cancel"
                variant="critical"
                onConfirm={() => {
                    void onStartBulkEdit(rawTargets, editConfig);
                }}
            >
                <div className="vc-mm-card vc-mm-card-danger">
                    <ScopeSummary facts={scopeFacts} />
                </div>
            </ConfirmModal>
        ));
    };

    const dashboard = (activeJob || logs.length > 0) && (
        <JobDashboard
            title="Bulk edit progress"
            progress={activeJob ?? {
                kind: "bulk_edit",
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
        />
    );

    return (
        <>
            {activeJob && dashboard}

            <div className="vc-mm-card">
                <div className="vc-mm-between">
                    <Heading tag="h4">Edit your own messages</Heading>
                    <div className="vc-mm-row">
                        <span className="vc-mm-label">Edit delay (ms)</span>
                        <input
                            className="vc-mm-input"
                            style={{ width: 100 }}
                            type="number"
                            aria-label="Edit delay in milliseconds"
                            min={HARD_MIN_DELAY_MS}
                            max={60000}
                            step={100}
                            disabled={isJobActive}
                            value={rateLimitConfig.editDelayMs}
                            onChange={e => onUpdateRateLimitConfig(sanitizeRateLimitConfig({
                                ...rateLimitConfig,
                                editDelayMs: Number(e.target.value),
                            }))}
                        />
                    </div>
                </div>

                <div className="vc-mm-pill-group">
                    <button
                        type="button"
                        aria-pressed={effectiveSource === "selected"}
                        className={`vc-mm-pill ${effectiveSource === "selected" ? "vc-mm-pill-active" : ""}`}
                        disabled={isJobActive || selectedMessages.length === 0}
                        onClick={() => setTargetSource("selected")}
                    >
                        Selected ({selectedMessages.length})
                    </button>
                    <button
                        type="button"
                        aria-pressed={effectiveSource === "filtered"}
                        className={`vc-mm-pill ${effectiveSource === "filtered" ? "vc-mm-pill-active" : ""}`}
                        disabled={isJobActive}
                        onClick={() => setTargetSource("filtered")}
                    >
                        All filtered ({filteredMessages.length})
                    </button>
                </div>

                <div className="vc-mm-pill-group">
                    {([
                        ["find_replace", "Find and replace"],
                        ["replace_all", "Overwrite"],
                        ["prefix_suffix", "Prefix and suffix"],
                        ["redact", "Redact"],
                    ] as const).map(([key, label]) => (
                        <button
                            key={key}
                            type="button"
                            aria-pressed={mode === key}
                            className={`vc-mm-pill ${mode === key ? "vc-mm-pill-active" : ""}`}
                            disabled={isJobActive}
                            onClick={() => setMode(key)}
                        >
                            {label}
                        </button>
                    ))}
                </div>

                {mode === "replace_all" && (
                    <div className="vc-mm-field">
                        <span className="vc-mm-label">New text for every message</span>
                        <textarea
                            className="vc-mm-textarea"
                            value={newContent}
                            aria-label="New text for every message"
                            disabled={isJobActive}
                            maxLength={2000}
                            onChange={e => setNewContent(e.target.value)}
                        />
                    </div>
                )}

                {mode === "find_replace" && (
                    <>
                        <div className="vc-mm-row">
                            <div className="vc-mm-field vc-mm-field-grow">
                                <span className="vc-mm-label">Find</span>
                                <input
                                    className="vc-mm-input"
                                    type="text"
                                    value={findText}
                                    aria-label="Find"
                                    disabled={isJobActive}
                                    onChange={e => setFindText(e.target.value)}
                                    placeholder={useRegex ? "Regex pattern..." : "Text to find..."}
                                />
                            </div>
                            <div className="vc-mm-field vc-mm-field-grow">
                                <span className="vc-mm-label">Replace with</span>
                                <input
                                    className="vc-mm-input"
                                    type="text"
                                    value={replaceText}
                                    aria-label="Replace with"
                                    disabled={isJobActive}
                                    onChange={e => setReplaceText(e.target.value)}
                                    placeholder="Replacement text..."
                                />
                            </div>
                        </div>
                        <div className="vc-mm-row">
                            <label className="vc-mm-chip" style={{ cursor: "pointer" }}>
                                <input
                                    type="checkbox"
                                    checked={useRegex}
                                    disabled={isJobActive}
                                    onChange={e => setUseRegex(e.target.checked)}
                                />
                                Regular expression
                            </label>
                            <label className="vc-mm-chip" style={{ cursor: "pointer" }}>
                                <input
                                    type="checkbox"
                                    checked={caseSensitive}
                                    disabled={isJobActive}
                                    onChange={e => setCaseSensitive(e.target.checked)}
                                />
                                Case sensitive
                            </label>
                        </div>
                    </>
                )}

                {mode === "prefix_suffix" && (
                    <div className="vc-mm-row">
                        <div className="vc-mm-field vc-mm-field-grow">
                            <span className="vc-mm-label">Prefix</span>
                            <input
                                className="vc-mm-input"
                                type="text"
                                value={prefix}
                                aria-label="Prefix"
                                disabled={isJobActive}
                                onChange={e => setPrefix(e.target.value)}
                            />
                        </div>
                        <div className="vc-mm-field vc-mm-field-grow">
                            <span className="vc-mm-label">Suffix</span>
                            <input
                                className="vc-mm-input"
                                type="text"
                                value={suffix}
                                aria-label="Suffix"
                                disabled={isJobActive}
                                onChange={e => setSuffix(e.target.value)}
                            />
                        </div>
                    </div>
                )}

                {mode === "redact" && (
                    <div className="vc-mm-field" style={{ maxWidth: 180 }}>
                        <span className="vc-mm-label">Redaction character</span>
                        <input
                            className="vc-mm-input"
                            type="text"
                            value={redactChar}
                            aria-label="Redaction character"
                            disabled={isJobActive}
                            maxLength={2}
                            onChange={e => setRedactChar(e.target.value)}
                        />
                    </div>
                )}
            </div>

            <div className="vc-mm-card vc-mm-card-danger">
                <div className="vc-mm-between">
                    <Span size="sm">
                        <strong>{preview.readyCount.toLocaleString()}</strong> of {preview.ownCount.toLocaleString()} editable messages will change
                        {skippedText ? ` · ${skippedText}` : ""}
                        {preview.etaMs > 0 ? ` · about ${formatDurationMs(preview.etaMs)}` : ""}
                    </Span>
                    <Button
                        variant="dangerPrimary"
                        disabled={isJobActive || preview.readyCount === 0}
                        onClick={handleStart}
                    >
                        Edit {countLabel}{needsConfirm ? "…" : ""}
                    </Button>
                </div>

                {preview.rows.length > 0 && (
                    <table className="vc-mm-diff-table">
                        <thead>
                            <tr>
                                <th>Channel</th>
                                <th>Before</th>
                                <th>After (preview)</th>
                            </tr>
                        </thead>
                        <tbody>
                            {preview.rows.map(({ msg, nextContent: nextText, changed, error }) => (
                                <tr key={msg.id}>
                                    <td dir="auto">{describeChannel(msg)}</td>
                                    <td dir="auto">{msg.content || "[empty]"}</td>
                                    <td dir="auto">
                                        {error ? (
                                            <span className="vc-mm-log-error">{error}</span>
                                        ) : changed ? (
                                            <span className="vc-mm-log-success">{nextText || "[empty]"}</span>
                                        ) : (
                                            <span className="vc-mm-msg-muted">[Unchanged]</span>
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </div>

            {!activeJob && dashboard}
        </>
    );
}
