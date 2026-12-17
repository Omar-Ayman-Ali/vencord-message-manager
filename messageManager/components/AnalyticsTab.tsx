/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Heading } from "@components/Heading";
import { Span } from "@components/Span";
import { React, useMemo } from "@webpack/common";

import type { ManagedMessage } from "../types";
import { computeAnalytics } from "../utils/analytics";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function formatSize(bytes: number): string {
    if (bytes <= 0) return "0 B";
    const units = ["B", "KB", "MB", "GB"];
    let i = 0;
    let val = bytes;
    while (val >= 1024 && i < units.length - 1) {
        val /= 1024;
        i++;
    }
    return `${val.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

export function AnalyticsTab({ messages }: { messages: ManagedMessage[]; }) {
    const stats = useMemo(() => computeAnalytics(messages), [messages]);

    if (messages.length === 0) {
        return (
            <div className="vc-mm-card">
                <Span size="sm" className="vc-mm-msg-muted">
                    Load messages via Search/Scan or a Discord Data Package ZIP to view analytics.
                </Span>
            </div>
        );
    }

    const maxAuthor = Math.max(1, ...stats.topAuthors.map(a => a.count));
    const maxChannel = Math.max(1, ...stats.topChannels.map(c => c.count));
    const maxHour = Math.max(1, ...stats.hourlyActivity);
    const maxWeekday = Math.max(1, ...stats.weekdayActivity);

    return (
        <>
            <div className="vc-mm-kpi-grid">
                <div className="vc-mm-kpi">
                    <div className="vc-mm-kpi-value">{stats.totalMessages.toLocaleString()}</div>
                    <div className="vc-mm-kpi-label">Messages</div>
                </div>
                <div className="vc-mm-kpi">
                    <div className="vc-mm-kpi-value">{stats.totalWords.toLocaleString()}</div>
                    <div className="vc-mm-kpi-label">Total Words</div>
                </div>
                <div className="vc-mm-kpi">
                    <div className="vc-mm-kpi-value">{stats.uniqueAuthors}</div>
                    <div className="vc-mm-kpi-label">Authors</div>
                </div>
                <div className="vc-mm-kpi">
                    <div className="vc-mm-kpi-value">{stats.uniqueChannels}</div>
                    <div className="vc-mm-kpi-label">Channels</div>
                </div>
                <div className="vc-mm-kpi">
                    <div className="vc-mm-kpi-value">{stats.attachmentCount}</div>
                    <div className="vc-mm-kpi-label">Attachments ({formatSize(stats.totalAttachmentBytes)})</div>
                </div>
                <div className="vc-mm-kpi">
                    <div className="vc-mm-kpi-value">{stats.reactionCount}</div>
                    <div className="vc-mm-kpi-label">Total Reactions</div>
                </div>
            </div>

            {stats.earliestTimestamp && stats.latestTimestamp && (
                <div className="vc-mm-card">
                    <Span size="xs" className="vc-mm-msg-muted">
                        Date span: <strong>{new Date(stats.earliestTimestamp).toLocaleString()}</strong> →{" "}
                        <strong>{new Date(stats.latestTimestamp).toLocaleString()}</strong> •{" "}
                        Edited: <strong>{stats.editedCount}</strong> • Pinned: <strong>{stats.pinnedCount}</strong>
                    </Span>
                </div>
            )}

            <div className="vc-mm-card">
                <Heading tag="h4">Top Authors</Heading>
                {stats.topAuthors.map(item => (
                    <div key={item.key} className="vc-mm-bar-row">
                        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {item.label}
                        </span>
                        <div className="vc-mm-bar-track">
                            <div className="vc-mm-bar-fill" style={{ width: `${(item.count / maxAuthor) * 100}%` }} />
                        </div>
                        <span style={{ textAlign: "right" }}>{item.count}</span>
                    </div>
                ))}
            </div>

            <div className="vc-mm-card">
                <Heading tag="h4">Top Channels</Heading>
                {stats.topChannels.map(item => (
                    <div key={item.key} className="vc-mm-bar-row">
                        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {item.label}
                        </span>
                        <div className="vc-mm-bar-track">
                            <div className="vc-mm-bar-fill" style={{ width: `${(item.count / maxChannel) * 100}%` }} />
                        </div>
                        <span style={{ textAlign: "right" }}>{item.count}</span>
                    </div>
                ))}
            </div>

            <div className="vc-mm-card">
                <Heading tag="h4">Activity by Hour (UTC)</Heading>
                <div className="vc-mm-hour-grid">
                    {stats.hourlyActivity.map((count, hour) => (
                        <div key={hour} className="vc-mm-hour-col" title={`${hour}:00 UTC — ${count} messages`}>
                            <div
                                className="vc-mm-hour-bar"
                                style={{ height: `${Math.max(4, Math.round((count / maxHour) * 100))}%` }}
                            />
                            <span className="vc-mm-hour-label">{hour % 3 === 0 ? hour : ""}</span>
                        </div>
                    ))}
                </div>
            </div>

            <div className="vc-mm-card">
                <Heading tag="h4">Activity by Weekday (UTC)</Heading>
                {stats.weekdayActivity.map((count, dayIdx) => (
                    <div key={WEEKDAYS[dayIdx]} className="vc-mm-bar-row">
                        <span>{WEEKDAYS[dayIdx]}</span>
                        <div className="vc-mm-bar-track">
                            <div className="vc-mm-bar-fill" style={{ width: `${(count / maxWeekday) * 100}%` }} />
                        </div>
                        <span style={{ textAlign: "right" }}>{count}</span>
                    </div>
                ))}
            </div>

            {stats.topWords.length > 0 && (
                <div className="vc-mm-card">
                    <Heading tag="h4">Top Words</Heading>
                    <div className="vc-mm-row">
                        {stats.topWords.map(w => (
                            <span key={w.key} className="vc-mm-chip">
                                {w.label} <strong>{w.count}</strong>
                            </span>
                        ))}
                    </div>
                </div>
            )}
        </>
    );
}
