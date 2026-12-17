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
        let readyCount = 0;
        let errorCount = 0;

        for (const msg of ownEditable) {
            const res = computeBulkEditContent(msg.content, editConfig);
            if (res.error) errorCount++;
            else if (res.changed) readyCount++;
            if (rows.length < 10) {
                rows.push({ msg, ...res });
            }
        }

        return {
            ownCount: ownEditable.length,
            nonOwnOrSystemCount: rawTargets.length - ownEditable.length,
            readyCount,
            errorCount,
            etaMs: estimateDurationMs(readyCount, "edit", rateLimitConfig),
            rows,
        };
    }, [rawTargets, currentUserId, mode, newContent, findText, replaceText, useRegex, caseSensitive, prefix, suffix, redactChar, rateLimitConfig]);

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
                title="Confirm Bulk Edit"
                subtitle="This will overwrite your selected messages on Discord."
                confirmText={`Edit ${preview.readyCount} Message${preview.readyCount === 1 ? "" : "s"}`}
                cancelText="Cancel"
                variant="primary"
                onConfirm={() => {
                    void onStartBulkEdit(rawTargets, editConfig);
                }}
            >
                <div className="vc-mm-card">
                    <Span size="sm">
                        Editable messages affected: <strong>{preview.readyCount}</strong>
                    </Span>
                    <Span size="sm">
                        Rate limit pacing: <strong>1 edit per {rateLimitConfig.editDelayMs}ms</strong> • Est.{" "}
                        <strong>~{formatDurationMs(preview.etaMs)}</strong>
                    </Span>
                </div>
            </ConfirmModal>
        ));
    };

    return (
        <>
            <div className="vc-mm-card">
                <div className="vc-mm-between">
                    <Heading tag="h4">Bulk Edit Rules (Own Messages Only)</Heading>
                    <div className="vc-mm-row">
                        <span className="vc-mm-label">Edit Delay (ms)</span>
                        <input
                            className="vc-mm-input"
                            style={{ width: 100 }}
                            type="number"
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
                        className={`vc-mm-pill ${effectiveSource === "selected" ? "vc-mm-pill-active" : ""}`}
                        disabled={isJobActive || selectedMessages.length === 0}
                        onClick={() => setTargetSource("selected")}
                    >
                        Selected ({selectedMessages.length})
                    </button>
                    <button
                        type="button"
                        className={`vc-mm-pill ${effectiveSource === "filtered" ? "vc-mm-pill-active" : ""}`}
                        disabled={isJobActive}
                        onClick={() => setTargetSource("filtered")}
                    >
                        All Filtered ({filteredMessages.length})
                    </button>
                </div>

                <div className="vc-mm-pill-group">
                    {([
                        ["find_replace", "Find & Replace"],
                        ["replace_all", "Overwrite Content"],
                        ["prefix_suffix", "Add Prefix / Suffix"],
                        ["redact", "Redact Characters"],
                    ] as const).map(([key, label]) => (
                        <button
                            key={key}
                            type="button"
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
                        <span className="vc-mm-label">New Content for All Editable Messages</span>
                        <textarea
                            className="vc-mm-textarea"
                            value={newContent}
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
                                    disabled={isJobActive}
                                    onChange={e => setFindText(e.target.value)}
                                    placeholder={useRegex ? "Regex pattern..." : "Text to find..."}
                                />
                            </div>
                            <div className="vc-mm-field vc-mm-field-grow">
                                <span className="vc-mm-label">Replace With</span>
                                <input
                                    className="vc-mm-input"
                                    type="text"
                                    value={replaceText}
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
                                Regular Expression
                            </label>
                            <label className="vc-mm-chip" style={{ cursor: "pointer" }}>
                                <input
                                    type="checkbox"
                                    checked={caseSensitive}
                                    disabled={isJobActive}
                                    onChange={e => setCaseSensitive(e.target.checked)}
                                />
                                Case Sensitive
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
                                disabled={isJobActive}
                                onChange={e => setSuffix(e.target.value)}
                            />
                        </div>
                    </div>
                )}

                {mode === "redact" && (
                    <div className="vc-mm-field" style={{ maxWidth: 180 }}>
                        <span className="vc-mm-label">Redaction Character</span>
                        <input
                            className="vc-mm-input"
                            type="text"
                            value={redactChar}
                            disabled={isJobActive}
                            maxLength={2}
                            onChange={e => setRedactChar(e.target.value)}
                        />
                    </div>
                )}
            </div>

            <div className="vc-mm-card">
                <div className="vc-mm-between">
                    <Span size="sm">
                        Editable own messages: <strong>{preview.ownCount}</strong> •
                        Will change: <strong>{preview.readyCount}</strong> •
                        Non-own skipped: <strong>{preview.nonOwnOrSystemCount}</strong> •
                        ETA: <strong>~{formatDurationMs(preview.etaMs)}</strong>
                    </Span>
                    <Button
                        variant="primary"
                        disabled={isJobActive || preview.readyCount === 0}
                        onClick={handleStart}
                    >
                        Start Bulk Edit ({preview.readyCount})
                    </Button>
                </div>

                {preview.rows.length > 0 && (
                    <table className="vc-mm-diff-table">
                        <thead>
                            <tr>
                                <th>Channel</th>
                                <th>Before</th>
                                <th>After (Preview)</th>
                            </tr>
                        </thead>
                        <tbody>
                            {preview.rows.map(({ msg, nextContent: nextText, changed, error }) => (
                                <tr key={msg.id}>
                                    <td>#{msg.channelName || msg.channelId}</td>
                                    <td>{msg.content || "[empty]"}</td>
                                    <td>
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

            {(activeJob || logs.length > 0) && (
                <JobDashboard
                    title="Bulk Edit Progress"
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
            )}
        </>
    );
}
