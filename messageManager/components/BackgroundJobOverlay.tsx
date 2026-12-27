/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { LazyComponent } from "@utils/lazyReact";
import { createRoot, React } from "@webpack/common";
import type { ReactNode } from "react";
import type { Root } from "react-dom/client";

import type { JobProgress } from "../types";
import {
    cancelActiveJob,
    dismissFloatingPill,
    skipRestBreak,
    toggleFloatingPillCollapsed,
    togglePauseJob,
    useBackgroundJobState,
} from "../utils/backgroundRunner";
import { formatJobHeadline } from "../utils/jobState";
import { formatDurationMs } from "./JobDashboard";
import { openMessageManagerModal } from "./MessageManagerModal";

let overlayRoot: Root | null = null;
let overlayContainer: HTMLDivElement | null = null;

const OverlayErrorBoundary = LazyComponent(() => {
    return class BackgroundOverlayErrorBoundary extends React.PureComponent<
        { children: ReactNode; },
        { hasError: boolean; }
    > {
        state = { hasError: false };

        static getDerivedStateFromError() {
            return { hasError: true };
        }

        componentDidCatch() {
            // Suppress unhandled overlay crashes so Discord UI stays responsive
        }

        render() {
            if (this.state.hasError) return null;
            return this.props.children;
        }
    };
});

function getDotClass(job: JobProgress, isActive: boolean): string {
    if (!isActive) {
        return job.phase === "completed"
            ? "vc-mm-bg-dot vc-mm-bg-dot-success"
            : "vc-mm-bg-dot vc-mm-bg-dot-muted";
    }
    if (job.phase === "paused" || job.phase === "rate_limited" || job.phase === "resting") {
        return "vc-mm-bg-dot vc-mm-bg-dot-warn vc-mm-bg-dot-pulse";
    }
    if (job.kind === "purge") {
        return "vc-mm-bg-dot vc-mm-bg-dot-danger vc-mm-bg-dot-pulse";
    }
    return "vc-mm-bg-dot vc-mm-bg-dot-brand vc-mm-bg-dot-pulse";
}

function getFillClass(job: JobProgress, isActive: boolean): string {
    if (job.phase === "rate_limited" || job.phase === "resting" || job.phase === "paused") {
        return "vc-mm-bg-fill vc-mm-bg-fill-warn";
    }
    if (job.phase === "completed") {
        return "vc-mm-bg-fill vc-mm-bg-fill-success";
    }
    if ((job.kind === "fetch" || job.kind === "discover_dms") && isActive) {
        return "vc-mm-bg-fill vc-mm-bg-fill-indeterminate";
    }
    if (job.kind === "purge") {
        return "vc-mm-bg-fill vc-mm-bg-fill-danger";
    }
    return "vc-mm-bg-fill";
}

function getCollapsedText(job: JobProgress, isActive: boolean): string {
    if (!isActive) {
        if (job.phase === "completed") return `Done: ${job.succeeded.toLocaleString()}`;
        if (job.phase === "cancelled") return "Stopped";
        return "Error";
    }
    switch (job.kind) {
        case "purge":
            return `Deleting ${job.processed}/${job.total}`;
        case "fetch":
            return `Loading ${job.processed.toLocaleString()}`;
        case "bulk_edit":
            return `Editing ${job.processed}/${job.total}`;
        case "export":
            return `Exporting ${job.processed}/${job.total}`;
        case "discover_dms":
            return `Found ${job.succeeded.toLocaleString()} DMs`;
    }
}

function getRightStatusText(job: JobProgress): string {
    switch (job.phase) {
        case "paused":
            return "Paused";
        case "rate_limited":
            return `429 wait ${(job.waitRemainingMs / 1000).toFixed(1)}s`;
        case "resting":
            return `Rest ${job.restRemainingSec}s`;
        case "running":
            return job.etaMs > 0 ? `~${formatDurationMs(job.etaMs)}` : "Running";
        case "completed": {
            const noun = job.kind === "purge"
                ? "deleted"
                : job.kind === "bulk_edit"
                    ? "edited"
                    : job.kind === "export"
                        ? "msgs"
                        : job.kind === "discover_dms"
                            ? "DMs found"
                            : "loaded";
            return `Done • ${job.succeeded.toLocaleString()} ${noun}`;
        }
        case "cancelled":
            return "Cancelled";
        case "error":
            return "Error";
        default:
            return "";
    }
}

function getFinishedHeadline(job: JobProgress, scopeLabel: string): string {
    const noun = job.kind === "purge"
        ? "Delete"
        : job.kind === "bulk_edit"
            ? "Edit"
            : job.kind === "export"
                ? "Export"
                : job.kind === "discover_dms"
                    ? "Scan"
                    : "Load";
    const outcome = job.phase === "completed" ? "finished" : job.phase === "cancelled" ? "stopped" : "failed";
    const label = scopeLabel.trim();
    return label && job.kind !== "export" && job.kind !== "discover_dms"
        ? `${noun} ${outcome} • ${label}`
        : `${noun} ${outcome}`;
}

