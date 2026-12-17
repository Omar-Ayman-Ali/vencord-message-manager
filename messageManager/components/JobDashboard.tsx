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
    rate_limited: "Rate Limited — Waiting",
    resting: "Safety Rest Break",
    completed: "Completed",
    cancelled: "Cancelled",
    error: "Error",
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
                    <span className="vc-mm-chip">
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
                            {showLogs ? "Hide Log" : `Log (${logs.length})`}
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
                                    Skip Break
                                </Button>
                            )}
                            <Button size="small" variant="dangerPrimary" onClick={onCancel}>
                                Stop
                            </Button>
                        </>
                    )}
                </div>
            </div>

            {progress.kind !== "fetch" && (
                <div className="vc-mm-progress-track">
                    <div className={fillClass} style={{ width: `${percent}%` }} />
                </div>
            )}

            <div className="vc-mm-between">
                <Span size="xs" className="vc-mm-msg-muted">
                    {progress.kind === "fetch"
                        ? <>Loaded: <strong>{progress.processed.toLocaleString()}</strong> message(s)</>
                        : (
                            <>
                                <strong>{progress.processed}</strong> / {progress.total} ({percent}%) •
                                Done: <strong>{progress.succeeded}</strong>
                                {progress.skipped > 0 ? <> • Skipped: <strong>{progress.skipped}</strong></> : null}
                                {progress.failed > 0 ? <> • Failed: <strong>{progress.failed}</strong></> : null}
                                {progress.rateLimitHits > 0 ? <> • 429s: <strong>{progress.rateLimitHits}</strong></> : null}
                            </>
                        )}
                </Span>
                <Span size="xs" className="vc-mm-msg-muted">
                    {isActive && progress.etaMs > 0 ? `ETA ~${formatDurationMs(progress.etaMs)}` : ""}
                </Span>
            </div>

            {progress.currentItemLabel && (
                <Span size="xs" className="vc-mm-msg-muted">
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
                            <span className="vc-mm-label">Activity Log</span>
                            <Button size="xs" variant="secondary" onClick={onClearLogs}>
                                Clear
                            </Button>
                        </div>
                    )}
                    <div className="vc-mm-log-box">
                        {logs.slice(-80).map(entry => (
                            <div key={entry.id} className={`vc-mm-log-${entry.level}`}>
                                [{new Date(entry.timestamp).toLocaleTimeString()}] {entry.message}
                            </div>
                        ))}
                    </div>
                </>
            )}
        </div>
    );
}
