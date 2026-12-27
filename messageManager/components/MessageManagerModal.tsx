/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Button } from "@components/Button";
import ErrorBoundary from "@components/ErrorBoundary";
import { Span } from "@components/Span";
import { RenderModalProps } from "@vencord/discord-types";
import {
    closeModal,
    Modal,
    openModal,
    React,
    SearchableSelect,
    showToast,
    TabBar,
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "@webpack/common";

import {
    canManageMessagesInChannel,
    getCurrentLocationIds,
    getCurrentUserInfo,
    getDirectMessageChannels,
    getGuildList,
    getMembersForContext,
    getTextChannelsForGuild,
    isDmChannel,
    resolveChannelNames,
} from "../api/discordApi";
import { settings } from "../settings";
import type {
    BulkEditConfig,
    ClientFilters,
    InitialModalContext,
    ManagedMessage,
    ManagerTabId,
    MassDeleteOptions,
    RateLimitConfig,
    SearchFilters,
    TargetScope,
    TargetScopeMode,
} from "../types";
import { computeAnalytics } from "../utils/analytics";
import {
    applySingleMessageDeleted,
    applySingleMessageEdited,
    cancelActiveJob,
    clearJobLogs,
    getBackgroundJobState,
    importArchiveMessages,
    prepareScopeOnModalOpen,
    setModalOpen,
    setSelectedIds,
    skipRestBreak,
    startBulkEditJob,
    startFetchJob,
    startPurgeJob,
    togglePauseJob,
    updateSharedRateLimitConfig,
    useBackgroundJobState,
} from "../utils/backgroundRunner";
import { filterMessages, getDefaultClientFilters } from "../utils/filterEngine";
import { getTabForJobKind } from "../utils/jobState";
import { extractUserId } from "../utils/snowflake";
import { AnalyticsTab } from "./AnalyticsTab";
import { BulkEditTab } from "./BulkEditTab";
import { DataPackageTab } from "./DataPackageTab";
import { ExportAllDmsCard } from "./ExportAllDmsCard";
import { ExportTab } from "./ExportTab";
import { JobDashboard } from "./JobDashboard";
import { MessageListTab } from "./MessageListTab";
import { PurgeTab } from "./PurgeTab";

const MODAL_KEY = "vc-message-manager-modal";

function buildResolvedScope(
    mode: TargetScopeMode,
    guildId: string,
    channelId: string,
    dmId: string,
    guilds: Array<{ id: string; name: string; }>,
    guildChannels: Array<{ id: string; name: string; }>
): TargetScope {
    if (mode === "dm") {
        const ids = dmId ? [dmId] : [];
        return {
            mode: "dm",
            channelIds: ids,
            channelNames: resolveChannelNames(ids),
        };
    }
    if (mode === "guild") {
        const guildName = guilds.find(g => g.id === guildId)?.name;
        const ids = guildChannels.map(c => c.id);
        return {
            mode: "guild",
            guildId,
            guildName,
            channelIds: ids,
            channelNames: resolveChannelNames(ids),
        };
    }
    const ids = channelId ? [channelId] : [];
    return {
        mode: "current_channel",
        guildId: guildId || undefined,
        channelIds: ids,
        channelNames: resolveChannelNames(ids),
    };
}

function MessageManagerModalContent({
    rootProps,
    initialContext,
}: {
    rootProps: RenderModalProps;
    initialContext?: InitialModalContext;
}) {
    const [mountSnap] = useState(() => getBackgroundJobState());
    const jobState = useBackgroundJobState();

    const currentUser = getCurrentUserInfo();
    const currentUserId = currentUser?.id ?? "";
    const locationIds = useMemo(() => getCurrentLocationIds(), []);
    const guilds = useMemo(() => getGuildList(), []);
    const fallbackDmChannels = useMemo(() => getDirectMessageChannels(), []);
    const dmChannels = jobState.discoveredDms.length > 0 ? jobState.discoveredDms : fallbackDmChannels;

    const shouldResume = Boolean(initialContext?.resumeJob || mountSnap.isActive);
    const restoredScope = shouldResume ? mountSnap.loadedScope : null;

    const initialChannelId = restoredScope
        ? (restoredScope.mode === "dm" ? "" : (restoredScope.channelIds[0] ?? ""))
        : (initialContext?.channelId ?? locationIds.channelId ?? "");
    const initialGuildId = restoredScope
        ? (restoredScope.guildId ?? "")
        : (initialContext?.guildId ?? (initialChannelId && isDmChannel(initialChannelId) ? "" : locationIds.guildId ?? ""));
    const initialMode: TargetScopeMode = restoredScope
        ? (restoredScope.mode === "multi_channel" ? "current_channel" : restoredScope.mode)
        : initialGuildId
            ? (initialChannelId ? "current_channel" : "guild")
            : initialChannelId
                ? (isDmChannel(initialChannelId) ? "dm" : "current_channel")
                : (guilds[0] ? "current_channel" : "dm");
    const initialDmId = restoredScope?.mode === "dm"
        ? (restoredScope.channelIds[0] ?? dmChannels[0]?.id ?? "")
        : (initialChannelId && isDmChannel(initialChannelId) ? initialChannelId : (dmChannels[0]?.id ?? ""));

    const initialTab: ManagerTabId = shouldResume && mountSnap.activeJob
        ? getTabForJobKind(mountSnap.activeJob.kind)
        : (initialContext?.initialTab ?? "messages");

    const [scopeMode, setScopeMode] = useState<TargetScopeMode>(initialMode);
    const [selectedGuildId, setSelectedGuildId] = useState<string>(initialGuildId || guilds[0]?.id || "");
    const [selectedChannelId, setSelectedChannelId] = useState<string>(initialChannelId);
    const [selectedDmId, setSelectedDmId] = useState<string>(initialDmId);
    const [showChatPicker, setShowChatPicker] = useState(false);

    const guildChannels = useMemo(
        () => (selectedGuildId ? getTextChannelsForGuild(selectedGuildId) : []),
        [selectedGuildId]
    );

    useEffect(() => {
        if (scopeMode === "current_channel" && selectedGuildId) {
            if (!guildChannels.some(c => c.id === selectedChannelId)) {
                setSelectedChannelId(guildChannels[0]?.id ?? "");
            }
        }
    }, [scopeMode, selectedGuildId, guildChannels, selectedChannelId]);

    const [clientFilters, setClientFilters] = useState<ClientFilters>(() => ({
        ...getDefaultClientFilters(),
        text: initialContext?.query ?? "",
    }));

    const [fromMode, setFromMode] = useState<"everyone" | "me" | "someone">(() =>
        initialContext?.authorId
            ? "someone"
            : initialContext?.onlyMine
                ? "me"
                : "everyone"
    );
    const [selectedMemberId, setSelectedMemberId] = useState<string>(initialContext?.authorId ?? "");
    const [customAuthorInput, setCustomAuthorInput] = useState<string>("");

    const [customScopeLabel, setCustomScopeLabel] = useState<string | null>(
        () => (shouldResume ? mountSnap.loadedScopeLabel : null)
    );
    const [activeTab, setActiveTab] = useState<ManagerTabId>(initialTab);
    const [showBulkEdit, setShowBulkEdit] = useState(
        () => Boolean(shouldResume && mountSnap.activeJob?.kind === "bulk_edit")
    );
    const [showDataPackage, setShowDataPackage] = useState(false);
    const [showAnalytics, setShowAnalytics] = useState(false);
    const [autoRunInBackground, setAutoRunInBackground] = useState<boolean>(
        () => settings.store.autoRunInBackground ?? true
    );

    const {
        messages,
        selectedIds,
        activeJob,
        logs,
        isPaused,
        isActive: isJobActive,
        rateLimitConfig,
    } = jobState;

    const isJobActiveRef = useRef(isJobActive);
    isJobActiveRef.current = isJobActive;
    const jobTitleRef = useRef(jobState.jobTitle);
    jobTitleRef.current = jobState.jobTitle;

    const handleToggleAutoRunInBackground = useCallback((val: boolean) => {
        setAutoRunInBackground(val);
        settings.store.autoRunInBackground = val;
    }, []);

    const handleUpdateRateLimitConfig = useCallback((next: RateLimitConfig) => {
        updateSharedRateLimitConfig(next);
    }, []);

    const resolvedScope: TargetScope = useMemo(
        () => buildResolvedScope(scopeMode, selectedGuildId, selectedChannelId, selectedDmId, guilds, guildChannels),
        [scopeMode, selectedGuildId, selectedChannelId, selectedDmId, guilds, guildChannels]
    );

    const effectiveScopeLabel = useMemo(() => {
        if (customScopeLabel) return customScopeLabel;
        if (scopeMode === "dm") {
            return dmChannels.find(d => d.id === selectedDmId)?.name || "Direct Message";
        }
        if (scopeMode === "guild") {
            return guilds.find(g => g.id === selectedGuildId)?.name || "Server";
        }
        const ch = guildChannels.find(c => c.id === selectedChannelId);
        return ch ? `#${ch.name}` : (resolvedScope.channelNames[selectedChannelId] || "Current Chat");
    }, [customScopeLabel, scopeMode, dmChannels, selectedDmId, guilds, selectedGuildId, guildChannels, selectedChannelId, resolvedScope]);

    useEffect(() => {
        setModalOpen(true);
        prepareScopeOnModalOpen(resolvedScope, effectiveScopeLabel, shouldResume);
        return () => {
            setModalOpen(false);
        };
        // Only register modal open state and initial scope on mount/unmount
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const activeGuildIdForMembers = scopeMode === "dm" ? undefined : selectedGuildId;
    const activeChannelIdForMembers = scopeMode === "dm" ? selectedDmId : selectedChannelId;
    const members = useMemo(
        () => getMembersForContext(activeGuildIdForMembers, activeChannelIdForMembers),
        [activeGuildIdForMembers, activeChannelIdForMembers]
    );

    const resolvedSomeoneId = useMemo(
        () => extractUserId(customAuthorInput) ?? (selectedMemberId || null),
        [customAuthorInput, selectedMemberId]
    );

    const someoneLabel = useMemo(() => {
        if (!resolvedSomeoneId) return "";
        const found = members.find(m => m.id === resolvedSomeoneId);
        return found ? (found.displayName || `@${found.username}`) : resolvedSomeoneId;
    }, [resolvedSomeoneId, members]);

    const loadButtonLabel = useMemo(() => {
        if (fromMode === "me") return "Load my messages";
        if (fromMode === "someone") {
            return resolvedSomeoneId ? `Load from ${someoneLabel}` : "Pick someone";
        }
        return "Load all messages";
    }, [fromMode, resolvedSomeoneId, someoneLabel]);

    const canLoadPrimary = fromMode !== "someone" || Boolean(resolvedSomeoneId);

    const handleCloseModal = useCallback((silent = false) => {
        if (!silent && isJobActiveRef.current) {
            const title = jobTitleRef.current || "MessageManager job";
            showToast({
                text: `${title} continues in the background.`,
                variant: "default",
            });
        }
        rootProps.onClose();
    }, [rootProps]);

    const executeLoad = useCallback(async (mode: "everyone" | "me" | "someone", targetAuthorId?: string) => {
        if (isJobActiveRef.current) return;
        if (resolvedScope.channelIds.length === 0) {
            showToast({ text: "Select a channel or DM first.", variant: "critical" });
            return;
        }
        if (mode === "someone" && !targetAuthorId) {
            showToast({ text: "Pick a member or paste a valid Discord User ID / @mention.", variant: "critical" });
            return;
        }

        setCustomScopeLabel(null);
        setClientFilters(prev => ({ ...prev, authorId: "", onlyMine: false }));

        const onlyMine = mode === "me";
        const useSearchApi = mode === "someone"
            || (onlyMine && Boolean(resolvedScope.guildId))
            || resolvedScope.mode === "guild";

        const filters: SearchFilters = {
            query: "",
            authorId: mode === "someone" ? (targetAuthorId ?? "") : "",
            afterDate: "",
            beforeDate: "",
            hasTypes: [],
            pinnedOnly: null,
            sortOrder: "desc",
            includeNsfw: true,
            onlyMine,
            maxMessages: 0, // 0 = unlimited
            searchMode: useSearchApi ? "search_api" : "channel_scan",
        };

        await startFetchJob(resolvedScope, effectiveScopeLabel, filters);
    }, [resolvedScope, effectiveScopeLabel]);

    const handleLoadPrimary = useCallback(() => {
        void executeLoad(fromMode, resolvedSomeoneId ?? undefined);
    }, [executeLoad, fromMode, resolvedSomeoneId]);

    const handleLoadAll = useCallback((onlyMine = false) => {
        const nextMode = onlyMine ? "me" : "everyone";
        setFromMode(nextMode);
        void executeLoad(nextMode);
    }, [executeLoad]);

    useEffect(() => {
        if (initialContext?.autoSearch && !mountSnap.isActive && !initialContext?.resumeJob) {
            const initMode = initialContext.authorId
                ? "someone"
                : initialContext.onlyMine
                    ? "me"
                    : "everyone";
            void executeLoad(initMode, initialContext.authorId);
        }
        // Only run autoSearch once on initial open
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const filterResult = useMemo(() => {
        return filterMessages(messages, clientFilters, {
            currentUserId,
            canManageInChannel: canManageMessagesInChannel,
            isDmChannel,
        });
    }, [messages, clientFilters, currentUserId]);

    const filteredMessages = filterResult.filtered;

    const selectedMessages = useMemo(() => {
        if (selectedIds.size === 0) return [];
        return filteredMessages.filter(m => selectedIds.has(m.id));
    }, [filteredMessages, selectedIds]);

    const quickStats = useMemo(() => computeAnalytics(filteredMessages), [filteredMessages]);

    const handleStartPurge = useCallback(async (targets: ManagedMessage[], options: MassDeleteOptions) => {
        if (isJobActiveRef.current) return;
        void startPurgeJob(targets, options, effectiveScopeLabel, resolvedScope);
        if (autoRunInBackground && !options.dryRun) {
            handleCloseModal(true);
            showToast({
                text: "Deleting in the background. You can keep chatting.",
                variant: "success",
            });
        }
    }, [effectiveScopeLabel, resolvedScope, autoRunInBackground, handleCloseModal]);

    const handleStartBulkEdit = useCallback(async (targets: ManagedMessage[], config: BulkEditConfig) => {
        if (isJobActiveRef.current) return;
        await startBulkEditJob(targets, config, effectiveScopeLabel);
    }, [effectiveScopeLabel]);

    const handleImportDataPackage = useCallback((imported: ManagedMessage[], label: string) => {
        importArchiveMessages(imported, label);
        setCustomScopeLabel(label);
        setActiveTab("messages");
        showToast({
            text: `Loaded ${imported.length.toLocaleString()} messages from archive`,
            variant: "success",
        });
    }, []);

    // All DMs has its own controls. Keep the toolbar there only while a fetch can still be stopped.
    const isFetching = isJobActive && activeJob?.kind === "fetch";
    const showToolbar = activeTab !== "all_dms" || isFetching;

    return (
        <Modal
            {...rootProps}
            onClose={() => handleCloseModal(false)}
            size="xl"
            title="Message Manager"
            subtitle={`${effectiveScopeLabel} · Safe pacing: 1 delete every ${(rateLimitConfig.deleteDelayMs / 1000).toFixed(1)}s`}
            input={
                <TabBar
                    type="top"
                    look="brand"
                    className="vc-mm-tabBar"
                    selectedItem={activeTab}
                    onItemSelect={id => setActiveTab(id as ManagerTabId)}
                >
                    <TabBar.Item id="messages" className="vc-mm-tabItem">
                        Messages ({filteredMessages.length})
                    </TabBar.Item>
                    <TabBar.Item id="purge" className="vc-mm-tabItem">
                        Mass delete{selectedIds.size > 0 ? ` (${selectedIds.size})` : ""}
                    </TabBar.Item>
                    <TabBar.Item id="all_dms" className="vc-mm-tabItem">
                        All DMs
                    </TabBar.Item>
                    <TabBar.Item id="tools" className="vc-mm-tabItem">
                        Export & tools
                    </TabBar.Item>
                </TabBar>
            }
        >
            <div className="vc-mm-root">
                {showToolbar && (
                    <div className="vc-mm-toolbar">
                        <span className="vc-mm-chip vc-mm-scope-chip" title={effectiveScopeLabel} dir="auto">
                            {effectiveScopeLabel}
                        </span>

                        <Button
                            size="small"
                            variant="secondary"
                            disabled={isJobActive}
                            aria-expanded={showChatPicker}
                            onClick={() => setShowChatPicker(v => !v)}
                        >
                            {showChatPicker ? "Done" : "Change chat"}
                        </Button>

                        <input
                            className="vc-mm-input vc-mm-toolbar-filter"
                            type="search"
                            dir="auto"
                            value={clientFilters.text}
                            onChange={e => setClientFilters(prev => ({ ...prev, text: e.target.value }))}
                            placeholder="Filter loaded messages..."
                            aria-label="Filter loaded messages"
                        />

                        {isFetching && activeTab !== "messages" ? (
                            <Button size="small" variant="dangerSecondary" onClick={cancelActiveJob}>
                                Stop loading ({messages.length.toLocaleString()})
                            </Button>
                        ) : (
                            <Button
                                size="small"
                                variant={activeTab === "purge" ? "secondary" : "primary"}
                                disabled={isJobActive || !canLoadPrimary}
                                onClick={handleLoadPrimary}
                            >
                                {isFetching ? "Loading…" : loadButtonLabel}
                            </Button>
                        )}
                    </div>
                )}

                {showToolbar && (activeTab === "messages" || !canLoadPrimary) && (
                    <div className="vc-mm-row" style={{ padding: "0 2px" }}>
                        <span className="vc-mm-label">Load from</span>
                        <div className="vc-mm-pill-group" role="group" aria-label="Load messages from">
                            {([
                                ["everyone", "Everyone"],
                                ["me", "Only me"],
                                ["someone", "Someone"],
                            ] as const).map(([key, label]) => (
                                <button
                                    key={key}
                                    type="button"
                                    aria-pressed={fromMode === key}
                                    className={`vc-mm-pill ${fromMode === key ? "vc-mm-pill-active" : ""}`}
                                    disabled={isJobActive}
                                    onClick={() => setFromMode(key)}
                                >
                                    {label}
                                </button>
                            ))}
                        </div>
                        {fromMode === "someone" && (
                            <>
                                <div style={{ minWidth: 220, flex: 1 }}>
                                    <SearchableSelect
                                        options={members.map(m => ({ value: m.id, label: m.label }))}
                                        value={selectedMemberId}
                                        placeholder={`Pick member (${members.length} cached)...`}
                                        maxVisibleItems={6}
                                        closeOnSelect
                                        clearable
                                        isDisabled={isJobActive}
                                        onChange={val => {
                                            setSelectedMemberId(val ?? "");
                                            if (val) setCustomAuthorInput("");
                                        }}
                                    />
                                </div>
                                <input
                                    className="vc-mm-input"
                                    style={{ width: 200 }}
                                    type="text"
                                    disabled={isJobActive}
                                    value={customAuthorInput}
                                    onChange={e => setCustomAuthorInput(e.target.value)}
                                    placeholder="Or @mention / User ID..."
                                    aria-label="Mention or user ID"
                                />
                            </>
                        )}
                    </div>
                )}

                {showChatPicker && showToolbar && (
                    <div className="vc-mm-card">
                        <div className="vc-mm-pill-group">
                            <button
                                type="button"
                                aria-pressed={scopeMode === "current_channel"}
                                className={`vc-mm-pill ${scopeMode === "current_channel" ? "vc-mm-pill-active" : ""}`}
                                onClick={() => {
                                    setCustomScopeLabel(null);
                                    setScopeMode("current_channel");
                                }}
                            >
                                Channel
                            </button>
                            <button
                                type="button"
                                aria-pressed={scopeMode === "guild"}
                                className={`vc-mm-pill ${scopeMode === "guild" ? "vc-mm-pill-active" : ""}`}
                                onClick={() => {
                                    setCustomScopeLabel(null);
                                    setScopeMode("guild");
                                }}
                            >
                                Entire server
                            </button>
                            <button
                                type="button"
                                aria-pressed={scopeMode === "dm"}
                                className={`vc-mm-pill ${scopeMode === "dm" ? "vc-mm-pill-active" : ""}`}
                                onClick={() => {
                                    setCustomScopeLabel(null);
                                    setScopeMode("dm");
                                }}
                            >
                                Direct message
                            </button>
                            <button
                                type="button"
                                className={`vc-mm-pill ${activeTab === "all_dms" ? "vc-mm-pill-active" : ""}`}
                                onClick={() => {
                                    setShowChatPicker(false);
                                    setActiveTab("all_dms");
                                }}
                            >
                                All DMs
                            </button>
                        </div>

                        {(scopeMode === "current_channel" || scopeMode === "guild") && (
                            <div className="vc-mm-row">
                                <div className="vc-mm-field vc-mm-field-grow">
                                    <span className="vc-mm-label">Server</span>
                                    <SearchableSelect
                                        options={guilds.map(g => ({ value: g.id, label: g.name }))}
                                        value={selectedGuildId}
                                        placeholder="Select server"
                                        maxVisibleItems={6}
                                        closeOnSelect
                                        onChange={val => {
                                            setCustomScopeLabel(null);
                                            setSelectedGuildId(val ?? "");
                                        }}
                                    />
                                </div>
                                {scopeMode === "current_channel" && (
                                    <div className="vc-mm-field vc-mm-field-grow">
                                        <span className="vc-mm-label">Channel</span>
                                        <SearchableSelect
                                            options={guildChannels.map(c => ({ value: c.id, label: `#${c.name}` }))}
                                            value={selectedChannelId}
                                            placeholder="Select channel"
                                            maxVisibleItems={6}
                                            closeOnSelect
                                            onChange={val => {
                                                setCustomScopeLabel(null);
                                                setSelectedChannelId(val ?? "");
                                            }}
                                        />
                                    </div>
                                )}
                            </div>
                        )}

                        {scopeMode === "dm" && (
                            <div className="vc-mm-field">
                                <span className="vc-mm-label">DM / Group DM</span>
                                <SearchableSelect
                                    options={dmChannels.map(c => ({ value: c.id, label: c.name }))}
                                    value={selectedDmId}
                                    placeholder="Select DM"
                                    maxVisibleItems={6}
                                    closeOnSelect
                                    onChange={val => {
                                        setCustomScopeLabel(null);
                                        setSelectedDmId(val ?? "");
                                    }}
                                />
                            </div>
                        )}
                    </div>
                )}

                <div className="vc-mm-body">
                    <ErrorBoundary>
                        {activeJob?.kind === "fetch" && activeTab === "messages" && (
                            <JobDashboard
                                title="Loading messages"
                                progress={activeJob}
                                logs={logs}
                                isPaused={isPaused}
                                onPauseToggle={togglePauseJob}
                                onCancel={cancelActiveJob}
                                onMinimize={() => handleCloseModal(false)}
                                onClearLogs={clearJobLogs}
                            />
                        )}

                        {activeTab === "messages" && (
                            <MessageListTab
                                scopeLabel={effectiveScopeLabel}
                                loadButtonLabel={loadButtonLabel}
                                canLoadPrimary={canLoadPrimary}
                                allMessages={messages}
                                filteredMessages={filteredMessages}
                                regexError={filterResult.regexError}
                                selectedIds={selectedIds}
                                currentUserId={currentUserId}
                                clientFilters={clientFilters}
                                onChangeClientFilters={setClientFilters}
                                onSetSelectedIds={setSelectedIds}
                                onMessageDeleted={applySingleMessageDeleted}
                                onMessageEdited={applySingleMessageEdited}
                                onSwitchTab={setActiveTab}
                                onOpenAllDms={() => setActiveTab("all_dms")}
                                onLoadPrimary={handleLoadPrimary}
                                onLoadAll={handleLoadAll}
                                isJobActive={isJobActive}
                            />
                        )}

                        {activeTab === "purge" && (
                            <PurgeTab
                                filteredMessages={filteredMessages}
                                selectedMessages={selectedMessages}
                                currentUserId={currentUserId}
                                rateLimitConfig={rateLimitConfig}
                                onUpdateRateLimitConfig={handleUpdateRateLimitConfig}
                                autoRunInBackground={autoRunInBackground}
                                onToggleAutoRunInBackground={handleToggleAutoRunInBackground}
                                activeJob={activeJob?.kind === "purge" ? activeJob : null}
                                logs={logs}
                                isPaused={isPaused}
                                isJobActive={isJobActive}
                                onStartPurge={handleStartPurge}
                                onPauseToggle={togglePauseJob}
                                onSkipBreak={skipRestBreak}
                                onCancelJob={cancelActiveJob}
                                onMinimize={() => handleCloseModal(false)}
                                onClearLogs={clearJobLogs}
                            />
                        )}

                        {activeTab === "all_dms" && (
                            <ExportAllDmsCard
                                currentUsername={currentUser?.username}
                                onMinimize={() => handleCloseModal(false)}
                                onOpenMessagesTab={() => setActiveTab("messages")}
                            />
                        )}

                        {activeTab === "tools" && (
                            <>
                                <ExportTab
                                    filteredMessages={filteredMessages}
                                    selectedMessages={selectedMessages}
                                    scopeLabel={effectiveScopeLabel}
                                    currentUsername={currentUser?.username}
                                />

                                <div className="vc-mm-kpi-grid">
                                    <div className="vc-mm-kpi">
                                        <div className="vc-mm-kpi-value">{quickStats.totalMessages.toLocaleString()}</div>
                                        <div className="vc-mm-kpi-label">Messages</div>
                                    </div>
                                    <div className="vc-mm-kpi">
                                        <div className="vc-mm-kpi-value">{quickStats.totalWords.toLocaleString()}</div>
                                        <div className="vc-mm-kpi-label">Words</div>
                                    </div>
                                    <div className="vc-mm-kpi">
                                        <div className="vc-mm-kpi-value">{quickStats.uniqueAuthors}</div>
                                        <div className="vc-mm-kpi-label">Authors</div>
                                    </div>
                                    <div className="vc-mm-kpi">
                                        <div className="vc-mm-kpi-value">{quickStats.attachmentCount}</div>
                                        <div className="vc-mm-kpi-label">Files</div>
                                    </div>
                                </div>

                                <div className="vc-mm-card">
                                    <div className="vc-mm-between">
                                        <Span size="sm"><strong>Detailed analytics</strong></Span>
                                        <Button size="small" variant="secondary" onClick={() => setShowAnalytics(v => !v)}>
                                            {showAnalytics ? "Hide" : "Show charts"}
                                        </Button>
                                    </div>
                                    {showAnalytics && (
                                        <AnalyticsTab messages={filteredMessages} />
                                    )}
                                </div>

                                <div className="vc-mm-card">
                                    <div className="vc-mm-between">
                                        <Span size="sm"><strong>Bulk edit your messages</strong></Span>
                                        <Button size="small" variant="secondary" onClick={() => setShowBulkEdit(v => !v)}>
                                            {showBulkEdit ? "Hide" : "Open bulk edit"}
                                        </Button>
                                    </div>
                                    {showBulkEdit && (
                                        <BulkEditTab
                                            filteredMessages={filteredMessages}
                                            selectedMessages={selectedMessages}
                                            currentUserId={currentUserId}
                                            rateLimitConfig={rateLimitConfig}
                                            onUpdateRateLimitConfig={handleUpdateRateLimitConfig}
                                            activeJob={activeJob?.kind === "bulk_edit" ? activeJob : null}
                                            logs={logs}
                                            isPaused={isPaused}
                                            isJobActive={isJobActive}
                                            onStartBulkEdit={handleStartBulkEdit}
                                            onPauseToggle={togglePauseJob}
                                            onSkipBreak={skipRestBreak}
                                            onCancelJob={cancelActiveJob}
                                            onMinimize={() => handleCloseModal(false)}
                                            onClearLogs={clearJobLogs}
                                        />
                                    )}
                                </div>

                                <div className="vc-mm-card">
                                    <div className="vc-mm-between">
                                        <Span size="sm"><strong>Discord data package (.zip)</strong></Span>
                                        <Button size="small" variant="secondary" onClick={() => setShowDataPackage(v => !v)}>
                                            {showDataPackage ? "Hide" : "Import ZIP"}
                                        </Button>
                                    </div>
                                    {showDataPackage && (
                                        <DataPackageTab onImportMessages={handleImportDataPackage} />
                                    )}
                                </div>
                            </>
                        )}
                    </ErrorBoundary>
                </div>
            </div>
        </Modal>
    );
}

export function openMessageManagerModal(initialContext?: InitialModalContext) {
    closeModal(MODAL_KEY);
    openModal(
        props => (
            <ErrorBoundary>
                <MessageManagerModalContent
                    rootProps={props}
                    initialContext={initialContext}
                />
            </ErrorBoundary>
        ),
        { modalKey: MODAL_KEY }
    );
}
