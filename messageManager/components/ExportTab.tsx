/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Button } from "@components/Button";
import { FormSwitch } from "@components/FormSwitch";
import { Heading } from "@components/Heading";
import { Span } from "@components/Span";
import { saveFile } from "@utils/web";
import { React, showToast, useState } from "@webpack/common";

import { getDefaultExportFormat } from "../settings";
import type { ExportFormat, ExportMetadata, ExportOptions, ManagedMessage } from "../types";
import {
    exportToCsv,
    exportToHtml,
    exportToJson,
    exportToTxt,
    exportToZip,
    sanitizeFilename,
} from "../utils/exporters";

interface ExportTabProps {
    filteredMessages: ManagedMessage[];
    selectedMessages: ManagedMessage[];
    scopeLabel: string;
    currentUsername?: string;
}

export function ExportTab({
    filteredMessages,
    selectedMessages,
    scopeLabel,
    currentUsername,
}: ExportTabProps) {
    const [targetSource, setTargetSource] = useState<"selected" | "filtered">(
        selectedMessages.length > 0 ? "selected" : "filtered"
    );
    const [format, setFormat] = useState<ExportFormat>(() => getDefaultExportFormat());
    const [innerZipFormat, setInnerZipFormat] = useState<Exclude<ExportFormat, "zip">>("html");
    const [htmlTheme, setHtmlTheme] = useState<"dark" | "light">("dark");
    const [includeEmbeds, setIncludeEmbeds] = useState(true);
    const [includeReactions, setIncludeReactions] = useState(true);
    const [includeAttachmentsMetadata, setIncludeAttachmentsMetadata] = useState(true);
    const [splitByChannel, setSplitByChannel] = useState(true);
    const [bundleMediaInZip, setBundleMediaInZip] = useState(true);
    const [maxMediaSizeMb, setMaxMediaSizeMb] = useState(50);
    const [showOptions, setShowOptions] = useState(false);
    const [exporting, setExporting] = useState(false);
    const [statusText, setStatusText] = useState("");

    const effectiveSource = selectedMessages.length > 0 ? targetSource : "filtered";
    const messagesToExport = effectiveSource === "selected" ? selectedMessages : filteredMessages;

    const handleExport = async () => {
        if (messagesToExport.length === 0) {
            showToast({ text: "No messages to export.", variant: "critical" });
            return;
        }

        setExporting(true);
        setStatusText("Generating export...");

        const meta: ExportMetadata = {
            exportedAt: new Date().toISOString(),
            title: `Discord Export — ${scopeLabel}`,
            scopeLabel,
            totalMessages: messagesToExport.length,
            exportedBy: currentUsername,
        };

        const options: ExportOptions = {
            format,
            innerZipFormat,
            htmlTheme,
            includeEmbeds,
            includeReactions,
            includeAttachmentsMetadata,
            splitByChannel,
            bundleMediaInZip,
            maxMediaSizeMb,
        };

        const baseName = `${sanitizeFilename(scopeLabel, "discord-messages")}_${new Date().toISOString().slice(0, 10)}`;

        try {
            if (format === "html") {
                const html = exportToHtml(messagesToExport, options, meta);
                saveFile(new File([html], `${baseName}.html`, { type: "text/html;charset=utf-8" }));
            } else if (format === "json") {
                const json = exportToJson(messagesToExport, meta);
                saveFile(new File([json], `${baseName}.json`, { type: "application/json;charset=utf-8" }));
            } else if (format === "csv") {
                const csv = exportToCsv(messagesToExport);
                saveFile(new File([csv], `${baseName}.csv`, { type: "text/csv;charset=utf-8" }));
            } else if (format === "txt") {
                const txt = exportToTxt(messagesToExport, meta);
                saveFile(new File([txt], `${baseName}.txt`, { type: "text/plain;charset=utf-8" }));
            } else {
                const zipBytes = await exportToZip(
                    messagesToExport,
                    options,
                    meta,
                    undefined,
                    (label, done, total) => setStatusText(`${label} (${done}/${total})`)
                );
                const copy = new Uint8Array(zipBytes.byteLength);
                copy.set(zipBytes);
                saveFile(new File([copy.buffer], `${baseName}.zip`, { type: "application/zip" }));
            }

            setStatusText(`Exported ${messagesToExport.length} message(s) as ${format.toUpperCase()}.`);
            showToast({
                text: `Exported ${messagesToExport.length} message(s) (${format.toUpperCase()})`,
                variant: "success",
            });
        } catch (err: any) {
            const errMsg = err?.message || "Export failed";
            setStatusText(`Error: ${errMsg}`);
            showToast({ text: errMsg, variant: "critical" });
        } finally {
            setExporting(false);
        }
    };

    return (
        <div className="vc-mm-card">
            <div className="vc-mm-between">
                <Heading tag="h4">Export Messages</Heading>
                <Button size="xs" variant="secondary" onClick={() => setShowOptions(v => !v)}>
                    {showOptions ? "Hide Options" : "Options"}
                </Button>
            </div>

            <div className="vc-mm-pill-group">
                <button
                    type="button"
                    className={`vc-mm-pill ${effectiveSource === "selected" ? "vc-mm-pill-active" : ""}`}
                    disabled={exporting || selectedMessages.length === 0}
                    onClick={() => setTargetSource("selected")}
                >
                    Selected ({selectedMessages.length})
                </button>
                <button
                    type="button"
                    className={`vc-mm-pill ${effectiveSource === "filtered" ? "vc-mm-pill-active" : ""}`}
                    disabled={exporting}
                    onClick={() => setTargetSource("filtered")}
                >
                    All Loaded ({filteredMessages.length})
                </button>
            </div>

            <div className="vc-mm-pill-group">
                {([
                    ["html", "HTML"],
                    ["json", "JSON"],
                    ["csv", "CSV"],
                    ["txt", "TXT"],
                    ["zip", "ZIP"],
                ] as const).map(([key, label]) => (
                    <button
                        key={key}
                        type="button"
                        className={`vc-mm-pill ${format === key ? "vc-mm-pill-active" : ""}`}
                        disabled={exporting}
                        onClick={() => setFormat(key)}
                    >
                        {label}
                    </button>
                ))}
            </div>

            {showOptions && (
                <>
                    {(format === "html" || (format === "zip" && innerZipFormat === "html")) && (
                        <div className="vc-mm-row">
                            <span className="vc-mm-label">HTML Theme</span>
                            <button
                                type="button"
                                className={`vc-mm-pill ${htmlTheme === "dark" ? "vc-mm-pill-active" : ""}`}
                                onClick={() => setHtmlTheme("dark")}
                            >
                                Dark
                            </button>
                            <button
                                type="button"
                                className={`vc-mm-pill ${htmlTheme === "light" ? "vc-mm-pill-active" : ""}`}
                                onClick={() => setHtmlTheme("light")}
                            >
                                Light
                            </button>
                        </div>
                    )}

                    {format === "zip" && (
                        <>
                            <div className="vc-mm-row">
                                <span className="vc-mm-label">ZIP Transcript Format</span>
                                {(["html", "json", "csv", "txt"] as const).map(fmt => (
                                    <button
                                        key={fmt}
                                        type="button"
                                        className={`vc-mm-pill ${innerZipFormat === fmt ? "vc-mm-pill-active" : ""}`}
                                        onClick={() => setInnerZipFormat(fmt)}
                                    >
                                        {fmt.toUpperCase()}
                                    </button>
                                ))}
                            </div>
                            <FormSwitch
                                title="Split Files Per Channel"
                                value={splitByChannel}
                                onChange={setSplitByChannel}
                            />
                            <FormSwitch
                                title="Include Images, Videos & Voice Messages in ZIP"
                                description="Downloads photos, videos, and Discord voice messages into media/ so they play offline"
                                value={bundleMediaInZip}
                                onChange={setBundleMediaInZip}
                            />
                            {bundleMediaInZip && (
                                <div className="vc-mm-field" style={{ maxWidth: 160 }}>
                                    <span className="vc-mm-label">Max File Size (MB)</span>
                                    <input
                                        className="vc-mm-input"
                                        type="number"
                                        min={1}
                                        max={250}
                                        value={maxMediaSizeMb}
                                        onChange={e => setMaxMediaSizeMb(Math.max(1, Number(e.target.value) || 50))}
                                    />
                                </div>
                            )}
                        </>
                    )}

                    <FormSwitch
                        title="Include Attachments Metadata"
                        value={includeAttachmentsMetadata}
                        onChange={setIncludeAttachmentsMetadata}
                    />
                    <FormSwitch
                        title="Include Embeds"
                        value={includeEmbeds}
                        onChange={setIncludeEmbeds}
                    />
                    <FormSwitch
                        title="Include Reactions"
                        value={includeReactions}
                        hideBorder
                        onChange={setIncludeReactions}
                    />
                </>
            )}

            {format === "html" && (
                <Span size="xs" className="vc-mm-msg-muted">
                    HTML includes inline images, videos, and voice message players; choose <strong>ZIP</strong> to download media files locally for offline viewing.
                </Span>
            )}

            <div className="vc-mm-between">
                <Span size="xs" className="vc-mm-msg-muted">
                    {statusText || `${messagesToExport.length} message(s) ready`}
                </Span>
                <Button
                    variant="primary"
                    disabled={exporting || messagesToExport.length === 0}
                    onClick={handleExport}
                >
                    {exporting ? "Exporting..." : `Download ${format.toUpperCase()}`}
                </Button>
            </div>
        </div>
    );
}
