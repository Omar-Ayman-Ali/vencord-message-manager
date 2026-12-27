/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Button } from "@components/Button";
import { Heading } from "@components/Heading";
import { Span } from "@components/Span";
import { React, useState } from "@webpack/common";

import type { JobLogEntry, JobPhase, JobProgress } from "../types";

export function formatDurationMs(ms: number): string {
    if (!Number.isFinite(ms) || ms <= 0) return "0s";
    const totalSec = Math.ceil(ms / 1000);
    const hours = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    if (hours > 0) return `${hours}h ${mins}m ${secs}s`;
    if (mins > 0) return `${mins}m ${secs}s`;
    return `${secs}s`;
}

const PHASE_LABELS: Record<JobPhase, string> = {
    idle: "Idle",
    running: "Running",
    paused: "Paused",
    rate_limited: "Rate limited, waiting",
    resting: "Safety rest break",
    completed: "Completed",
    cancelled: "Stopped",
    error: "Error",
};

const DONE_VERBS: Partial<Record<JobProgress["kind"], string>> = {
    purge: "deleted",
    bulk_edit: "edited",
};

const STOP_LABELS: Partial<Record<JobProgress["kind"], string>> = {
    purge: "Stop deleting",
    bulk_edit: "Stop editing",
};

interface JobDashboardProps {
    title: string;
    progress: JobProgress;
    logs: JobLogEntry[];
    isPaused: boolean;
    onPauseToggle: () => void;
    onSkipBreak?: () => void;
    onCancel: () => void;
    onMinimize?: () => void;
    onClearLogs?: () => void;
    dangerFill?: boolean;
}

export function JobDashboard({
    title,
    progress,
    logs,
    isPaused,
    onPauseToggle,
    onSkipBreak,
    onCancel,
    onMinimize,
    onClearLogs,
    dangerFill = false,
}: JobDashboardProps) {
    const [showLogs, setShowLogs] = useState(false);

    const isActive =
        progress.phase === "running"
        || progress.phase === "paused"
        || progress.phase === "rate_limited"
        || progress.phase === "resting";

    const hasKnownTotal = progress.total > 0 && progress.total >= progress.processed;
    const percent = hasKnownTotal
        ? Math.min(100, Math.round((progress.processed / progress.total) * 100))
        : isActive
            ? 100
            : 0;

    const fillClass =
        progress.phase === "rate_limited" || progress.phase === "resting"
            ? "vc-mm-progress-fill vc-mm-progress-fill-warn"
            : progress.phase === "completed"
                ? "vc-mm-progress-fill vc-mm-progress-fill-success"
                : dangerFill
                    ? "vc-mm-progress-fill vc-mm-progress-fill-danger"
                    : "vc-mm-progress-fill";

    return (
        <div className="vc-mm-card">
            <div className="vc-mm-between">
                <div className="vc-mm-row">
                    <Heading tag="h5">{title}</Heading>
                    <span className="vc-mm-chip" role="status">
                        {PHASE_LABELS[progress.phase]}
                        {progress.phase === "rate_limited" && progress.waitRemainingMs > 0
                            ? ` (${(progress.waitRemainingMs / 1000).toFixed(1)}s)`
                            : ""}
                        {progress.phase === "resting" && progress.restRemainingSec > 0
                            ? ` (${progress.restRemainingSec}s)`
                            : ""}
                    </span>
                </div>

                <div className="vc-mm-row">
                    {logs.length > 0 && (
                        <Button size="xs" variant="secondary" onClick={() => setShowLogs(v => !v)}>
                            {showLogs ? "Hide log" : `Log (${logs.length})`}
                        </Button>
                    )}
                    {isActive && (
                        <>
                            {onMinimize && (
                                <Button size="small" variant="secondary" onClick={onMinimize}>
                                    Background
                                </Button>
                            )}
                            <Button size="small" variant="secondary" onClick={onPauseToggle}>
                                {isPaused ? "Resume" : "Pause"}
                            </Button>
                            {progress.phase === "resting" && onSkipBreak && (
                                <Button size="small" variant="secondary" onClick={onSkipBreak}>
                                    Skip break
                                </Button>
                            )}
                            <Button size="small" variant={progress.kind === "fetch" ? "secondary" : "dangerPrimary"} onClick={onCancel}>
                                {STOP_LABELS[progress.kind] ?? "Stop"}
                            </Button>
                        </>
                    )}
                </div>
            </div>

            {progress.kind !== "fetch" && progress.phase !== "idle" && (
                <div
                    className="vc-mm-progress-track"
                    role="progressbar"
                    aria-label={title}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={percent}
                >
                    <div className={fillClass} style={{ width: `${percent}%` }} />
                </div>
            )}

            {progress.phase !== "idle" && (
                <div className="vc-mm-between">
                    <Span size="sm">
                        {progress.kind === "fetch"
                            ? <>Loaded <strong>{progress.processed.toLocaleString()}</strong> messages</>
                            : (
                                <>
                                    <strong>{progress.processed.toLocaleString()}</strong> of {progress.total.toLocaleString()} ({percent}%)
                                    {" · "}<strong>{progress.succeeded.toLocaleString()}</strong> {DONE_VERBS[progress.kind] ?? "done"}
                                    {progress.skipped > 0 ? <> · {progress.skipped.toLocaleString()} skipped</> : null}
                                    {progress.failed > 0 ? <> · <span className="vc-mm-text-danger">{progress.failed.toLocaleString()} failed</span></> : null}
                                    {progress.rateLimitHits > 0 ? <> · rate limited {progress.rateLimitHits}×</> : null}
                                </>
                            )}
                    </Span>
                    <Span size="xs" className="vc-mm-msg-muted">
                        {isActive && progress.etaMs > 0 ? `About ${formatDurationMs(progress.etaMs)} left` : ""}
                    </Span>
                </div>
            )}

            {progress.currentItemLabel && (
                <Span size="xs" className="vc-mm-msg-muted vc-mm-ellipsis" dir="auto">
                    {progress.currentItemLabel}
                </Span>
            )}

            {progress.errorMessage && (
                <div className="vc-mm-banner vc-mm-banner-danger">{progress.errorMessage}</div>
            )}

            {showLogs && logs.length > 0 && (
                <>
                    {onClearLogs && !isActive && (
                        <div className="vc-mm-between">
                            <span className="vc-mm-label">Activity log</span>
                            <Button size="xs" variant="secondary" onClick={onClearLogs}>
                                Clear
                            </Button>
                        </div>
                    )}
                    <div className="vc-mm-log-box" tabIndex={0} role="log" aria-label="Activity log">
                        {logs.slice(-80).map(entry => (
                            <div key={entry.id} dir="auto" className={`vc-mm-log-${entry.level}`}>
                                [{new Date(entry.timestamp).toLocaleTimeString()}] {entry.message}
                            </div>
                        ))}
                    </div>
                </>
            )}
        </div>
    );
}
