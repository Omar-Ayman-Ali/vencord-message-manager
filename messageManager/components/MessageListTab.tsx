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
                title="Delete Message"
                subtitle="This message will be permanently deleted."
                confirmText="Delete"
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
                <div className="vc-mm-card">
                    <Span size="sm">{msg.content || "[No text content]"}</Span>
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
                <Heading tag="h4">Ready to load {scopeLabel}</Heading>
                <Span size="sm" className="vc-mm-msg-muted">
                    Load full chat history, filter to a specific @someone or just your own messages, then delete safely (1.5s/msg) or export with media.
                </Span>
                <div className="vc-mm-row">
                    <Button variant="primary" disabled={!canLoadPrimary} onClick={onLoadPrimary}>
                        {loadButtonLabel}
                    </Button>
                    {loadButtonLabel !== "Load All Messages" && (
                        <Button variant="secondary" onClick={() => onLoadAll(false)}>
                            Load Everyone
                        </Button>
                    )}
                    {loadButtonLabel !== "Load My Messages" && (
                        <Button variant="secondary" onClick={() => onLoadAll(true)}>
                            Load Only Mine
                        </Button>
                    )}
                    {onOpenAllDms && (
                        <Button variant="secondary" onClick={onOpenAllDms}>
                            Read & Export All DMs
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
                        Select All ({filteredMessages.length})
                    </Button>
                    <Button size="small" variant="secondary" onClick={selectOnlyMine} disabled={filteredMessages.length === 0}>
                        Select Mine
                    </Button>
                    {selectedIds.size > 0 && (
                        <Button size="small" variant="secondary" onClick={() => onSetSelectedIds(new Set())}>
                            Clear ({selectedIds.size})
                        </Button>
                    )}
                </div>

                <div className="vc-mm-pill-group">
                    {([
                        ["onlyMine", "Only Mine"],
                        ["hasAttachments", "Files"],
                        ["hasLinks", "Links"],
                        ["pinnedOnly", "Pinned"],
                        ["isRegex", "Regex"],
                    ] as const).map(([key, label]) => (
                        <button
                            key={key}
                            type="button"
                            className={`vc-mm-pill ${clientFilters[key] ? "vc-mm-pill-active" : ""}`}
                            onClick={() => toggleFilter(key)}
                        >
                            {label}
                        </button>
                    ))}
                </div>
            </div>

            {regexError && (
                <div className="vc-mm-banner vc-mm-banner-danger">Regex error: {regexError}</div>
            )}

            {filteredMessages.length > 0 && (
                <div className="vc-mm-between">
                    <Span size="xs" className="vc-mm-msg-muted">
                        Showing {filteredMessages.length.toLocaleString()} of {allMessages.length.toLocaleString()} loaded
                        {selectedIds.size > 0 ? ` • ${selectedIds.size} selected` : ""}
                    </Span>
                    <div className="vc-mm-row">
                        <Button size="xs" variant="dangerSecondary" onClick={() => onSwitchTab("purge")}>
                            Mass Delete
                        </Button>
                        <Button size="xs" variant="secondary" onClick={() => onSwitchTab("tools")}>
                            Export
                        </Button>
                    </div>
                </div>
            )}

            {filteredMessages.length === 0 ? (
                <div className="vc-mm-card">
                    <Span size="sm" className="vc-mm-msg-muted">
                        {isJobActive ? "Scanning chat history..." : `No messages match your filters (${allMessages.length} loaded).`}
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
                                        style={{ marginTop: 3 }}
                                    />
                                    <div className="vc-mm-msg-main">
                                        <div className="vc-mm-msg-meta">
                                            <span className="vc-mm-msg-author">
                                                {msg.authorDisplayName || msg.authorUsername}
                                            </span>
                                            {uniqueChannels > 1 && (
                                                <span className="vc-mm-chip">#{msg.channelName || msg.channelId}</span>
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
                                            <div className="vc-mm-msg-content">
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
                                                    <span key={att.id} className="vc-mm-chip">
                                                        📎 {att.filename}
                                                    </span>
                                                ))}
                                            </div>
                                        )}
                                    </div>

                                    <div className="vc-mm-row" style={{ flexShrink: 0 }}>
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
                                    Prev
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