function BackgroundJobOverlayContent() {
    const state = useBackgroundJobState();
    const job = state.activeJob;

    if (state.modalOpen || !job || job.phase === "idle" || (!state.isActive && state.pillDismissed)) {
        return null;
    }

    const { isActive } = state;
    const dotClass = getDotClass(job, isActive);

    if (state.pillCollapsed) {
        return (
            <div className="vc-mm-bg-chip" role="status" aria-live="polite">
                <span className={dotClass} />
                <button
                    type="button"
                    className="vc-mm-bg-chipBtn"
                    onClick={toggleFloatingPillCollapsed}
                    title="Expand background progress"
                    dir="auto"
                >
                    {getCollapsedText(job, isActive)}
                </button>
                <button
                    type="button"
                    className="vc-mm-bg-iconBtn"
                    onClick={() => openMessageManagerModal({ resumeJob: true })}
                    title="Open Message Manager"
                    aria-label="Open Message Manager"
                >
                    ↗
                </button>
                {isActive && (
                    <button
                        type="button"
                        className="vc-mm-bg-btn vc-mm-bg-btn-danger"
                        onClick={cancelActiveJob}
                    >
                        Stop
                    </button>
                )}
            </div>
        );
    }

    const hasKnownTotal = job.total > 0 && job.total >= job.processed;
    const percent = job.phase === "completed"
        ? 100
        : hasKnownTotal
            ? Math.min(100, Math.round((job.processed / job.total) * 100))
            : isActive
                ? 100
                : 0;

    const leftText = job.kind === "fetch"
        ? `Loaded ${job.processed.toLocaleString()} msg(s)`
        : job.kind === "discover_dms"
            ? `${job.succeeded.toLocaleString()} DMs found`
            : `${job.processed.toLocaleString()} / ${job.total.toLocaleString()} (${percent}%)`;

    const headline = isActive
        ? formatJobHeadline(job.kind, job, state.jobScopeLabel)
        : getFinishedHeadline(job, state.jobScopeLabel);
    const subDetail = job.kind === "export" && state.exportPackingStatus
        ? state.exportPackingStatus
        : job.currentItemLabel;

    return (
        <div className="vc-mm-bg-card" role="status" aria-live="polite">
            <div className="vc-mm-bg-header">
                <div className="vc-mm-bg-titleRow">
                    <span className={dotClass} />
                    <span className="vc-mm-bg-title" title={headline} dir="auto">{headline}</span>
                </div>
                <div className="vc-mm-bg-headerBtns">
                    <button
                        type="button"
                        className="vc-mm-bg-iconBtn"
                        onClick={toggleFloatingPillCollapsed}
                        title="Minimize to pill"
                        aria-label="Minimize"
                    >
                        −
                    </button>
                    {!isActive && (
                        <button
                            type="button"
                            className="vc-mm-bg-iconBtn"
                            onClick={dismissFloatingPill}
                            title="Dismiss"
                            aria-label="Dismiss"
                        >
                            ×
                        </button>
                    )}
                </div>
            </div>

            <div className="vc-mm-bg-progress">
                <div className={getFillClass(job, isActive)} style={{ width: `${percent}%` }} />
            </div>

            <div className="vc-mm-bg-meta">
                <span>{leftText}</span>
                <span>{getRightStatusText(job)}</span>
            </div>

            {subDetail && (
                <div className="vc-mm-bg-subdetail" title={subDetail} dir="auto">
                    {subDetail}
                </div>
            )}

            <div className="vc-mm-bg-actions">
                {isActive ? (
                    <>
                        <button
                            type="button"
                            className="vc-mm-bg-btn"
                            onClick={togglePauseJob}
                        >
                            {state.isPaused ? "Resume" : "Pause"}
                        </button>
                        {job.phase === "resting" && (
                            <button
                                type="button"
                                className="vc-mm-bg-btn"
                                onClick={skipRestBreak}
                            >
                                Skip break
                            </button>
                        )}
                        <button
                            type="button"
                            className="vc-mm-bg-btn"
                            onClick={() => openMessageManagerModal({ resumeJob: true })}
                        >
                            Open
                        </button>
                        <button
                            type="button"
                            className="vc-mm-bg-btn vc-mm-bg-btn-danger"
                            onClick={cancelActiveJob}
                        >
                            Stop
                        </button>
                    </>
                ) : (
                    <>
                        <button
                            type="button"
                            className="vc-mm-bg-btn"
                            onClick={() => openMessageManagerModal({ resumeJob: true })}
                        >
                            Open
                        </button>
                        <button
                            type="button"
                            className="vc-mm-bg-btn"
                            onClick={dismissFloatingPill}
                        >
                            Dismiss
                        </button>
                    </>
                )}
            </div>
        </div>
    );
}

export function mountBackgroundJobOverlay(): void {
    if (typeof document === "undefined") return;

    if (!overlayContainer || !overlayContainer.isConnected) {
        const existing = document.getElementById("vc-mm-bg-overlay-root");
        if (existing instanceof HTMLDivElement) {
            overlayContainer = existing;
        } else {
            overlayContainer = document.createElement("div");
            overlayContainer.id = "vc-mm-bg-overlay-root";
            document.body.appendChild(overlayContainer);
        }
    }

    if (!overlayRoot) {
        overlayRoot = createRoot(overlayContainer);
    }

    overlayRoot.render(
        <OverlayErrorBoundary>
            <BackgroundJobOverlayContent />
        </OverlayErrorBoundary>
    );
}

export function unmountBackgroundJobOverlay(): void {
    try {
        overlayRoot?.unmount();
    } catch {
        // Ignore unmount error during teardown
    }
    overlayRoot = null;
    overlayContainer?.remove();
    overlayContainer = null;
}
