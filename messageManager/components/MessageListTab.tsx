/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Button } from "@components/Button";
import { ConfirmModal } from "@components/ConfirmModal";
import { Heading } from "@components/Heading";
import { Span } from "@components/Span";
import { NavigationRouter, openModal, React, showToast, useMemo, useState } from "@webpack/common";

import {
    canManageMessagesInChannel,
    deleteSingleMessage,
    editSingleMessage,
    isDmChannel,
} from "../api/discordApi";
import type { ClientFilters, ManagedMessage, ManagerTabId } from "../types";
import { isMessageDeletable, isMessageEditable } from "../utils/filterEngine";
import { describeChannel, ScopeSummary } from "./ScopeSummary";

const PAGE_SIZE = 50;

interface MessageListTabProps {
    scopeLabel: string;
    loadButtonLabel: string;
    canLoadPrimary: boolean;
    allMessages: ManagedMessage[];
    filteredMessages: ManagedMessage[];
    regexError?: string;
    selectedIds: Set<string>;
    currentUserId: string;
    clientFilters: ClientFilters;
    onChangeClientFilters: (next: ClientFilters) => void;
    onSetSelectedIds: (next: Set<string>) => void;
    onMessageDeleted: (messageId: string) => void;
    onMessageEdited: (messageId: string, nextContent: string) => void;
    onSwitchTab: (tab: ManagerTabId) => void;
    onOpenAllDms?: () => void;
    onLoadPrimary: () => void;
    onLoadAll: (onlyMine?: boolean) => void;
    isJobActive: boolean;
}

