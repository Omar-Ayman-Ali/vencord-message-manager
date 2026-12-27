/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Button } from "@components/Button";
import { FormSwitch } from "@components/FormSwitch";
import { Heading } from "@components/Heading";
import { Span } from "@components/Span";
import { React, showToast, useCallback, useEffect, useMemo, useRef, useState } from "@webpack/common";

import type { DmDiscoveryDepth, ExportFormat } from "../types";
import {
    cancelActiveJob,
    clearCachedDiscoveredDms,
    clearJobLogs,
    type ExportAllDmsJobOptions,
    mergeImportedDmChannels,
    packageAndSaveBatch,
    refreshKnownDmChannels,
    resolveAndAddManualDmIds,
    skipRestBreak,
    startDiscoverClosedDmsJob,
    startExportAllDmsJob,
    togglePauseJob,
    useBackgroundJobState,
} from "../utils/backgroundRunner";
import {
    extractDmChannelsFromDataPackageZip,
    extractDmChannelsFromIndexJson,
} from "../utils/dataPackage";
import { JobDashboard } from "./JobDashboard";

interface ExportAllDmsCardProps {
    currentUsername?: string;
    onMinimize?: () => void;
    onOpenMessagesTab?: () => void;
}

export function ExportAllDmsCard({
    currentUsername,
    onMinimize,
    onOpenMessagesTab,
}: ExportAllDmsCardProps) {
    const jobState = useBackgroundJobState();
    const isJobActive = jobState.isActive;
    const activeJob = jobState.activeJob?.kind === "export" || jobState.activeJob?.kind === "discover_dms"
        ? jobState.activeJob
        : null;
    const packingStatus = jobState.exportPackingStatus;
    const partialBatch = jobState.partialExportBatch;
    const allDms = jobState.discoveredDms;

    const [includeGroups, setIncludeGroups] = useState(false);
    const [excludedIds, setExcludedIds] = useState<Set<string>>(() => new Set());
    const [showPeoplePicker, setShowPeoplePicker] = useState(false);
    const [peopleQuery, setPeopleQuery] = useState("");
    const [outputMode, setOutputMode] = useState<"single_file" | "zip">("single_file");
    const [innerFormat, setInnerFormat] = useState<Exclude<ExportFormat, "zip">>("html");
    const [htmlTheme, setHtmlTheme] = useState<"dark" | "light">("dark");
    const [bundleMedia, setBundleMedia] = useState(true);
    const [maxMediaSizeMb, setMaxMediaSizeMb] = useState(50);
    const [refreshing, setRefreshing] = useState(false);

    const [scanDepth, setScanDepth] = useState<DmDiscoveryDepth>("fast");
    const [showManualAdd, setShowManualAdd] = useState(false);
    const [manualIdInput, setManualIdInput] = useState("");
    const [resolvingManual, setResolvingManual] = useState(false);
    const [importingPackage, setImportingPackage] = useState(false);
    const packageFileRef = useRef<HTMLInputElement | null>(null);

    const refreshList = useCallback(async () => {
        setRefreshing(true);
        try {
            await refreshKnownDmChannels();
        } finally {
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        void refreshList();
    }, [refreshList]);

    const dmCounts = useMemo(() => {
        let direct = 0;
        let group = 0;
        let extraClosed = 0;
        for (const ch of allDms) {
            if (ch.isGroupDm) group++;
            else direct++;
            if (ch.discoverySource && ch.discoverySource !== "open") extraClosed++;
        }
        return { direct, group, extraClosed };
    }, [allDms]);

    const eligibleDms = useMemo(() => {
        return allDms.filter(ch => includeGroups || !ch.isGroupDm);
    }, [allDms, includeGroups]);

    const selectedDms = useMemo(() => {
        return eligibleDms.filter(ch => !excludedIds.has(ch.id));
    }, [eligibleDms, excludedIds]);

    const visiblePeople = useMemo(() => {
        const q = peopleQuery.trim().toLowerCase();
        if (!q) return eligibleDms;
        return eligibleDms.filter(ch => ch.name.toLowerCase().includes(q) || ch.id.includes(q));
    }, [eligibleDms, peopleQuery]);

    const jobOptions: ExportAllDmsJobOptions = {
        currentUsername,
        outputMode,
        innerFormat,
        htmlTheme,
        bundleMedia: innerFormat === "html" || outputMode === "zip" ? bundleMedia : false,
        maxMediaSizeMb,
    };

    const handleSaveLoaded = async () => {
        if (!partialBatch) return;
        try {
            await packageAndSaveBatch(partialBatch, jobOptions);
        } catch (err: any) {
            showToast({ text: err?.message || "Failed saving DM archive", variant: "critical" });
        }
    };

    const handleStartBatch = (loadOnly: boolean) => {
        if (isJobActive || selectedDms.length === 0) return;
        void startExportAllDmsJob(selectedDms, {
            ...jobOptions,
            loadOnly,
        });
    };

    const handleStartClosedDmScan = () => {
        if (isJobActive) return;
        void startDiscoverClosedDmsJob(scanDepth);
    };

    const handleImportPackageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (!file || isJobActive) return;

        setImportingPackage(true);
        try {
            const lower = file.name.toLowerCase();
            if (lower.endsWith(".json")) {
                const text = await file.text();
                const parsed = extractDmChannelsFromIndexJson(text);
                const merged = mergeImportedDmChannels(parsed.channels);
                const msg = `Data Package index.json imported ${parsed.channels.length} DM(s) (+${merged.addedCount} new). Total: ${merged.totalCount}.`;
                mergeImportedDmChannels([], parsed.warnings[0] ? `${msg} ${parsed.warnings[0]}` : msg);
                showToast({ text: msg, variant: "success" });
            } else {
                const bytes = new Uint8Array(await file.arrayBuffer());
                const parsed = extractDmChannelsFromDataPackageZip(bytes);
                const merged = mergeImportedDmChannels(parsed.channels);
                const msg = `Data Package ZIP imported ${parsed.channels.length} DM/Group DM channel(s) (+${merged.addedCount} new). Total: ${merged.totalCount}.`;
                mergeImportedDmChannels([], parsed.warnings[0] ? `${msg} ${parsed.warnings[0]}` : msg);
                showToast({ text: msg, variant: "success" });
            }
        } catch (err: any) {
            showToast({
                text: err?.message || "Failed reading Discord Data Package file",
                variant: "critical",
            });
        } finally {
            setImportingPackage(false);
        }
    };

    const handleResolveManualIds = async () => {
        if (!manualIdInput.trim() || isJobActive || resolvingManual) return;
        setResolvingManual(true);
        try {
            const res = await resolveAndAddManualDmIds(manualIdInput);
            if (res.addedCount > 0) {
                setManualIdInput("");
            }
            showToast({
                text: res.addedCount > 0
                    ? `Added ${res.addedCount} DM(s) (total: ${res.totalCount}).`
                    : (res.abortedReason || "No new DMs resolved from those IDs."),
                variant: res.addedCount > 0 ? "success" : "default",
            });
        } catch (err: any) {
            showToast({ text: err?.message || "Failed resolving IDs", variant: "critical" });
        } finally {
            setResolvingManual(false);
        }
    };

    const handleResetDiscoveryList = async () => {
        if (isJobActive) return;
        setRefreshing(true);
        try {
            await clearCachedDiscoveredDms();
            showToast({ text: "Reset DM list back to currently open DMs.", variant: "default" });
        } finally {
            setRefreshing(false);
        }
    };

    const togglePerson = (id: string) => {
        setExcludedIds(prev => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    const exportButtonLabel = outputMode === "single_file"
        ? `Export ${selectedDms.length.toLocaleString()} DMs as one ${innerFormat.toUpperCase()} file`
        : `Export ${selectedDms.length.toLocaleString()} DMs as ZIP`;

    const saveLoadedLabel = outputMode === "single_file"
        ? `Save one ${innerFormat.toUpperCase()} file`
        : "Save ZIP";

    const showMediaControls = innerFormat === "html" || outputMode === "zip";

    return (
        <div className="vc-mm-card">
            <div className="vc-mm-between">
                <div className="vc-mm-head-text">
                    <Heading tag="h4">Read and export all my DMs</Heading>
                    <Span size="xs" className="vc-mm-msg-muted">
                        {dmCounts.direct} 1-on-1 DM(s) · {dmCounts.group} group DM(s)
                        {dmCounts.extraClosed > 0 ? ` (${dmCounts.extraClosed} closed/historical found)` : ""}
                        . Reads every DM history, then saves one file or a ZIP.
                    </Span>
                </div>
                <Button size="xs" variant="secondary" disabled={refreshing || isJobActive} onClick={refreshList}>
                    {refreshing ? "Refreshing..." : "Refresh"}
                </Button>
            </div>

            <div className="vc-mm-card" style={{ padding: 10 }}>
                <div className="vc-mm-between">
                    <div className="vc-mm-head-text">
                        <Span size="sm"><strong>Find closed DMs (beyond Discord&apos;s ~100 open DM limit)</strong></Span>
                        <div>
                            <Span size="xs" className="vc-mm-msg-muted">
                                Recovers closed/unfriended/old DMs safely via read-only timeline search, or imports all historical IDs from a Discord Data Package.
                            </Span>
                        </div>
                    </div>
                    {dmCounts.extraClosed > 0 && (
                        <Button
                            size="xs"
                            variant="secondary"
                            disabled={isJobActive || refreshing}
                            onClick={() => void handleResetDiscoveryList()}
                        >
                            Reset list
                        </Button>
                    )}
                </div>

                <div className="vc-mm-row">
                    <span className="vc-mm-label">Scan depth</span>
                    {([
                        ["fast", "Fast (~15-35s)"],
                        ["deep", "Deep (~1-4m)"],
                        ["exhaustive", "Exhaustive"],
                    ] as const).map(([key, label]) => (
                        <button
                            key={key}
                            type="button"
                            aria-pressed={scanDepth === key}
                            className={`vc-mm-pill ${scanDepth === key ? "vc-mm-pill-active" : ""}`}
                            disabled={isJobActive}
                            onClick={() => setScanDepth(key)}
                        >
                            {label}
                        </button>
                    ))}
                </div>

                <div className="vc-mm-row">
                    <Button
                        size="small"
                        variant="primary"
                        disabled={isJobActive}
                        onClick={handleStartClosedDmScan}
                    >
                        Find closed DMs
                    </Button>
                    <input
                        ref={packageFileRef}
                        type="file"
                        accept=".zip,.json,application/zip,application/json"
                        style={{ display: "none" }}
                        onChange={e => void handleImportPackageFile(e)}
                    />
                    <Button
                        size="small"
                        variant="secondary"
                        disabled={isJobActive || importingPackage}
                        onClick={() => packageFileRef.current?.click()}
                    >
                        {importingPackage ? "Reading Package..." : "Import data package (.zip / index.json)"}
                    </Button>
                    <Button
                        size="small"
                        variant="secondary"
                        disabled={isJobActive}
                        onClick={() => setShowManualAdd(v => !v)}
                    >
                        {showManualAdd ? "Hide ID box" : "Add by ID"}
                    </Button>
                </div>

                {showManualAdd && (
                    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                        <textarea
                            className="vc-mm-textarea"
                            rows={2}
                            disabled={isJobActive || resolvingManual}
                            value={manualIdInput}
                            onChange={e => setManualIdInput(e.target.value)}
                            placeholder="Paste User IDs, @mentions, or closed DM Channel IDs (comma/space/newline separated)..."
                            aria-label="User or channel IDs"
                        />
                        <div className="vc-mm-between">
                            <Span size="xs" className="vc-mm-msg-muted">
                                Uses read-only lookups first; falls back to at most 8 rate-limited DM lookups per click.
                            </Span>
                            <Button
                                size="xs"
                                variant="primary"
                                disabled={isJobActive || resolvingManual || !manualIdInput.trim()}
                                onClick={() => void handleResolveManualIds()}
                            >
                                {resolvingManual ? "Resolving..." : "Resolve and add"}
                            </Button>
                        </div>
                    </div>
                )}

                {jobState.lastDiscoverySummary && (
                    <div className="vc-mm-banner" role="status">
                        <Span size="xs">{jobState.lastDiscoverySummary}</Span>
                    </div>
                )}
            </div>

            <div className="vc-mm-pill-group">
                <button
                    type="button"
                    aria-pressed={!includeGroups}
                    className={`vc-mm-pill ${!includeGroups ? "vc-mm-pill-active" : ""}`}
                    disabled={isJobActive}
                    onClick={() => setIncludeGroups(false)}
                >
                    1-on-1 DMs only ({dmCounts.direct})
                </button>
                <button
                    type="button"
                    aria-pressed={includeGroups}
                    className={`vc-mm-pill ${includeGroups ? "vc-mm-pill-active" : ""}`}
                    disabled={isJobActive}
                    onClick={() => setIncludeGroups(true)}
                >
                    Include group DMs ({dmCounts.direct + dmCounts.group})
                </button>
            </div>

            <div className="vc-mm-row">
                <span className="vc-mm-label">Output</span>
                <button
                    type="button"
                    aria-pressed={outputMode === "single_file"}
                    className={`vc-mm-pill ${outputMode === "single_file" ? "vc-mm-pill-active" : ""}`}
                    disabled={isJobActive}
                    onClick={() => setOutputMode("single_file")}
                >
                    One big file (default)
                </button>
                <button
                    type="button"
                    aria-pressed={outputMode === "zip"}
                    className={`vc-mm-pill ${outputMode === "zip" ? "vc-mm-pill-active" : ""}`}
                    disabled={isJobActive}
                    onClick={() => setOutputMode("zip")}
                >
                    ZIP with media folder
                </button>
            </div>

            <div className="vc-mm-row">
                <span className="vc-mm-label">Format</span>
                {([
                    ["html", "Discord HTML"],
                    ["txt", "TXT"],
                    ["json", "JSON"],
                    ["csv", "CSV"],
                ] as const).map(([key, label]) => (
                    <button
                        key={key}
                        type="button"
                        aria-pressed={innerFormat === key}
                        className={`vc-mm-pill ${innerFormat === key ? "vc-mm-pill-active" : ""}`}
                        disabled={isJobActive}
                        onClick={() => setInnerFormat(key)}
                    >
                        {label}
                    </button>
                ))}
                {innerFormat === "html" && (
                    <>
                        <button
                            type="button"
                            aria-pressed={htmlTheme === "dark"}
                            className={`vc-mm-pill ${htmlTheme === "dark" ? "vc-mm-pill-active" : ""}`}
                            disabled={isJobActive}
                            onClick={() => setHtmlTheme("dark")}
                        >
                            Dark
                        </button>
                        <button
                            type="button"
                            aria-pressed={htmlTheme === "light"}
                            className={`vc-mm-pill ${htmlTheme === "light" ? "vc-mm-pill-active" : ""}`}
                            disabled={isJobActive}
                            onClick={() => setHtmlTheme("light")}
                        >
                            Light
                        </button>
                    </>
                )}
            </div>

            {showMediaControls && (
                <>
                    <FormSwitch
                        title="Include images, videos and voice messages"
                        description={
                            outputMode === "single_file"
                                ? "Embeds photos, videos, and voice messages directly inside the single HTML file for offline viewing"
                                : "Downloads photos, videos, and voice messages into media/ inside the ZIP so they play offline"
                        }
                        value={bundleMedia}
                        disabled={isJobActive}
                        onChange={setBundleMedia}
                    />

                    {bundleMedia && (
                        <>
                            <div className="vc-mm-field" style={{ maxWidth: 200 }}>
                                <span className="vc-mm-label">Max media file size (MB)</span>
                                <input
                                    className="vc-mm-input"
                                    type="number"
                                    min={1}
                                    max={250}
                                    disabled={isJobActive}
                                    value={maxMediaSizeMb}
                                    aria-label="Max media file size (MB)"
                                    onChange={e => setMaxMediaSizeMb(Math.max(1, Number(e.target.value) || 50))}
                                />
                            </div>
                            {selectedDms.length > 150 && (
                                <div className="vc-mm-banner vc-mm-banner-warn">
                                    <Span size="xs">
                                        Tip: Exporting {selectedDms.length.toLocaleString()} DMs with embedded images/videos/voice messages into 1 HTML file may take a while and produce a huge file — switch to ZIP or turn off media embedding for faster text-only HTML.
                                    </Span>
                                </div>
                            )}
                        </>
                    )}
                </>
            )}

            <div className="vc-mm-between">
                <Button
                    size="small"
                    variant="secondary"
                    disabled={isJobActive}
                    onClick={() => setShowPeoplePicker(v => !v)}
                >
                    {showPeoplePicker ? "Hide people" : `Choose people (${selectedDms.length}/${eligibleDms.length})`}
                </Button>

                <div className="vc-mm-row">
                    <Button
                        size="small"
                        variant="secondary"
                        disabled={isJobActive || selectedDms.length === 0}
                        onClick={() => handleStartBatch(true)}
                    >
                        Read DMs here ({selectedDms.length})
                    </Button>
                    <Button
                        variant="primary"
                        disabled={isJobActive || selectedDms.length === 0}
                        onClick={() => handleStartBatch(false)}
                    >
                        {exportButtonLabel}
                    </Button>
                </div>
            </div>

            {partialBatch && partialBatch.messages.length > 0 && !isJobActive && (
                <div className="vc-mm-banner">
                    <div className="vc-mm-between">
                        <Span size="xs">
                            Ready: <strong>{partialBatch.messages.length.toLocaleString()}</strong> messages across{" "}
                            <strong>{partialBatch.channelSummaries.length}</strong> DM(s). Save as another format anytime without re-reading.
                        </Span>
                        <div className="vc-mm-row">
                            {onOpenMessagesTab && (
                                <Button size="xs" variant="secondary" onClick={onOpenMessagesTab}>
                                    View in Messages tab ({partialBatch.messages.length.toLocaleString()})
                                </Button>
                            )}
                            <Button size="xs" variant="primary" onClick={() => void handleSaveLoaded()}>
                                {saveLoadedLabel} ({partialBatch.messages.length.toLocaleString()})
                            </Button>
                        </div>
                    </div>
                </div>
            )}

            {showPeoplePicker && (
                <div className="vc-mm-card" style={{ padding: 10 }}>
                    <div className="vc-mm-row">
                        <input
                            className="vc-mm-input"
                            style={{ flex: 1 }}
                            type="text"
                            value={peopleQuery}
                            onChange={e => setPeopleQuery(e.target.value)}
                            placeholder="Filter people..."
                            aria-label="Filter people"
                        />
                        <Button size="xs" variant="secondary" onClick={() => setExcludedIds(new Set())}>
                            Select all
                        </Button>
                        <Button
                            size="xs"
                            variant="secondary"
                            onClick={() => setExcludedIds(new Set(eligibleDms.map(c => c.id)))}
                        >
                            Select none
                        </Button>
                    </div>
                    <div className="vc-mm-channel-grid">
                        {visiblePeople.map(ch => (
                            <label key={ch.id} className="vc-mm-channel-item">
                                <input
                                    type="checkbox"
                                    checked={!excludedIds.has(ch.id)}
                                    onChange={() => togglePerson(ch.id)}
                                />
                                <span className="vc-mm-ellipsis" dir="auto" title={ch.name}>
                                    {ch.name}
                                </span>
                            </label>
                        ))}
                    </div>
                </div>
            )}

            {packingStatus && (
                <Span size="xs" className="vc-mm-msg-muted">
                    {packingStatus}
                </Span>
            )}

            {activeJob && (
                <JobDashboard
                    title={activeJob.kind === "discover_dms" ? "Finding closed DMs" : "Reading and exporting DMs"}
                    progress={activeJob}
                    logs={jobState.logs}
                    isPaused={jobState.isPaused}
                    onPauseToggle={togglePauseJob}
                    onSkipBreak={skipRestBreak}
                    onCancel={cancelActiveJob}
                    onMinimize={onMinimize}
                    onClearLogs={clearJobLogs}
                />
            )}
        </div>
    );
}
