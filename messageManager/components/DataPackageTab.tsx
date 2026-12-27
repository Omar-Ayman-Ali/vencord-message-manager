/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Button } from "@components/Button";
import { Heading } from "@components/Heading";
import { Span } from "@components/Span";
import { chooseFile } from "@utils/web";
import { React, showToast, useMemo, useState } from "@webpack/common";

import type { DataPackageArchive, ManagedMessage } from "../types";
import { parseDiscordDataPackage } from "../utils/dataPackage";

interface DataPackageTabProps {
    onImportMessages: (messages: ManagedMessage[], label: string) => void;
}

export function DataPackageTab({ onImportMessages }: DataPackageTabProps) {
    const [archive, setArchive] = useState<DataPackageArchive | null>(null);
    const [selectedChannelIds, setSelectedChannelIds] = useState<Set<string>>(new Set());
    const [channelQuery, setChannelQuery] = useState("");
    const [loading, setLoading] = useState(false);
    const [dragActive, setDragActive] = useState(false);

    const loadZipFile = async (file: File) => {
        setLoading(true);
        try {
            const buf = await file.arrayBuffer();
            const parsed = parseDiscordDataPackage(new Uint8Array(buf));
            setArchive(parsed);
            setSelectedChannelIds(new Set(parsed.channels.slice(0, 10).map(c => c.id)));
            showToast({
                text: `Parsed ${parsed.channels.length} channels (${parsed.totalMessages} messages)`,
                variant: "success",
            });
        } catch (err: any) {
            showToast({
                text: err?.message || "Failed to parse Discord Data Package ZIP",
                variant: "critical",
            });
        } finally {
            setLoading(false);
        }
    };

    const handleBrowse = async () => {
        const file = await chooseFile(".zip,application/zip");
        if (file) await loadZipFile(file);
    };

    const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        setDragActive(false);
        const file = e.dataTransfer?.files?.[0];
        if (file) await loadZipFile(file);
    };

    const visibleChannels = useMemo(() => {
        if (!archive) return [];
        const q = channelQuery.trim().toLowerCase();
        if (!q) return archive.channels;
        return archive.channels.filter(c =>
            c.name.toLowerCase().includes(q)
            || c.id.includes(q)
            || (c.guildName && c.guildName.toLowerCase().includes(q))
        );
    }, [archive, channelQuery]);

    const selectedMessages = useMemo(() => {
        if (!archive) return [];
        const out: ManagedMessage[] = [];
        for (const ch of archive.channels) {
            if (selectedChannelIds.has(ch.id)) {
                out.push(...ch.messages);
            }
        }
        return out;
    }, [archive, selectedChannelIds]);

    const toggleChannel = (id: string) => {
        const next = new Set(selectedChannelIds);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        setSelectedChannelIds(next);
    };

    return (
        <>
            <div
                className={`vc-mm-dropzone ${dragActive ? "vc-mm-dropzone-active" : ""}`}
                onDragOver={e => {
                    e.preventDefault();
                    setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={handleDrop}
            >
                <Heading tag="h4">Import a Discord data package</Heading>
                <Span size="sm" className="vc-mm-msg-muted">
                    Drop your official Discord Privacy Data Package <code>.zip</code> here (supports both modern JSON and legacy CSV archives). Parsed 100% locally in memory.
                </Span>
                <Button variant="primary" disabled={loading} onClick={handleBrowse}>
                    {loading ? "Parsing ZIP..." : "Select data package (.zip)"}
                </Button>
            </div>

            {archive && (
                <div className="vc-mm-card">
                    <div className="vc-mm-between">
                        <div>
                            <Heading tag="h4">
                                Archive: {archive.username || "User"} ({archive.userId})
                            </Heading>
                            <Span size="xs" className="vc-mm-msg-muted">
                                Found {archive.channels.length} channels • {archive.totalMessages.toLocaleString()} messages total
                            </Span>
                        </div>
                        <Button
                            variant="primary"
                            disabled={selectedMessages.length === 0}
                            onClick={() => onImportMessages(
                                selectedMessages,
                                `Data Package (${selectedChannelIds.size} channels)`
                            )}
                        >
                            Load {selectedMessages.length.toLocaleString()} messages into Manager
                        </Button>
                    </div>

                    {archive.warnings.length > 0 && (
                        <div className="vc-mm-banner vc-mm-banner-warn">
                            {archive.warnings.slice(0, 5).map((w, idx) => (
                                <div key={idx}>{w}</div>
                            ))}
                        </div>
                    )}

                    <div className="vc-mm-row">
                        <input
                            className="vc-mm-input"
                            style={{ flex: 1 }}
                            type="text"
                            value={channelQuery}
                            onChange={e => setChannelQuery(e.target.value)}
                            placeholder="Filter package channels..."
                            aria-label="Filter package channels"
                        />
                        <Button
                            size="small"
                            variant="secondary"
                            onClick={() => setSelectedChannelIds(new Set(visibleChannels.map(c => c.id)))}
                        >
                            Select shown ({visibleChannels.length})
                        </Button>
                        <Button
                            size="small"
                            variant="secondary"
                            onClick={() => setSelectedChannelIds(new Set())}
                        >
                            Clear
                        </Button>
                    </div>

                    <div className="vc-mm-channel-grid">
                        {visibleChannels.map(ch => (
                            <label key={ch.id} className="vc-mm-channel-item">
                                <input
                                    type="checkbox"
                                    checked={selectedChannelIds.has(ch.id)}
                                    onChange={() => toggleChannel(ch.id)}
                                />
                                <span className="vc-mm-ellipsis" dir="auto" style={{ flex: 1 }}>
                                    {ch.guildName ? `${ch.guildName} / ` : ""}#{ch.name}
                                </span>
                                <span className="vc-mm-chip">{ch.messageCount.toLocaleString()}</span>
                            </label>
                        ))}
                    </div>
                </div>
            )}
        </>
    );
}