export function MessageListTab({
    scopeLabel,
    loadButtonLabel,
    canLoadPrimary,
    allMessages,
    filteredMessages,
    regexError,
    selectedIds,
    currentUserId,
    clientFilters,
    onChangeClientFilters,
    onSetSelectedIds,
    onMessageDeleted,
    onMessageEdited,
    onSwitchTab,
    onOpenAllDms,
    onLoadPrimary,
    onLoadAll,
    isJobActive,
}: MessageListTabProps) {
    const [page, setPage] = useState(0);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [editingText, setEditingText] = useState("");
    const [busyRowId, setBusyRowId] = useState<string | null>(null);

    const uniqueChannels = useMemo(() => {
        const set = new Set<string>();
        for (const m of allMessages) set.add(m.channelId);
        return set.size;
    }, [allMessages]);

    const totalPages = Math.max(1, Math.ceil(filteredMessages.length / PAGE_SIZE));
    const safePage = Math.min(page, totalPages - 1);
    const pageMessages = useMemo(
        () => filteredMessages.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE),
        [filteredMessages, safePage]
    );

    const toggleFilter = (key: "onlyMine" | "hasAttachments" | "hasLinks" | "pinnedOnly" | "isRegex") => {
        setPage(0);
        onChangeClientFilters({ ...clientFilters, [key]: !clientFilters[key] });
    };

    const toggleSelectRow = (id: string) => {
        const next = new Set(selectedIds);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        onSetSelectedIds(next);
    };

    const selectAllFiltered = () => {
        const next = new Set(selectedIds);
        for (const m of filteredMessages) next.add(m.id);
        onSetSelectedIds(next);
    };

    const selectOnlyMine = () => {
        const next = new Set<string>();
        for (const m of filteredMessages) {
            if (m.authorId === currentUserId) next.add(m.id);
        }
        onSetSelectedIds(next);
    };

    const handleJumpToMessage = (msg: ManagedMessage) => {
        const path = msg.guildId
            ? `/channels/${msg.guildId}/${msg.channelId}/${msg.id}`
            : `/channels/@me/${msg.channelId}/${msg.id}`;
        NavigationRouter.transitionTo(path);
        showToast({ text: `Jumped to message ${msg.id}`, variant: "default" });
    };

    const handleSingleDelete = (msg: ManagedMessage) => {
        openModal(props => (
            <ConfirmModal
                {...props}
                title="Delete this message?"
                subtitle="This can't be undone."
                confirmText="Delete message"
                cancelText="Cancel"
                variant="critical"
                onConfirm={async () => {
                    setBusyRowId(msg.id);
                    try {
                        await deleteSingleMessage(msg.channelId, msg.id);
                        onMessageDeleted(msg.id);
                        showToast({ text: "Message deleted", variant: "success" });
                    } catch (err: any) {
                        showToast({
                            text: err?.body?.message || err?.message || "Failed to delete message",
                            variant: "critical",
                        });
                        throw err;
                    } finally {
                        setBusyRowId(null);
                    }
                }}
            >
                <div className="vc-mm-card vc-mm-card-danger">
                    <ScopeSummary facts={[
                        ["Where", describeChannel(msg)],
                        ["Written by", msg.authorId === currentUserId ? "You" : msg.authorDisplayName || msg.authorUsername],
                        ["Sent", new Date(msg.timestamp).toLocaleString()],
                        msg.attachments.length > 0 && ["Attachments", msg.attachments.map(a => a.filename).join(", ")],
                    ]} />
                    <div className="vc-mm-msg-content vc-mm-quote" dir="auto">{msg.content || "[No text content]"}</div>
                </div>
            </ConfirmModal>
        ));
    };

    const handleSaveEdit = async (msg: ManagedMessage) => {
        if (editingText.length > 2000) {
            showToast({ text: "Message cannot exceed 2000 characters", variant: "critical" });
            return;
        }
        setBusyRowId(msg.id);
        try {
            await editSingleMessage(msg.channelId, msg.id, editingText);
            onMessageEdited(msg.id, editingText);
            setEditingId(null);
            showToast({ text: "Message updated", variant: "success" });
        } catch (err: any) {
            showToast({
                text: err?.body?.message || err?.message || "Failed to edit message",
                variant: "critical",
            });
        } finally {
            setBusyRowId(null);
        }
    };

    if (allMessages.length === 0 && !isJobActive) {
        return (
            <div className="vc-mm-empty">
                <Heading tag="h4"><span dir="auto">Nothing loaded from {scopeLabel} yet</span></Heading>
                <Span size="sm" className="vc-mm-msg-muted">
                    Load the chat history first. Then filter it, export it or delete from it.
                </Span>
                <div className="vc-mm-row vc-mm-row-center">
                    <Button variant="primary" disabled={!canLoadPrimary} onClick={onLoadPrimary}>
                        {loadButtonLabel}
                    </Button>
                    {loadButtonLabel !== "Load all messages" && (
                        <Button variant="secondary" onClick={() => onLoadAll(false)}>
                            Load everyone
                        </Button>
                    )}
                    {loadButtonLabel !== "Load my messages" && (
                        <Button variant="secondary" onClick={() => onLoadAll(true)}>
                            Load only mine
                        </Button>
                    )}
                    {onOpenAllDms && (
                        <Button variant="secondary" onClick={onOpenAllDms}>
                            Read and export all DMs
                        </Button>
                    )}
                </div>
            </div>
        );
    }

    return (
        <>
            <div className="vc-mm-between">
                <div className="vc-mm-row">
                    <Button size="small" variant="secondary" onClick={selectAllFiltered} disabled={filteredMessages.length === 0}>
                        Select all ({filteredMessages.length})
                    </Button>
                    <Button size="small" variant="secondary" onClick={selectOnlyMine} disabled={filteredMessages.length === 0}>
                        Select mine
                    </Button>
                    {selectedIds.size > 0 && (
                        <Button size="small" variant="secondary" onClick={() => onSetSelectedIds(new Set())}>
                            Clear ({selectedIds.size})
                        </Button>
                    )}
                </div>

                <div className="vc-mm-pill-group" role="group" aria-label="Show only">
                    <span className="vc-mm-label">Show</span>
                    {([
                        ["onlyMine", "Only mine"],
                        ["hasAttachments", "Files"],
                        ["hasLinks", "Links"],
                        ["pinnedOnly", "Pinned"],
                        ["isRegex", "Regex"],
                    ] as const).map(([key, label]) => (
                        <button
                            key={key}
                            type="button"
                            aria-pressed={Boolean(clientFilters[key])}
                            className={`vc-mm-pill ${clientFilters[key] ? "vc-mm-pill-active" : ""}`}
                            onClick={() => toggleFilter(key)}
                        >
                            {label}
                        </button>
                    ))}
                </div>
            </div>

            {regexError && (
                <div className="vc-mm-banner vc-mm-banner-danger" role="alert">Regex error: {regexError}</div>
            )}

            {filteredMessages.length > 0 && (
                <div className="vc-mm-between">
                    <Span size="xs" className="vc-mm-msg-muted">
                        Showing {filteredMessages.length.toLocaleString()} of {allMessages.length.toLocaleString()} loaded
                        {selectedIds.size > 0 ? ` · ${selectedIds.size} selected` : ""}
                    </Span>
                    <div className="vc-mm-row">
                        <Button size="xs" variant="secondary" onClick={() => onSwitchTab("tools")}>
                            Export
                        </Button>
                        <Button size="xs" variant="dangerSecondary" onClick={() => onSwitchTab("purge")}>
                            Mass delete
                        </Button>
                    </div>
                </div>
            )}

            {filteredMessages.length === 0 ? (
                <div className="vc-mm-empty" role="status">
                    <Span size="sm" className="vc-mm-msg-muted">
                        {isJobActive ? "Scanning chat history…" : `No messages match your filters (${allMessages.length} loaded).`}
                    </Span>
                </div>
            ) : (
                <>
                    <div className="vc-mm-msg-list">
                        {pageMessages.map(msg => {
                            const selected = selectedIds.has(msg.id);
                            const editable = isMessageEditable(msg, currentUserId).ok;
                            const { ok: deletable } = isMessageDeletable(
                                msg,
                                currentUserId,
                                canManageMessagesInChannel(msg.channelId),
                                isDmChannel(msg.channelId)
                            );
                            const isEditing = editingId === msg.id;

                            return (
                                <div
                                    key={msg.id}
                                    className={`vc-mm-msg-row ${selected ? "vc-mm-msg-row-selected" : ""}`}
                                >
                                    <input
                                        type="checkbox"
                                        checked={selected}
                                        onChange={() => toggleSelectRow(msg.id)}
                                        aria-label={`Select message from ${msg.authorDisplayName || msg.authorUsername}, ${new Date(msg.timestamp).toLocaleString()}`}
                                    />
                                    <div className="vc-mm-msg-main">
                                        <div className="vc-mm-msg-meta">
                                            <span className="vc-mm-msg-author" dir="auto">
                                                {msg.authorDisplayName || msg.authorUsername}
                                            </span>
                                            {uniqueChannels > 1 && (
                                                <span className="vc-mm-chip" dir="auto">{describeChannel(msg)}</span>
                                            )}
                                            <span className="vc-mm-msg-muted">
                                                {new Date(msg.timestamp).toLocaleString()}
                                            </span>
                                            {msg.editedTimestamp && <span className="vc-mm-msg-muted">(edited)</span>}
                                            {msg.pinned && <span className="vc-mm-chip">Pinned</span>}
                                        </div>

                                        {isEditing ? (
                                            <div className="vc-mm-card" style={{ padding: 8 }}>
                                                <textarea
                                                    className="vc-mm-textarea"
                                                    aria-label="Edit message"
                                                    dir="auto"
                                                    value={editingText}
                                                    onChange={e => setEditingText(e.target.value)}
                                                    maxLength={2000}
                                                />
                                                <div className="vc-mm-between">
                                                    <Span size="xs" className="vc-mm-msg-muted">
                                                        {editingText.length} / 2000
                                                    </Span>
                                                    <div className="vc-mm-row">
                                                        <Button
                                                            size="xs"
                                                            variant="secondary"
                                                            onClick={() => setEditingId(null)}
                                                            disabled={busyRowId === msg.id}
                                                        >
                                                            Cancel
                                                        </Button>
                                                        <Button
                                                            size="xs"
                                                            variant="primary"
                                                            onClick={() => handleSaveEdit(msg)}
                                                            disabled={busyRowId === msg.id}
                                                        >
                                                            Save
                                                        </Button>
                                                    </div>
                                                </div>
                                            </div>
                                        ) : (
                                            <div className="vc-mm-msg-content" dir="auto">
                                                {msg.content || (
                                                    <span className="vc-mm-msg-muted">
                                                        [No text{msg.attachments.length ? ` • ${msg.attachments.length} file(s)` : ""}]
                                                    </span>
                                                )}
                                            </div>
                                        )}

                                        {msg.attachments.length > 0 && (
                                            <div className="vc-mm-row">
                                                {msg.attachments.map(att => (
                                                    <span key={att.id} className="vc-mm-chip vc-mm-file" title={att.filename}>
                                                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                                                            <path d="M21 12.5 12.6 20.9a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.1a2 2 0 0 1-2.9-2.8l8.5-8.5" />
                                                        </svg>
                                                        <bdi>{att.filename}</bdi>
                                                    </span>
                                                ))}
                                            </div>
                                        )}
                                    </div>

                                    <div className="vc-mm-row vc-mm-msg-actions">
                                        <Button size="xs" variant="secondary" onClick={() => handleJumpToMessage(msg)}>
                                            Jump
                                        </Button>
                                        {editable && !isEditing && (
                                            <Button
                                                size="xs"
                                                variant="secondary"
                                                disabled={isJobActive || busyRowId === msg.id}
                                                onClick={() => {
                                                    setEditingId(msg.id);
                                                    setEditingText(msg.content);
                                                }}
                                            >
                                                Edit
                                            </Button>
                                        )}
                                        {deletable && (
                                            <Button
                                                size="xs"
                                                variant="dangerSecondary"
                                                disabled={isJobActive || busyRowId === msg.id}
                                                onClick={() => handleSingleDelete(msg)}
                                            >
                                                Delete
                                            </Button>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    {totalPages > 1 && (
                        <div className="vc-mm-between">
                            <Span size="xs" className="vc-mm-msg-muted">
                                Page {safePage + 1} / {totalPages}
                            </Span>
                            <div className="vc-mm-row">
                                <Button
                                    size="small"
                                    variant="secondary"
                                    disabled={safePage === 0}
                                    onClick={() => setPage(p => Math.max(0, p - 1))}
                                >
                                    Previous
                                </Button>
                                <Button
                                    size="small"
                                    variant="secondary"
                                    disabled={safePage >= totalPages - 1}
                                    onClick={() => setPage(p => Math.min(totalPages - 1, p + 1))}
                                >
                                    Next
                                </Button>
                            </div>
                        </div>
                    )}
                </>
            )}
        </>
    );
}
