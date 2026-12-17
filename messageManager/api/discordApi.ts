/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Logger } from "@utils/Logger";
import { Channel, Guild, User } from "@vencord/discord-types";
import {
    ChannelStore,
    GuildChannelStore,
    GuildMemberStore,
    GuildStore,
    MessageRequestStore,
    MessageStore,
    PermissionsBits,
    PermissionStore,
    PrivateChannelSortStore,
    ReadStateStore,
    RelationshipStore,
    RestAPI,
    SelectedChannelStore,
    SelectedGuildStore,
    UserAffinitiesStore,
    UserStore,
} from "@webpack/common";

import type {
    BulkEditConfig,
    ChannelChoice,
    DmDiscoveryDepth,
    JobLogEntry,
    JobProgress,
    ManagedMessage,
    MassDeleteOptions,
    SearchFilters,
    TargetScope,
} from "../types";
import {
    buildInitialTimelineWindows,
    buildSearchTabsRequestBody,
    extractChannelsFromSearchTabResult,
    formatRawDmChannelName,
    getDepthLimits,
    isCaptchaOrAuthBlockError,
    isPlaceholderChannelName,
    mergeChannelChoices,
    SEARCH_TAB_NAMES,
    type SearchTabProbeStrategy,
    splitUncoveredWindow,
    type TimeWindow,
} from "../utils/dmDiscovery";
import { ZipChannelSummary } from "../utils/exporters";
import {
    computeBulkEditContent,
    isMessageDeletable,
    isMessageEditable,
    matchesDirectScanFilters,
} from "../utils/filterEngine";
import {
    ConcurrentReadScheduler,
    estimateDurationMs,
    JobAbortedError,
    RateLimiterHooks,
    runWithConcurrency,
    SafeRateLimiter,
} from "../utils/rateLimiter";
import { dateToSnowflake, decrementSnowflake, incrementSnowflake, isValidSnowflake, snowflakeToTimestamp } from "../utils/snowflake";

export const logger = new Logger("MessageManager");

export type { ChannelChoice };

export interface UserChoice {
    id: string;
    username: string;
    displayName: string;
    label: string;
}

export interface GuildChoice {
    id: string;
    name: string;
}

export function getCurrentUserInfo(): User | undefined {
    try {
        return UserStore?.getCurrentUser?.();
    } catch {
        return undefined;
    }
}

export function getCurrentLocationIds(): { guildId?: string; channelId?: string; } {
    try {
        return {
            guildId: SelectedGuildStore?.getGuildId?.() ?? undefined,
            channelId: SelectedChannelStore?.getChannelId?.() ?? undefined,
        };
    } catch {
        return {};
    }
}

export function getGuildList(): GuildChoice[] {
    try {
        const guilds: Guild[] = GuildStore?.getGuildsArray?.() ?? [];
        return guilds
            .filter(g => Boolean(g?.id))
            .map(g => ({ id: g.id, name: g.name || g.id }))
            .sort((a, b) => a.name.localeCompare(b.name));
    } catch {
        return [];
    }
}

export function getChannelDisplayName(channel: Channel | undefined): string {
    if (!channel) return "Unknown Channel";
    if (channel.isDM?.() || channel.type === 1) {
        const recipientId = channel.getRecipientId?.();
        const user = recipientId ? UserStore.getUser(recipientId) : undefined;
        if (user) {
            return `DM: ${user.globalName || user.username}`;
        }
        const raw = channel.rawRecipients?.[0];
        if (raw) {
            return `DM: ${raw.global_name || raw.username}`;
        }
        return channel.name || `DM (${channel.id})`;
    }
    if (channel.isGroupDM?.() || channel.type === 3) {
        if (channel.name) return `Group: ${channel.name}`;
        const names = (channel.rawRecipients ?? [])
            .map(r => r.global_name || r.username)
            .filter(Boolean)
            .slice(0, 3);
        return names.length > 0 ? `Group: ${names.join(", ")}` : `Group DM (${channel.id})`;
    }
    return channel.name || channel.id;
}

export function getTextChannelsForGuild(guildId: string): ChannelChoice[] {
    const seen = new Set<string>();
    const list: ChannelChoice[] = [];

    try {
        const guildChannels = GuildChannelStore?.getChannels?.(guildId);
        const selectable = guildChannels?.SELECTABLE ?? [];
        for (const entry of selectable) {
            const ch = (entry as any)?.channel ?? entry;
            if (!ch?.id || seen.has(ch.id)) continue;
            try {
                if (!PermissionStore?.can?.(PermissionsBits.VIEW_CHANNEL, ch)) continue;
            } catch {
                continue;
            }
            seen.add(ch.id);
            list.push({
                id: ch.id,
                name: ch.name || ch.id,
                guildId,
                isDm: false,
                isGroupDm: false,
                isThread: false,
            });
        }

        const threads = ChannelStore?.getAllThreadsForGuild?.(guildId) ?? [];
        for (const th of threads) {
            if (!th?.id || seen.has(th.id)) continue;
            try {
                if (!PermissionStore?.can?.(PermissionsBits.VIEW_CHANNEL, th)) continue;
            } catch {
                continue;
            }
            seen.add(th.id);
            list.push({
                id: th.id,
                name: `${th.name || th.id} (thread)`,
                guildId,
                isDm: false,
                isGroupDm: false,
                isThread: true,
            });
        }
    } catch (err) {
        logger.warn("Failed reading guild channels", err);
    }

    return list;
}

export function getDirectMessageChannels(): ChannelChoice[] {
    const currentUserId = getCurrentUserInfo()?.id;
    const byId = new Map<string, ChannelChoice>();

    const addChannel = (
        ch: Channel | undefined,
        source: "open" | "store" = "store",
        knownRecipientId?: string
    ) => {
        if (!ch?.id) return;
        const isGroupDm = Boolean(ch.isGroupDM?.() || ch.type === 3);
        const isPrivate = Boolean(ch.isDM?.() || isGroupDm || ch.type === 1 || ch.type === 3 || !ch.guild_id);
        if (!isPrivate) return;

        const rawRecipient = (ch as any).rawRecipients?.find?.((r: any) => r?.id && r.id !== currentUserId)
            ?? (ch as any).rawRecipients?.[0];
        const recipientId = isGroupDm
            ? undefined
            : (knownRecipientId || ch.getRecipientId?.() || rawRecipient?.id || undefined);

        const nextChoice: ChannelChoice = {
            id: ch.id,
            name: getChannelDisplayName(ch),
            isDm: true,
            isGroupDm,
            isThread: false,
            recipientId,
            discoverySource: source,
        };

        const prev = byId.get(ch.id);
        if (!prev) {
            byId.set(ch.id, nextChoice);
        } else if (
            (isPlaceholderChannelName(prev.name, prev.id) && !isPlaceholderChannelName(nextChoice.name, nextChoice.id))
            || (!prev.recipientId && nextChoice.recipientId)
        ) {
            byId.set(ch.id, {
                ...prev,
                name: isPlaceholderChannelName(prev.name, prev.id) ? nextChoice.name : prev.name,
                recipientId: prev.recipientId || nextChoice.recipientId,
            });
        }
    };

    try {
        for (const ch of ChannelStore?.getSortedPrivateChannels?.() ?? []) {
            addChannel(ch, "open");
        }

        const mutablePrivates = Object.values(ChannelStore?.getMutablePrivateChannels?.() ?? {});
        for (const ch of mutablePrivates) {
            if (ch && (ch.isDM?.() || ch.isGroupDM?.() || ch.type === 1 || ch.type === 3)) {
                addChannel(ch, "store");
            }
        }

        for (const id of ChannelStore?.getChannelIds?.(null) ?? []) {
            const ch = ChannelStore?.getChannel?.(id);
            if (ch && !ch.guild_id && (ch.isDM?.() || ch.isGroupDM?.() || ch.type === 1 || ch.type === 3)) {
                addChannel(ch, "store");
            }
        }

        for (const id of PrivateChannelSortStore?.getPrivateChannelIds?.() ?? []) {
            const ch = ChannelStore?.getChannel?.(id);
            if (ch && (ch.isDM?.() || ch.isGroupDM?.() || ch.type === 1 || ch.type === 3)) {
                addChannel(ch, "store");
            }
        }

        const requestIds = Array.from(MessageRequestStore?.getMessageRequestChannelIds?.() ?? []);
        for (const id of requestIds) {
            const ch = ChannelStore?.getChannel?.(id);
            if (ch && !ch.guild_id) {
                addChannel(ch, "store");
            }
        }

        const dmsByUser = ChannelStore?.getMutableDMsByUserIds?.() ?? {};
        for (const [uid, chId] of Object.entries(dmsByUser)) {
            if (chId) {
                addChannel(ChannelStore?.getChannel?.(chId), "store", uid);
            }
        }

        const knownUserIds = new Set<string>([
            ...(RelationshipStore?.getFriendIDs?.() ?? []),
            ...(RelationshipStore?.getBlockedIDs?.() ?? []),
            ...(RelationshipStore?.getIgnoredIDs?.() ?? []),
            ...Array.from(RelationshipStore?.getMutableRelationships?.()?.keys?.() ?? []),
        ]);
        for (const aff of UserAffinitiesStore?.getUserAffinities?.() ?? []) {
            if (aff?.otherUserId) knownUserIds.add(aff.otherUserId);
        }

        for (const uid of knownUserIds) {
            const chId = ChannelStore?.getDMFromUserId?.(uid);
            if (chId) {
                addChannel(ChannelStore?.getChannel?.(chId), "store", uid);
            }
        }
    } catch {
        // Return any cached private channels discovered so far
    }

    return Array.from(byId.values());
}

export async function fetchAllPrivateChannels(): Promise<ChannelChoice[]> {
    const currentUserId = getCurrentUserInfo()?.id;
    try {
        await ChannelStore?.loadAllGuildAndPrivateChannelsFromDisk?.();
    } catch {
        // Disk cache may already be loaded or unavailable
    }

    const cached = getDirectMessageChannels();
    const apiChannels: ChannelChoice[] = [];

    try {
        const res = await RestAPI.get({ url: "/users/@me/channels" });
        const rows: any[] = Array.isArray(res?.body) ? res.body : [];
        for (const raw of rows) {
            if (!raw?.id) continue;
            const id = String(raw.id);
            const formatted = formatRawDmChannelName(raw, currentUserId);
            apiChannels.push({
                id,
                name: formatted.name,
                isDm: true,
                isGroupDm: formatted.isGroupDm,
                isThread: false,
                recipientId: formatted.recipientId,
                discoverySource: "open",
            });
        }
    } catch (err) {
        logger.warn("Failed fetching /users/@me/channels; using cached private channels", err);
    }

    return mergeChannelChoices(cached, apiChannels).merged;
}

export function getMembersForContext(guildId?: string, channelId?: string): UserChoice[] {
    const map = new Map<string, UserChoice>();

    const upsert = (id: string, username?: string, displayName?: string) => {
        if (!id) return;
        const uname = username || id;
        const dname = displayName || uname;
        const label = dname !== uname ? `${dname} (@${uname})` : `@${uname}`;
        const existing = map.get(id);
        if (!existing || (existing.username === id && uname !== id)) {
            map.set(id, { id, username: uname, displayName: dname, label });
        }
    };

    try {
        const self = UserStore?.getCurrentUser?.();
        if (self?.id) {
            upsert(self.id, self.username, self.globalName || self.username);
        }
    } catch {
        // ignore store read failure
    }

    if (guildId) {
        try {
            const memberIds = GuildMemberStore?.getMemberIds?.(guildId) ?? [];
            for (const uid of memberIds) {
                const user = UserStore?.getUser?.(uid);
                const nick = GuildMemberStore?.getNick?.(guildId, uid);
                if (user || nick) {
                    upsert(uid, user?.username, nick || user?.globalName || user?.username);
                }
            }
        } catch {
            // ignore
        }
    }

    if (channelId) {
        try {
            const ch = ChannelStore?.getChannel?.(channelId);
            const recipientId = ch?.getRecipientId?.();
            if (recipientId) {
                const u = UserStore?.getUser?.(recipientId);
                upsert(recipientId, u?.username, u?.globalName || u?.username);
            }
            for (const r of ch?.rawRecipients ?? []) {
                if (r?.id) upsert(r.id, r.username, r.global_name || r.username);
            }
        } catch {
            // ignore
        }

        try {
            const cachedMsgs = MessageStore?.getMessages?.(channelId)?._array ?? [];
            for (const msg of cachedMsgs) {
                const a = msg?.author;
                if (a?.id) {
                    const nick = guildId ? GuildMemberStore?.getNick?.(guildId, a.id) : null;
                    upsert(a.id, a.username, nick || a.globalName || a.username);
                }
            }
        } catch {
            // ignore
        }
    }

    return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label));
}

export function canManageMessagesInChannel(channelId: string): boolean {
    try {
        const ch = ChannelStore?.getChannel?.(channelId);
        if (!ch) return false;
        if (isDmChannel(channelId)) return false;
        return Boolean(PermissionStore?.can?.(PermissionsBits.MANAGE_MESSAGES, ch));
    } catch {
        return false;
    }
}

export function isDmChannel(channelId: string): boolean {
    try {
        const ch = ChannelStore?.getChannel?.(channelId);
        if (!ch) return false;
        return Boolean(ch.isPrivate?.() || ch.type === 1 || ch.type === 3);
    } catch {
        return false;
    }
}

export function resolveChannelNames(channelIds: string[]): Record<string, string> {
    const names: Record<string, string> = {};
    for (const id of channelIds) {
        try {
            const ch = ChannelStore?.getChannel?.(id);
            names[id] = ch ? getChannelDisplayName(ch) : id;
        } catch {
            names[id] = id;
        }
    }
    return names;
}

export function normalizeApiMessage(
    raw: any,
    channelNames: Record<string, string> = {},
    guildNameLookup?: (guildId?: string) => string | undefined
): ManagedMessage {
    const channelId = String(raw.channel_id ?? "");
    const ch = ChannelStore.getChannel(channelId);
    const guildId = raw.guild_id ? String(raw.guild_id) : ch?.guild_id || undefined;
    const channelName = channelNames[channelId] ?? (ch ? getChannelDisplayName(ch) : channelId);
    const guildName = guildId
        ? guildNameLookup?.(guildId) ?? GuildStore.getGuild(guildId)?.name
        : undefined;

    const author = raw.author ?? {};
    const attachments = Array.isArray(raw.attachments)
        ? raw.attachments.map((a: any) => ({
            id: String(a.id ?? ""),
            filename: String(a.filename ?? "attachment"),
            url: String(a.url ?? ""),
            proxyUrl: a.proxy_url ? String(a.proxy_url) : undefined,
            size: Number(a.size ?? 0),
            contentType: a.content_type ? String(a.content_type) : undefined,
            width: typeof a.width === "number" ? a.width : undefined,
            height: typeof a.height === "number" ? a.height : undefined,
            durationSecs: typeof a.duration_secs === "number" ? a.duration_secs : undefined,
            waveform: a.waveform ? String(a.waveform) : undefined,
        }))
        : [];

    const embeds = Array.isArray(raw.embeds)
        ? raw.embeds.map((e: any) => ({
            title: e.title ? String(e.title) : undefined,
            description: e.description ? String(e.description) : undefined,
            url: e.url ? String(e.url) : undefined,
            color: typeof e.color === "number" ? e.color : undefined,
            authorName: e.author?.name ? String(e.author.name) : undefined,
            footerText: e.footer?.text ? String(e.footer.text) : undefined,
            thumbnailUrl: e.thumbnail?.url ? String(e.thumbnail.url) : undefined,
            imageUrl: e.image?.url ? String(e.image.url) : undefined,
            fields: Array.isArray(e.fields)
                ? e.fields.map((f: any) => ({
                    name: String(f.name ?? ""),
                    value: String(f.value ?? ""),
                    inline: Boolean(f.inline),
                }))
                : undefined,
        }))
        : [];

    const reactions = Array.isArray(raw.reactions)
        ? raw.reactions.map((r: any) => ({
            emojiName: String(r.emoji?.name ?? "?"),
            emojiId: r.emoji?.id ? String(r.emoji.id) : null,
            animated: Boolean(r.emoji?.animated),
            count: Number(r.count ?? 1),
            me: Boolean(r.me),
        }))
        : [];

    const mentionIds = Array.isArray(raw.mentions)
        ? raw.mentions.map((u: any) => String(u.id ?? u)).filter(Boolean)
        : [];

    const stickerCount = Array.isArray(raw.sticker_items)
        ? raw.sticker_items.length
        : Array.isArray(raw.stickers)
            ? raw.stickers.length
            : 0;

    return {
        id: String(raw.id),
        channelId,
        channelName,
        guildId,
        guildName,
        authorId: String(author.id ?? ""),
        authorUsername: String(author.username ?? "unknown"),
        authorDisplayName: author.global_name ? String(author.global_name) : undefined,
        authorAvatar: author.avatar ? String(author.avatar) : null,
        authorBot: Boolean(author.bot),
        content: String(raw.content ?? ""),
        timestamp: String(raw.timestamp ?? new Date().toISOString()),
        editedTimestamp: raw.edited_timestamp ? String(raw.edited_timestamp) : null,
        type: Number(raw.type ?? 0),
        flags: typeof raw.flags === "number" ? raw.flags : undefined,
        pinned: Boolean(raw.pinned),
        attachments,
        embeds,
        reactions,
        mentionIds,
        mentionRoles: Array.isArray(raw.mention_roles) ? raw.mention_roles.map(String) : [],
        mentionEveryone: Boolean(raw.mention_everyone),
        stickerCount,
        referencedMessage: raw.message_reference
            ? {
                messageId: raw.message_reference.message_id ? String(raw.message_reference.message_id) : undefined,
                channelId: raw.message_reference.channel_id ? String(raw.message_reference.channel_id) : undefined,
                guildId: raw.message_reference.guild_id ? String(raw.message_reference.guild_id) : undefined,
            }
            : null,
        callEndedTimestamp: raw.call?.ended_timestamp ? String(raw.call.ended_timestamp) : null,
        source: "api",
    };
}

export interface JobCallbacks {
    signal?: AbortSignal;
    onProgress: (progress: JobProgress) => void;
    onLog: (entry: JobLogEntry) => void;
    onMessagesBatch?: (batch: ManagedMessage[]) => void;
}

function makeLog(level: JobLogEntry["level"], message: string): JobLogEntry {
    return {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        timestamp: Date.now(),
        level,
        message,
    };
}

function buildLimiterHooks(
    callbacks: JobCallbacks,
    getCurrentProgress: () => JobProgress
): RateLimiterHooks {
    return {
        signal: callbacks.signal,
        onPhaseChange: (phase, detail) => {
            const base = getCurrentProgress();
            callbacks.onProgress({
                ...base,
                phase,
                waitRemainingMs: detail?.waitRemainingMs ?? base.waitRemainingMs,
                restRemainingSec: detail?.restRemainingSec ?? base.restRemainingSec,
            });
        },
        onRateLimitHit: () => {
            const base = getCurrentProgress();
            callbacks.onProgress({
                ...base,
                rateLimitHits: base.rateLimitHits + 1,
            });
        },
        onLog: (level, message) => {
            callbacks.onLog(makeLog(level, message));
        },
    };
}

function extractDiscordErrorInfo(err: any): { status: number; code: number; message: string; } {
    const status = Number(err?.status ?? err?.statusCode ?? 0);
    const code = Number(err?.body?.code ?? err?.code ?? 0);
    const message = String(err?.body?.message ?? err?.message ?? "Unknown Discord API error");
    return { status, code, message };
}

/**
 * Fetches messages via Discord's search endpoint (or direct channel scan) with
 * automatic offset-to-snowflake cursor roll-over, 202 indexing backoff, and 429 pacing.
 */
export async function fetchMessagesForScope(
    scope: TargetScope,
    filters: SearchFilters,
    rateLimiter: SafeRateLimiter,
    callbacks: JobCallbacks
): Promise<ManagedMessage[]> {
    const currentUser = getCurrentUserInfo();
    const effectiveAuthorId = filters.onlyMine
        ? currentUser?.id ?? filters.authorId.trim()
        : filters.authorId.trim();

    const collected: ManagedMessage[] = [];
    const seenIds = new Set<string>();
    const maxCap = filters.maxMessages <= 0 ? Infinity : Math.max(1, filters.maxMessages);

    let progress: JobProgress = {
        kind: "fetch",
        phase: "running",
        total: 0,
        processed: 0,
        succeeded: 0,
        skipped: 0,
        failed: 0,
        rateLimitHits: 0,
        waitRemainingMs: 0,
        restRemainingSec: 0,
        startedAt: Date.now(),
        etaMs: 0,
    };

    const emitProgress = (patch: Partial<JobProgress>) => {
        progress = { ...progress, ...patch };
        callbacks.onProgress(progress);
    };

    const limiterHooks = buildLimiterHooks(callbacks, () => progress);
    rateLimiter.resetPacing();

    const channelNames = {
        ...resolveChannelNames(scope.channelIds),
        ...scope.channelNames,
    };

    const pushBatch = (rawMessages: any[]) => {
        const batch: ManagedMessage[] = [];
        for (const raw of rawMessages) {
            if (!raw?.id || seenIds.has(String(raw.id))) continue;
            seenIds.add(String(raw.id));
            batch.push(normalizeApiMessage(raw, channelNames));
        }
        if (batch.length > 0) {
            collected.push(...batch);
            callbacks.onMessagesBatch?.(batch);
        }
        return batch.length;
    };

    try {
        if (filters.searchMode === "search_api" && scope.guildId) {
            await fetchViaSearchEndpoint({
                url: `/guilds/${scope.guildId}/messages/search`,
                channelIds: scope.mode === "guild" ? [] : scope.channelIds,
                effectiveAuthorId,
                filters,
                maxCap,
                rateLimiter,
                limiterHooks,
                pushBatch,
                getCollectedCount: () => collected.length,
                emitProgress,
                onLog: callbacks.onLog,
            });
        } else if (filters.searchMode === "search_api") {
            const targetChannels = scope.channelIds;
            for (let i = 0; i < targetChannels.length; i++) {
                if (collected.length >= maxCap) break;
                const channelId = targetChannels[i];
                const chLabel = channelNames[channelId] || channelId;
                callbacks.onLog(makeLog("info", `Searching #${chLabel} (${i + 1}/${targetChannels.length})...`));
                emitProgress({ currentItemLabel: `#${chLabel}` });

                await fetchViaSearchEndpoint({
                    url: `/channels/${channelId}/messages/search`,
                    channelIds: [],
                    effectiveAuthorId,
                    filters,
                    maxCap,
                    rateLimiter,
                    limiterHooks,
                    pushBatch,
                    getCollectedCount: () => collected.length,
                    emitProgress,
                    onLog: callbacks.onLog,
                });
            }
        } else {
            // Direct channel history scan (works even when search index lags or in fresh DMs)
            const targetChannels = scope.channelIds;
            const concurrency = Math.min(5, Math.max(1, targetChannels.length));
            const readScheduler = new ConcurrentReadScheduler(rateLimiter, {
                concurrency,
                globalGapMs: 70,
                bucketGapMs: 90,
            });
            let doneChannels = 0;

            await runWithConcurrency(targetChannels, concurrency, callbacks.signal, async channelId => {
                if (collected.length >= maxCap) return;
                const chLabel = channelNames[channelId] || channelId;
                if (targetChannels.length <= 20) {
                    callbacks.onLog(makeLog("info", `Scanning channel history #${chLabel}...`));
                }
                emitProgress({ currentItemLabel: `#${chLabel}` });

                await fetchViaDirectChannelScan({
                    channelId,
                    channelNames,
                    effectiveAuthorId,
                    filters,
                    maxCap,
                    rateLimiter,
                    readScheduler,
                    limiterHooks,
                    seenIds,
                    collected,
                    callbacks,
                    emitProgress: scanPatch => {
                        emitProgress({
                            processed: targetChannels.length > 1 ? doneChannels : scanPatch.processed,
                            succeeded: collected.length,
                            total: Number.isFinite(maxCap)
                                ? maxCap
                                : (targetChannels.length > 1 ? targetChannels.length : collected.length),
                            currentItemLabel: scanPatch.currentItemLabel,
                        });
                    },
                });
                doneChannels++;
            });
        }

        emitProgress({
            phase: "completed",
            processed: collected.length,
            succeeded: collected.length,
            total: collected.length,
        });
        callbacks.onLog(makeLog("success", `Fetch finished. Loaded ${collected.length} messages.`));
        return collected;
    } catch (err: any) {
        if (err instanceof JobAbortedError || callbacks.signal?.aborted) {
            emitProgress({ phase: "cancelled" });
            callbacks.onLog(makeLog("warn", `Fetch cancelled after loading ${collected.length} messages.`));
            return collected;
        }
        const info = extractDiscordErrorInfo(err);
        emitProgress({ phase: "error", errorMessage: info.message });
        callbacks.onLog(makeLog("error", `Fetch failed (${info.status || info.code}): ${info.message}`));
        throw err;
    }
}

async function fetchViaSearchEndpoint(params: {
    url: string;
    channelIds: string[];
    effectiveAuthorId: string;
    filters: SearchFilters;
    maxCap: number;
    rateLimiter: SafeRateLimiter;
    limiterHooks: RateLimiterHooks;
    pushBatch: (raws: any[]) => number;
    getCollectedCount: () => number;
    emitProgress: (patch: Partial<JobProgress>) => void;
    onLog: (entry: JobLogEntry) => void;
}) {
    const {
        url,
        channelIds,
        effectiveAuthorId,
        filters,
        maxCap,
        rateLimiter,
        limiterHooks,
        pushBatch,
        getCollectedCount,
        emitProgress,
        onLog,
    } = params;

    let offset = 0;
    let minId = filters.afterDate ? dateToSnowflake(filters.afterDate) : "";
    let maxId = filters.beforeDate ? dateToSnowflake(filters.beforeDate) : "";

    while (getCollectedCount() < maxCap) {
        const query: Record<string, any> = {
            sort_by: "timestamp",
            sort_order: filters.sortOrder,
            offset,
        };
        if (filters.query.trim()) query.content = filters.query.trim();
        if (effectiveAuthorId) query.author_id = effectiveAuthorId;
        if (channelIds.length === 1) query.channel_id = channelIds[0];
        else if (channelIds.length > 1) query.channel_id = channelIds;
        if (filters.hasTypes.length > 0) query.has = filters.hasTypes;
        if (filters.pinnedOnly !== null) query.pinned = filters.pinnedOnly;
        if (filters.includeNsfw) query.include_nsfw = true;
        if (minId) query.min_id = minId;
        if (maxId) query.max_id = maxId;

        const res = await rateLimiter.executeWithBackoff(
            "search",
            () => RestAPI.get({ url, query }),
            limiterHooks
        );

        const body = res?.body ?? {};
        const totalResults = Number(body.total_results ?? 0);
        const groups: any[][] = Array.isArray(body.messages) ? body.messages : [];

        if (groups.length === 0) break;

        const hits: any[] = [];
        let boundaryId = "";
        for (const group of groups) {
            if (!Array.isArray(group)) continue;
            const hit = group.find(m => m?.hit) ?? group[0];
            if (hit?.id) {
                hits.push(hit);
                boundaryId = String(hit.id);
            }
        }

        if (hits.length === 0) break;

        // Trim to maxCap if bounded
        const slicedHits = Number.isFinite(maxCap)
            ? hits.slice(0, Math.max(0, maxCap - getCollectedCount()))
            : hits;
        pushBatch(slicedHits);

        const countNow = getCollectedCount();
        emitProgress({
            total: Number.isFinite(maxCap) ? Math.min(totalResults || countNow, maxCap) : (totalResults || countNow),
            processed: countNow,
            succeeded: countNow,
        });

        if (getCollectedCount() >= maxCap) break;

        // Discord caps search offset at ~5000-9975 depending on surface.
        // Roll over to a snowflake boundary well before the hard ceiling!
        offset += groups.length;
        if (offset >= 4975 && boundaryId) {
            if (filters.sortOrder === "desc") {
                maxId = decrementSnowflake(boundaryId);
            } else {
                minId = incrementSnowflake(boundaryId);
            }
            offset = 0;
            onLog(makeLog("info", `Reached search offset window; advancing snowflake cursor to ${maxId || minId}.`));
        } else if (totalResults > 0 && offset >= totalResults) {
            break;
        }
    }
}

async function fetchViaDirectChannelScan(params: {
    channelId: string;
    channelNames: Record<string, string>;
    effectiveAuthorId: string;
    filters: SearchFilters;
    maxCap: number;
    rateLimiter: SafeRateLimiter;
    readScheduler?: ConcurrentReadScheduler;
    limiterHooks: RateLimiterHooks;
    seenIds: Set<string>;
    collected: ManagedMessage[];
    callbacks: JobCallbacks;
    emitProgress: (patch: Partial<JobProgress>) => void;
}) {
    const {
        channelId,
        channelNames,
        effectiveAuthorId,
        filters,
        maxCap,
        rateLimiter,
        readScheduler = new ConcurrentReadScheduler(rateLimiter, { concurrency: 1, globalGapMs: 70, bucketGapMs: 90 }),
        limiterHooks,
        seenIds,
        collected,
        callbacks,
        emitProgress,
    } = params;

    let beforeId = filters.beforeDate ? dateToSnowflake(filters.beforeDate) : "";
    const minBoundary = filters.afterDate ? BigInt(dateToSnowflake(filters.afterDate)) : null;
    let pagesScanned = 0;
    const bucketKey = `ch:${channelId}`;

    while (collected.length < maxCap) {
        const query: Record<string, any> = { limit: 100 };
        if (beforeId) query.before = beforeId;

        const res = await readScheduler.execute(
            bucketKey,
            () => RestAPI.get({ url: `/channels/${channelId}/messages`, query }),
            limiterHooks
        );
        pagesScanned++;

        const rows: any[] = Array.isArray(res?.body) ? res.body : [];
        if (rows.length === 0) break;

        const batch: ManagedMessage[] = [];
        let reachedMinBoundary = false;

        for (const raw of rows) {
            if (!raw?.id) continue;
            const idStr = String(raw.id);
            if (minBoundary !== null && BigInt(idStr) < minBoundary) {
                reachedMinBoundary = true;
                continue;
            }
            if (seenIds.has(idStr)) continue;

            const normalized = normalizeApiMessage(raw, channelNames);
            if (
                matchesDirectScanFilters(normalized, {
                    authorId: effectiveAuthorId || undefined,
                    query: filters.query,
                    afterDate: filters.afterDate,
                    beforeDate: filters.beforeDate,
                    hasTypes: filters.hasTypes,
                    pinnedOnly: filters.pinnedOnly,
                })
            ) {
                seenIds.add(idStr);
                batch.push(normalized);
                if (collected.length + batch.length >= maxCap) break;
            }
        }

        if (batch.length > 0) {
            const room = Number.isFinite(maxCap) ? Math.max(0, maxCap - collected.length) : batch.length;
            const accepted = room < batch.length ? batch.slice(0, room) : batch;
            if (accepted.length > 0) {
                collected.push(...accepted);
                callbacks.onMessagesBatch?.(accepted);
            }
        }

        const chLabel = channelNames[channelId] || channelId;
        emitProgress({
            total: Number.isFinite(maxCap) ? maxCap : collected.length,
            processed: collected.length,
            succeeded: collected.length,
            currentItemLabel: `#${chLabel} — ${pagesScanned} page(s) scanned, ${collected.length} loaded`,
        });

        const lastRawId = rows[rows.length - 1]?.id;
        if (!lastRawId || rows.length < 100 || reachedMinBoundary) break;
        beforeId = String(lastRawId);
    }
}

/**
 * Deletes a single message immediately via Discord REST API.
 */
export async function deleteSingleMessage(channelId: string, messageId: string): Promise<void> {
    await RestAPI.del({
        url: `/channels/${channelId}/messages/${messageId}`,
    });
}

/**
 * Edits a single message immediately via Discord REST API.
 */
export async function editSingleMessage(channelId: string, messageId: string, content: string): Promise<void> {
    await RestAPI.patch({
        url: `/channels/${channelId}/messages/${messageId}`,
        body: { content },
    });
}

/**
 * Executes a rate-limited mass deletion job with per-message permission guards,
 * optional edit-before-delete overwrite, dry-run mode, rest breaks, and 429 backoff.
 */
export async function runMassDelete(
    messages: ManagedMessage[],
    options: MassDeleteOptions,
    rateLimiter: SafeRateLimiter,
    callbacks: JobCallbacks & {
        onMessageDeleted?: (messageId: string) => void;
    }
): Promise<JobProgress> {
    const currentUser = getCurrentUserInfo();
    const currentUserId = currentUser?.id ?? "";
    const rlConfig = rateLimiter.getConfig();

    const eligible: ManagedMessage[] = [];
    let preSkipped = 0;

    for (const msg of messages) {
        if (options.onlyMine && msg.authorId !== currentUserId) {
            preSkipped++;
            continue;
        }
        if (options.attachmentsOnly && msg.attachments.length === 0) {
            preSkipped++;
            continue;
        }
        const check = isMessageDeletable(
            msg,
            currentUserId,
            canManageMessagesInChannel(msg.channelId),
            isDmChannel(msg.channelId)
        );
        if (!check.ok) {
            preSkipped++;
            continue;
        }
        eligible.push(msg);
    }

    let progress: JobProgress = {
        kind: "purge",
        phase: "running",
        total: eligible.length,
        processed: 0,
        succeeded: 0,
        skipped: preSkipped,
        failed: 0,
        rateLimitHits: 0,
        waitRemainingMs: 0,
        restRemainingSec: 0,
        startedAt: Date.now(),
        etaMs: estimateDurationMs(eligible.length, "delete", rlConfig),
    };

    const emit = (patch?: Partial<JobProgress>) => {
        if (patch) progress = { ...progress, ...patch };
        callbacks.onProgress(progress);
    };

    emit();
    const limiterHooks = buildLimiterHooks(callbacks, () => progress);
    rateLimiter.resetPacing();

    if (preSkipped > 0) {
        callbacks.onLog(
            makeLog("info", `Skipped ${preSkipped} message(s) before starting (not yours, non-deletable system type, or no attachments).`)
        );
    }

    if (eligible.length === 0) {
        emit({ phase: "completed", etaMs: 0 });
        callbacks.onLog(makeLog("warn", "No eligible messages to delete."));
        return progress;
    }

    callbacks.onLog(
        makeLog(
            "info",
            `${options.dryRun ? "[DRY RUN] Simulating" : "Starting"} purge of ${eligible.length} message(s) at >= ${rlConfig.deleteDelayMs}ms per delete.`
        )
    );

    try {
        for (let i = 0; i < eligible.length; i++) {
            if (callbacks.signal?.aborted) throw new JobAbortedError();

            const msg = eligible[i];
            const previewText = msg.content ? msg.content.slice(0, 48).replace(/\s+/g, " ") : `[${msg.attachments.length} attachment(s)]`;
            emit({
                currentItemLabel: `${msg.channelName ? `#${msg.channelName}` : msg.channelId}: ${previewText}`,
                etaMs: estimateDurationMs(eligible.length - i, "delete", rlConfig),
            });

            if (options.dryRun) {
                await rateLimiter.waitForNextSlot("delete", limiterHooks);
                rateLimiter.markCompleted();
                progress = {
                    ...progress,
                    processed: progress.processed + 1,
                    succeeded: progress.succeeded + 1,
                    etaMs: estimateDurationMs(eligible.length - i - 1, "delete", rlConfig),
                };
                emit();
                callbacks.onLog(makeLog("success", `[DRY RUN] Would delete ${msg.id} (${previewText})`));
                await rateLimiter.maybeRestBreak(progress.succeeded, eligible.length - i - 1, limiterHooks);
                continue;
            }

            try {
                // Optional edit-before-delete overwrite (only on own editable messages)
                if (
                    options.editBeforeDelete
                    && options.editBeforeDeleteText.trim()
                    && isMessageEditable(msg, currentUserId).ok
                    && msg.content !== options.editBeforeDeleteText.trim()
                ) {
                    const overwriteText = options.editBeforeDeleteText.trim().slice(0, 2000);
                    await rateLimiter.executeWithBackoff(
                        "edit",
                        () => RestAPI.patch({
                            url: `/channels/${msg.channelId}/messages/${msg.id}`,
                            body: { content: overwriteText },
                        }),
                        limiterHooks
                    );
                }

                await rateLimiter.executeWithBackoff(
                    "delete",
                    () => RestAPI.del({
                        url: `/channels/${msg.channelId}/messages/${msg.id}`,
                    }),
                    limiterHooks
                );

                progress = {
                    ...progress,
                    processed: progress.processed + 1,
                    succeeded: progress.succeeded + 1,
                    etaMs: estimateDurationMs(eligible.length - i - 1, "delete", rlConfig),
                };
                emit();
                callbacks.onMessageDeleted?.(msg.id);
                callbacks.onLog(makeLog("success", `Deleted ${msg.id} (${previewText})`));

                await rateLimiter.maybeRestBreak(progress.succeeded, eligible.length - i - 1, limiterHooks);
            } catch (err: any) {
                if (err instanceof JobAbortedError || callbacks.signal?.aborted) {
                    throw new JobAbortedError();
                }
                const info = extractDiscordErrorInfo(err);
                // 10008 = Unknown Message (already deleted), 50001/50013 = Missing Access/Perms, 50083 = Thread Archived, 50021 = System message
                if ([10008, 50001, 50013, 50083, 50021].includes(info.code)) {
                    progress = {
                        ...progress,
                        processed: progress.processed + 1,
                        skipped: progress.skipped + 1,
                    };
                    emit();
                    callbacks.onLog(makeLog("warn", `Skipped ${msg.id} (code ${info.code}: ${info.message})`));
                } else {
                    progress = {
                        ...progress,
                        processed: progress.processed + 1,
                        failed: progress.failed + 1,
                    };
                    emit();
                    callbacks.onLog(makeLog("error", `Failed ${msg.id} (${info.status || info.code}): ${info.message}`));
                }
            }
        }

        emit({ phase: "completed", etaMs: 0, currentItemLabel: undefined });
        callbacks.onLog(
            makeLog(
                "success",
                `Purge finished. Deleted: ${progress.succeeded}, Skipped: ${progress.skipped}, Failed: ${progress.failed}, 429s: ${progress.rateLimitHits}.`
            )
        );
        return progress;
    } catch (err: any) {
        if (err instanceof JobAbortedError || callbacks.signal?.aborted) {
            emit({ phase: "cancelled", etaMs: 0 });
            callbacks.onLog(makeLog("warn", `Purge cancelled. Deleted: ${progress.succeeded}/${eligible.length}.`));
            return progress;
        }
        emit({ phase: "error", errorMessage: String(err?.message ?? err) });
        throw err;
    }
}

/**
 * Executes a rate-limited bulk edit job across the user's own editable messages.
 */
export async function runMassEdit(
    messages: ManagedMessage[],
    config: BulkEditConfig,
    rateLimiter: SafeRateLimiter,
    callbacks: JobCallbacks & {
        onMessageEdited?: (messageId: string, nextContent: string) => void;
    }
): Promise<JobProgress> {
    const currentUser = getCurrentUserInfo();
    const currentUserId = currentUser?.id ?? "";
    const rlConfig = rateLimiter.getConfig();

    const queue: Array<{ msg: ManagedMessage; nextContent: string; }> = [];
    let preSkipped = 0;

    for (const msg of messages) {
        if (!isMessageEditable(msg, currentUserId).ok) {
            preSkipped++;
            continue;
        }
        const computed = computeBulkEditContent(msg.content, config);
        if (computed.error || !computed.changed) {
            preSkipped++;
            continue;
        }
        queue.push({ msg, nextContent: computed.nextContent });
    }

    let progress: JobProgress = {
        kind: "bulk_edit",
        phase: "running",
        total: queue.length,
        processed: 0,
        succeeded: 0,
        skipped: preSkipped,
        failed: 0,
        rateLimitHits: 0,
        waitRemainingMs: 0,
        restRemainingSec: 0,
        startedAt: Date.now(),
        etaMs: estimateDurationMs(queue.length, "edit", rlConfig),
    };

    const emit = (patch?: Partial<JobProgress>) => {
        if (patch) progress = { ...progress, ...patch };
        callbacks.onProgress(progress);
    };

    emit();
    const limiterHooks = buildLimiterHooks(callbacks, () => progress);
    rateLimiter.resetPacing();

    if (queue.length === 0) {
        emit({ phase: "completed", etaMs: 0 });
        callbacks.onLog(makeLog("warn", "No editable messages with changes to apply."));
        return progress;
    }

    callbacks.onLog(makeLog("info", `Starting bulk edit of ${queue.length} message(s) at >= ${rlConfig.editDelayMs}ms per edit.`));

    try {
        for (let i = 0; i < queue.length; i++) {
            if (callbacks.signal?.aborted) throw new JobAbortedError();
            const { msg, nextContent } = queue[i];

            emit({
                currentItemLabel: `${msg.channelName ? `#${msg.channelName}` : msg.channelId}: ${msg.id}`,
                etaMs: estimateDurationMs(queue.length - i, "edit", rlConfig),
            });

            try {
                await rateLimiter.executeWithBackoff(
                    "edit",
                    () => RestAPI.patch({
                        url: `/channels/${msg.channelId}/messages/${msg.id}`,
                        body: { content: nextContent },
                    }),
                    limiterHooks
                );

                progress = {
                    ...progress,
                    processed: progress.processed + 1,
                    succeeded: progress.succeeded + 1,
                    etaMs: estimateDurationMs(queue.length - i - 1, "edit", rlConfig),
                };
                emit();
                callbacks.onMessageEdited?.(msg.id, nextContent);
                callbacks.onLog(makeLog("success", `Edited ${msg.id}`));

                await rateLimiter.maybeRestBreak(progress.succeeded, queue.length - i - 1, limiterHooks);
            } catch (err: any) {
                if (err instanceof JobAbortedError || callbacks.signal?.aborted) {
                    throw new JobAbortedError();
                }
                const info = extractDiscordErrorInfo(err);
                if ([10008, 50001, 50013, 50083].includes(info.code)) {
                    progress = { ...progress, processed: progress.processed + 1, skipped: progress.skipped + 1 };
                    emit();
                    callbacks.onLog(makeLog("warn", `Skipped ${msg.id} (code ${info.code}: ${info.message})`));
                } else {
                    progress = { ...progress, processed: progress.processed + 1, failed: progress.failed + 1 };
                    emit();
                    callbacks.onLog(makeLog("error", `Failed ${msg.id} (${info.status || info.code}): ${info.message}`));
                }
            }
        }

        emit({ phase: "completed", etaMs: 0, currentItemLabel: undefined });
        callbacks.onLog(makeLog("success", `Bulk edit finished. Edited: ${progress.succeeded}, Skipped: ${progress.skipped}, Failed: ${progress.failed}.`));
        return progress;
    } catch (err: any) {
        if (err instanceof JobAbortedError || callbacks.signal?.aborted) {
            emit({ phase: "cancelled", etaMs: 0 });
            callbacks.onLog(makeLog("warn", `Bulk edit cancelled. Edited: ${progress.succeeded}/${queue.length}.`));
            return progress;
        }
        emit({ phase: "error", errorMessage: String(err?.message ?? err) });
        throw err;
    }
}

export interface BatchDmExportResult {
    messages: ManagedMessage[];
    channelSummaries: ZipChannelSummary[];
    cancelled: boolean;
}

export interface DmDiscoveryResult {
    channels: ChannelChoice[];
    addedCount: number;
    cancelled: boolean;
    stoppedReason?: string;
}

function collectClosedDmCandidates(knownChannels: ChannelChoice[], currentUserId?: string): {
    readStateChannelIds: string[];
    knownUserIds: string[];
} {
    const knownChannelIds = new Set(knownChannels.map(c => c.id));
    const knownRecipientIds = new Set(knownChannels.map(c => c.recipientId).filter((id): id is string => Boolean(id)));

    const readStateSet = new Set<string>();
    const maybeAddReadStateId = (rawId: string, guildId?: string | null) => {
        const id = String(rawId ?? "");
        if (!isValidSnowflake(id) || guildId || knownChannelIds.has(id)) return;
        const cached = ChannelStore?.getChannel?.(id);
        if (cached?.guild_id) return;
        readStateSet.add(id);
    };

    try {
        for (const rs of ReadStateStore?.getAllReadStates?.(true) ?? []) {
            if (rs?.channelId) {
                maybeAddReadStateId(rs.channelId, rs._guildId);
            }
        }
        const byChan = ReadStateStore?.getReadStatesByChannel?.() ?? {};
        for (const [id, st] of Object.entries(byChan)) {
            maybeAddReadStateId(id, (st as any)?._guildId);
        }
    } catch {
        // Ignore read state store read errors
    }

    const userSet = new Set<string>();
    const maybeAddUserId = (rawId: unknown) => {
        const id = String(rawId ?? "");
        if (!isValidSnowflake(id) || id === currentUserId || knownRecipientIds.has(id)) return;
        if (ChannelStore?.getDMFromUserId?.(id)) return;
        userSet.add(id);
    };

    try {
        for (const uid of RelationshipStore?.getFriendIDs?.() ?? []) maybeAddUserId(uid);
        for (const uid of RelationshipStore?.getBlockedIDs?.() ?? []) maybeAddUserId(uid);
        for (const uid of RelationshipStore?.getIgnoredIDs?.() ?? []) maybeAddUserId(uid);
        for (const uid of RelationshipStore?.getMutableRelationships?.()?.keys?.() ?? []) maybeAddUserId(uid);
        for (const aff of UserAffinitiesStore?.getUserAffinities?.() ?? []) {
            if (aff?.otherUserId) maybeAddUserId(aff.otherUserId);
        }
    } catch {
        // Ignore relationship/affinity store errors
    }

    return {
        readStateChannelIds: Array.from(readStateSet).slice(0, 250),
        knownUserIds: Array.from(userSet),
    };
}

/**
 * Safely discovers closed & historical DMs beyond Discord's ~100 open-DM cap
 * using read-only ReadStateStore / Affinity lookups and cross-DM timeline search.
 */
export async function discoverClosedDmChannels(
    existingChannels: ChannelChoice[],
    options: { depth: DmDiscoveryDepth; },
    rateLimiter: SafeRateLimiter,
    callbacks: JobCallbacks & {
        onChannelsDiscovered?: (channels: ChannelChoice[]) => void;
    }
): Promise<DmDiscoveryResult> {
    const currentUser = getCurrentUserInfo();
    const currentUserId = currentUser?.id;
    const limits = getDepthLimits(options.depth);

    let knownChannels = [...existingChannels];
    const knownRecipientIds = new Set(
        knownChannels.map(c => c.recipientId).filter((id): id is string => Boolean(id))
    );
    const initialCount = knownChannels.length;

    let progress: JobProgress = {
        kind: "discover_dms",
        phase: "running",
        total: 0,
        processed: 0,
        succeeded: knownChannels.length,
        skipped: 0,
        failed: 0,
        rateLimitHits: 0,
        waitRemainingMs: 0,
        restRemainingSec: 0,
        startedAt: Date.now(),
        etaMs: 0,
    };

    const emitProgress = (patch?: Partial<JobProgress>) => {
        if (patch) progress = { ...progress, ...patch };
        callbacks.onProgress(progress);
    };

    const emitDiscovered = (incoming: ChannelChoice[]) => {
        if (incoming.length === 0) return;
        const res = mergeChannelChoices(knownChannels, incoming);
        if (res.addedCount > 0 || res.updatedCount > 0) {
            knownChannels = res.merged;
            for (const ch of incoming) {
                if (ch.recipientId) knownRecipientIds.add(ch.recipientId);
            }
            callbacks.onChannelsDiscovered?.(incoming);
            emitProgress({ succeeded: knownChannels.length });
        }
    };

    const limiterHooks = buildLimiterHooks(callbacks, () => progress);
    rateLimiter.resetPacing();
    let stepsDone = 0;
    let stoppedReason: string | undefined;

    try {
        // 1. Refresh currently open / cached channels
        emitProgress({ currentItemLabel: "Checking open DMs and local cache..." });
        const refreshed = await fetchAllPrivateChannels();
        emitDiscovered(refreshed);

        const candidates = collectClosedDmCandidates(knownChannels, currentUserId);

        // Fetch v2 affinities once as backup in case UserAffinitiesStore wasn't populated
        try {
            const affRes = await rateLimiter.executeWithBackoff(
                "search",
                () => RestAPI.get({ url: "/users/@me/affinities/v2/users" }),
                limiterHooks
            );
            const extraAffs: any[] = Array.isArray(affRes?.body?.user_affinities) ? affRes.body.user_affinities : [];
            const seenUsers = new Set(candidates.knownUserIds);
            for (const row of extraAffs) {
                const uid = String(row?.other_user_id ?? row?.user_id ?? "");
                if (
                    isValidSnowflake(uid)
                    && uid !== currentUserId
                    && !knownRecipientIds.has(uid)
                    && !seenUsers.has(uid)
                    && !ChannelStore?.getDMFromUserId?.(uid)
                ) {
                    seenUsers.add(uid);
                    candidates.knownUserIds.push(uid);
                }
            }
        } catch (err: any) {
            if (err instanceof JobAbortedError || callbacks.signal?.aborted) throw new JobAbortedError();
            if (isCaptchaOrAuthBlockError(err)) {
                stoppedReason = "Stopped early: Discord requested verification.";
                callbacks.onLog(makeLog("error", stoppedReason));
                emitProgress({ phase: "completed", currentItemLabel: stoppedReason });
                return {
                    channels: knownChannels,
                    addedCount: knownChannels.length - initialCount,
                    cancelled: false,
                    stoppedReason,
                };
            }
        }

        const phaseATotal = candidates.readStateChannelIds.length + candidates.knownUserIds.length;
        const knownIdsSet = new Set(knownChannels.map(c => c.id));
        const readScheduler = new ConcurrentReadScheduler(rateLimiter, {
            concurrency: 5,
            globalGapMs: 75,
            bucketGapMs: 30,
        });
        let authBlocked = false;

        emitProgress({
            total: phaseATotal + 32,
            currentItemLabel: `Phase A: Checking ${candidates.readStateChannelIds.length} read-state IDs & ${candidates.knownUserIds.length} friends/affinities`,
        });

        // 2. Phase A1: Concurrent read-only check of ReadStateStore non-guild channel IDs
        if (candidates.readStateChannelIds.length > 0) {
            callbacks.onLog(
                makeLog("info", `Phase A1: Checking ${candidates.readStateChannelIds.length} non-guild read-state channel ID(s) in parallel...`)
            );
        }
        await runWithConcurrency(candidates.readStateChannelIds, 5, callbacks.signal, async chId => {
            if (authBlocked) return;
            stepsDone++;
            if (knownIdsSet.has(chId)) return;

            emitProgress({
                processed: stepsDone,
                currentItemLabel: `Phase A1 (Read-states): ${knownChannels.length} DMs found`,
            });

            try {
                const res = await readScheduler.execute(
                    `ch_meta:${chId}`,
                    () => RestAPI.get({ url: `/channels/${chId}` }),
                    limiterHooks
                );
                const raw = res?.body;
                if (raw?.id && !raw.guild_id && (raw.type === 1 || raw.type === 3)) {
                    const formatted = formatRawDmChannelName(raw, currentUserId);
                    emitDiscovered([{
                        id: String(raw.id),
                        name: formatted.name,
                        isDm: true,
                        isGroupDm: formatted.isGroupDm,
                        isThread: false,
                        recipientId: formatted.recipientId,
                        discoverySource: "read_state",
                    }]);
                    knownIdsSet.add(String(raw.id));
                } else {
                    progress = { ...progress, skipped: progress.skipped + 1 };
                }
            } catch (err: any) {
                if (err instanceof JobAbortedError || callbacks.signal?.aborted) throw new JobAbortedError();
                if (isCaptchaOrAuthBlockError(err)) {
                    authBlocked = true;
                    stoppedReason = "Stopped early: Discord requested verification.";
                    callbacks.onLog(makeLog("error", stoppedReason));
                    return;
                }
                progress = { ...progress, skipped: progress.skipped + 1 };
            }
        });

        if (authBlocked && stoppedReason) {
            emitProgress({ phase: "completed", currentItemLabel: stoppedReason });
            return {
                channels: knownChannels,
                addedCount: knownChannels.length - initialCount,
                cancelled: false,
                stoppedReason,
            };
        }

        // 3. Phase A2: Concurrent read-only lookup of existing DMs for known friends/blocked/ignored/affinity users
        const remainingUsers = candidates.knownUserIds.filter(uid => !knownRecipientIds.has(uid));
        if (remainingUsers.length > 0) {
            callbacks.onLog(
                makeLog("info", `Phase A2: Checking ${remainingUsers.length} friends, blocked & affinity users in parallel...`)
            );
        }
        let phaseA2Abort = false;
        let phaseA2Success = 0;
        let phaseA2Route404Count = 0;

        await runWithConcurrency(remainingUsers, 5, callbacks.signal, async uid => {
            if (authBlocked || phaseA2Abort) return;
            stepsDone++;
            if (knownRecipientIds.has(uid)) return;

            emitProgress({
                processed: stepsDone,
                currentItemLabel: `Phase A2 (Friends & affinities): ${knownChannels.length} DMs found`,
            });

            try {
                const res = await readScheduler.execute(
                    `dm_lookup:${uid}`,
                    () => RestAPI.get({ url: `/users/@me/dms/${uid}` }),
                    limiterHooks
                );
                const raw = res?.body;
                if (raw?.id && (raw.type === 1 || raw.type === 3)) {
                    phaseA2Success++;
                    phaseA2Route404Count = 0;
                    const formatted = formatRawDmChannelName(raw, currentUserId);
                    emitDiscovered([{
                        id: String(raw.id),
                        name: formatted.name,
                        isDm: true,
                        isGroupDm: formatted.isGroupDm,
                        isThread: false,
                        recipientId: formatted.recipientId || uid,
                        discoverySource: "affinity",
                    }]);
                } else {
                    knownRecipientIds.add(uid);
                    progress = { ...progress, skipped: progress.skipped + 1 };
                }
            } catch (err: any) {
                if (err instanceof JobAbortedError || callbacks.signal?.aborted) throw new JobAbortedError();
                if (isCaptchaOrAuthBlockError(err)) {
                    authBlocked = true;
                    stoppedReason = "Stopped early: Discord requested verification.";
                    callbacks.onLog(makeLog("error", stoppedReason));
                    return;
                }
                const info = extractDiscordErrorInfo(err);
                if (info.status === 405) {
                    if (!phaseA2Abort) {
                        phaseA2Abort = true;
                        callbacks.onLog(
                            makeLog("info", "Phase A2 skipped: GET /users/@me/dms returned 405; moving to global DM timeline search.")
                        );
                    }
                    return;
                }
                if (info.status === 404 && info.code === 0 && phaseA2Success === 0) {
                    phaseA2Route404Count++;
                    if (phaseA2Route404Count >= 5 && !phaseA2Abort) {
                        phaseA2Abort = true;
                        callbacks.onLog(
                            makeLog("info", "Phase A2 skipped: DM lookup route returned 404; moving straight to global DM timeline search.")
                        );
                    }
                    return;
                }
                progress = { ...progress, skipped: progress.skipped + 1 };
            }
        });

        if (authBlocked && stoppedReason) {
            emitProgress({ phase: "completed", currentItemLabel: stoppedReason });
            return {
                channels: knownChannels,
                addedCount: knownChannels.length - initialCount,
                cancelled: false,
                stoppedReason,
            };
        }

        // 4. Phase B: Cross-DM Timeline Search (POST /users/@me/messages/search/tabs)
        let accountCreatedMs = Date.UTC(2015, 4, 13);
        if (currentUserId && isValidSnowflake(currentUserId)) {
            try {
                accountCreatedMs = snowflakeToTimestamp(currentUserId);
            } catch {
                // Keep Discord epoch fallback
            }
        }
        const nowMs = Date.now();

        callbacks.onLog(
            makeLog("info", `Phase B (${limits.label}): Probing cross-DM timeline search across your account history...`)
        );

        let activeStrategy: SearchTabProbeStrategy | null = null;
        let phaseBRequests = 0;

        const probeStrategies: SearchTabProbeStrategy[] = ["unfiltered", "self_author", "keyword_fallback"];
        for (const strategy of probeStrategies) {
            if (callbacks.signal?.aborted) throw new JobAbortedError();
            if (strategy === "self_author" && !currentUserId) continue;

            const probeBody = buildSearchTabsRequestBody(
                [{ startMs: accountCreatedMs, endMs: nowMs, depth: 0 }],
                strategy,
                currentUserId
            );

            try {
                const res = await rateLimiter.executeWithBackoff(
                    "search",
                    () => RestAPI.post({ url: "/users/@me/messages/search/tabs", body: probeBody }),
                    limiterHooks
                );
                phaseBRequests++;
                stepsDone++;

                const tabs = res?.body?.tabs ?? {};
                for (const tabData of Object.values(tabs)) {
                    const ext = extractChannelsFromSearchTabResult(tabData, currentUserId);
                    emitDiscovered(ext.channels);
                }
                activeStrategy = strategy;
                callbacks.onLog(makeLog("success", `Cross-DM search ready (strategy: ${strategy}).`));
                break;
            } catch (err: any) {
                if (err instanceof JobAbortedError || callbacks.signal?.aborted) throw new JobAbortedError();
                if (isCaptchaOrAuthBlockError(err)) {
                    stoppedReason = "Stopped early: Discord requested verification.";
                    callbacks.onLog(makeLog("error", stoppedReason));
                    break;
                }
                const info = extractDiscordErrorInfo(err);
                if (info.status === 400) {
                    callbacks.onLog(
                        makeLog("info", `Search strategy "${strategy}" returned 400 (${info.message}); trying next fallback...`)
                    );
                    continue;
                }
                stoppedReason = `Cross-DM search endpoint unavailable (${info.status || info.code}: ${info.message}). Preserving ${knownChannels.length} discovered DMs — use Discord Data Package import to load all historical IDs.`;
                callbacks.onLog(makeLog("warn", stoppedReason));
                break;
            }
        }

        if (activeStrategy && !stoppedReason) {
            const sweepQueue = buildInitialTimelineWindows(accountCreatedMs, nowMs);
            const subdivisionQueue: TimeWindow[] = [];

            while ((sweepQueue.length > 0 || subdivisionQueue.length > 0) && phaseBRequests < limits.maxRequests) {
                if (callbacks.signal?.aborted) throw new JobAbortedError();

                const batch: TimeWindow[] = [];
                while (batch.length < SEARCH_TAB_NAMES.length && sweepQueue.length > 0) {
                    const w = sweepQueue.shift();
                    if (w) batch.push(w);
                }
                if (batch.length < SEARCH_TAB_NAMES.length && subdivisionQueue.length > 0) {
                    subdivisionQueue.sort((a, b) => (b.endMs - b.startMs) - (a.endMs - a.startMs));
                    while (batch.length < SEARCH_TAB_NAMES.length && subdivisionQueue.length > 0) {
                        const w = subdivisionQueue.shift();
                        if (w) batch.push(w);
                    }
                }

                if (batch.length === 0) break;

                const remainingWindows = sweepQueue.length + subdivisionQueue.length;
                const estRemainingRequests = Math.ceil(remainingWindows / SEARCH_TAB_NAMES.length);
                emitProgress({
                    processed: stepsDone,
                    total: Math.min(phaseATotal + limits.maxRequests, stepsDone + estRemainingRequests + 1),
                    succeeded: knownChannels.length,
                    currentItemLabel: `Phase B (${limits.label}): ${knownChannels.length} DMs found • ${remainingWindows} window(s) left`,
                });

                const reqBody = buildSearchTabsRequestBody(batch, activeStrategy, currentUserId);
                try {
                    const res = await rateLimiter.executeWithBackoff(
                        "search",
                        () => RestAPI.post({ url: "/users/@me/messages/search/tabs", body: reqBody }),
                        limiterHooks
                    );
                    phaseBRequests++;
                    stepsDone++;

                    const tabsObj = res?.body?.tabs ?? {};
                    for (let i = 0; i < batch.length; i++) {
                        const tabName = SEARCH_TAB_NAMES[i];
                        const tabData = tabsObj[tabName];
                        if (!tabData) continue;

                        const ext = extractChannelsFromSearchTabResult(tabData, currentUserId);
                        emitDiscovered(ext.channels);

                        if (ext.totalResults > ext.messageCount && ext.messageCount > 0) {
                            const children = splitUncoveredWindow(batch[i], ext.oldestMessageMs, limits.minWindowMs);
                            if (children.length > 0) {
                                subdivisionQueue.push(...children);
                            }
                        }
                    }
                } catch (err: any) {
                    if (err instanceof JobAbortedError || callbacks.signal?.aborted) throw new JobAbortedError();
                    if (isCaptchaOrAuthBlockError(err)) {
                        stoppedReason = "Stopped early: Discord requested CAPTCHA or verification. All discovered DMs were kept.";
                        callbacks.onLog(makeLog("error", stoppedReason));
                        break;
                    }
                    phaseBRequests++;
                    stepsDone++;
                    progress = { ...progress, failed: progress.failed + 1 };
                    const info = extractDiscordErrorInfo(err);
                    callbacks.onLog(makeLog("warn", `Timeline batch skipped (${info.status || info.code}): ${info.message}`));
                }
            }

            if ((sweepQueue.length > 0 || subdivisionQueue.length > 0) && !stoppedReason) {
                callbacks.onLog(
                    makeLog(
                        "info",
                        `Reached ${limits.label} budget (${phaseBRequests} requests). Use Deep or Exhaustive scan to inspect remaining dense periods.`
                    )
                );
            }
        }

        const addedCount = knownChannels.length - initialCount;
        emitProgress({
            phase: "completed",
            processed: stepsDone,
            total: stepsDone,
            succeeded: knownChannels.length,
            currentItemLabel: stoppedReason,
        });
        callbacks.onLog(
            makeLog("success", `Closed-DM scan finished. Total: ${knownChannels.length} DMs (+${addedCount} newly discovered).`)
        );

        return {
            channels: knownChannels,
            addedCount,
            cancelled: false,
            stoppedReason,
        };
    } catch (err: any) {
        if (err instanceof JobAbortedError || callbacks.signal?.aborted) {
            const addedCount = knownChannels.length - initialCount;
            emitProgress({ phase: "cancelled", currentItemLabel: undefined });
            callbacks.onLog(
                makeLog("warn", `Closed-DM scan stopped. Kept ${knownChannels.length} DMs (+${addedCount} new).`)
            );
            return {
                channels: knownChannels,
                addedCount,
                cancelled: true,
            };
        }
        const info = extractDiscordErrorInfo(err);
        emitProgress({ phase: "error", errorMessage: info.message });
        throw err;
    }
}

const MAX_MANUAL_DM_POSTS = 8;

/**
 * Resolves user-supplied DM Channel IDs or User IDs using read-only lookups first,
 * falling back to at most 8 rate-limited POST /users/@me/channels calls for explicit User IDs.
 */
export async function resolveManualDmIds(
    rawIds: string[],
    rateLimiter: SafeRateLimiter
): Promise<{
    resolved: ChannelChoice[];
    failedIds: string[];
    abortedReason?: string;
}> {
    const currentUserId = getCurrentUserInfo()?.id;
    const resolved: ChannelChoice[] = [];
    const failedIds: string[] = [];
    const unresolvedForPost: string[] = [];
    const readScheduler = new ConcurrentReadScheduler(rateLimiter, {
        concurrency: 4,
        globalGapMs: 75,
        bucketGapMs: 30,
    });
    let abortedReason: string | undefined;
    let authBlocked = false;

    const validIds: string[] = [];
    for (const id of rawIds) {
        if (!isValidSnowflake(id)) {
            failedIds.push(id);
            continue;
        }

        // 1. Local cache hit as channel ID or user ID
        const cachedCh = ChannelStore?.getChannel?.(id);
        if (cachedCh && !cachedCh.guild_id && (cachedCh.isDM?.() || cachedCh.isGroupDM?.() || cachedCh.type === 1 || cachedCh.type === 3)) {
            resolved.push({
                id: cachedCh.id,
                name: getChannelDisplayName(cachedCh),
                isDm: true,
                isGroupDm: Boolean(cachedCh.isGroupDM?.() || cachedCh.type === 3),
                isThread: false,
                recipientId: cachedCh.getRecipientId?.() || undefined,
                discoverySource: "manual",
            });
            continue;
        }

        const cachedUserDmId = ChannelStore?.getDMFromUserId?.(id);
        if (cachedUserDmId) {
            const dmCh = ChannelStore?.getChannel?.(cachedUserDmId);
            resolved.push({
                id: cachedUserDmId,
                name: dmCh ? getChannelDisplayName(dmCh) : `DM (${cachedUserDmId})`,
                isDm: true,
                isGroupDm: false,
                isThread: false,
                recipientId: id,
                discoverySource: "manual",
            });
            continue;
        }

        validIds.push(id);
    }

    // 2 & 3. Concurrent read-only GET /channels/{id} and GET /users/@me/dms/{id}
    await runWithConcurrency(validIds, 4, undefined, async id => {
        if (authBlocked) return;

        let handled = false;
        try {
            const chRes = await readScheduler.execute(
                `manual_ch:${id}`,
                () => RestAPI.get({ url: `/channels/${id}` })
            );
            const raw = chRes?.body;
            if (raw?.id && !raw.guild_id && (raw.type === 1 || raw.type === 3)) {
                const formatted = formatRawDmChannelName(raw, currentUserId);
                resolved.push({
                    id: String(raw.id),
                    name: formatted.name,
                    isDm: true,
                    isGroupDm: formatted.isGroupDm,
                    isThread: false,
                    recipientId: formatted.recipientId,
                    discoverySource: "manual",
                });
                handled = true;
            }
        } catch (err: any) {
            if (isCaptchaOrAuthBlockError(err)) {
                authBlocked = true;
                abortedReason = "Stopped early: Discord requested verification.";
                return;
            }
        }
        if (handled) return;

        try {
            const dmRes = await readScheduler.execute(
                `manual_dm:${id}`,
                () => RestAPI.get({ url: `/users/@me/dms/${id}` })
            );
            const raw = dmRes?.body;
            if (raw?.id && (raw.type === 1 || raw.type === 3)) {
                const formatted = formatRawDmChannelName(raw, currentUserId);
                resolved.push({
                    id: String(raw.id),
                    name: formatted.name,
                    isDm: true,
                    isGroupDm: formatted.isGroupDm,
                    isThread: false,
                    recipientId: formatted.recipientId || id,
                    discoverySource: "manual",
                });
                handled = true;
            }
        } catch (err: any) {
            if (isCaptchaOrAuthBlockError(err)) {
                authBlocked = true;
                abortedReason = "Stopped early: Discord requested verification.";
                return;
            }
        }
        if (!handled) {
            unresolvedForPost.push(id);
        }
    });

    // 4. Rate-limited POST fallback only for explicit manual User IDs (strict cap <= 8)
    let postFallbackCount = 0;
    for (const id of unresolvedForPost) {
        if (authBlocked) {
            failedIds.push(id);
            continue;
        }
        if (id === currentUserId || postFallbackCount >= MAX_MANUAL_DM_POSTS) {
            failedIds.push(id);
            if (postFallbackCount >= MAX_MANUAL_DM_POSTS) {
                abortedReason = `Reached safe limit of ${MAX_MANUAL_DM_POSTS} DM-open fallback requests per batch; import Data Package for bulk resolution.`;
            }
            continue;
        }

        postFallbackCount++;
        try {
            const openRes = await rateLimiter.executeWithBackoff(
                "delete",
                () => RestAPI.post({
                    url: "/users/@me/channels",
                    body: { recipients: [id] },
                })
            );
            const raw = openRes?.body;
            if (raw?.id && (raw.type === 1 || raw.type === 3)) {
                const formatted = formatRawDmChannelName(raw, currentUserId);
                resolved.push({
                    id: String(raw.id),
                    name: formatted.name,
                    isDm: true,
                    isGroupDm: formatted.isGroupDm,
                    isThread: false,
                    recipientId: formatted.recipientId || id,
                    discoverySource: "manual",
                });
            } else {
                failedIds.push(id);
            }
        } catch (err: any) {
            if (isCaptchaOrAuthBlockError(err)) {
                abortedReason = "Stopped early: Discord requested CAPTCHA or verification.";
                failedIds.push(id);
                break;
            }
            failedIds.push(id);
        }
    }

    return { resolved, failedIds, abortedReason };
}

/**
 * Scans all selected DM / Group DM chats in parallel (bounded concurrency across independent
 * per-channel buckets) with header-aware rate pacing, 429 backoff, pause/resume, and cancellation.
 */
export async function exportAllDirectMessageChats(
    channels: ChannelChoice[],
    rateLimiter: SafeRateLimiter,
    callbacks: JobCallbacks
): Promise<BatchDmExportResult> {
    const currentUserId = getCurrentUserInfo()?.id;
    const collected: ManagedMessage[] = [];
    const seenIds = new Set<string>();
    const channelSummaries: ZipChannelSummary[] = [];

    const channelNames: Record<string, string> = {};
    for (const ch of channels) {
        channelNames[ch.id] = ch.name;
    }

    let progress: JobProgress = {
        kind: "export",
        phase: "running",
        total: channels.length,
        processed: 0,
        succeeded: 0,
        skipped: 0,
        failed: 0,
        rateLimitHits: 0,
        waitRemainingMs: 0,
        restRemainingSec: 0,
        startedAt: Date.now(),
        etaMs: 0,
    };

    const emitProgress = (patch: Partial<JobProgress>) => {
        progress = { ...progress, ...patch };
        callbacks.onProgress(progress);
    };

    const limiterHooks = buildLimiterHooks(callbacks, () => progress);
    rateLimiter.resetPacing();
    const concurrency = Math.min(5, Math.max(1, channels.length));
    const readScheduler = new ConcurrentReadScheduler(rateLimiter, {
        concurrency,
        globalGapMs: 70,
        bucketGapMs: 80,
    });
    emitProgress({ currentItemLabel: channels[0]?.name });

    const emptyFilters: SearchFilters = {
        query: "",
        authorId: "",
        afterDate: "",
        beforeDate: "",
        hasTypes: [],
        pinnedOnly: null,
        sortOrder: "desc",
        includeNsfw: true,
        onlyMine: false,
        maxMessages: 0,
        searchMode: "channel_scan",
    };

    const channelMessagesList: ManagedMessage[][] = channels.map(() => []);
    const channelSummariesArr: Array<ZipChannelSummary | undefined> = new Array(channels.length);
    let completedChannels = 0;
    let totalLoadedMsgs = 0;
    let activeWorkers = 0;

    const assembleOrderedResults = () => {
        collected.length = 0;
        channelSummaries.length = 0;
        for (let i = 0; i < channels.length; i++) {
            const chMsgs = channelMessagesList[i];
            if (chMsgs.length > 0) {
                collected.push(...chMsgs);
            }
            const summary = channelSummariesArr[i];
            if (summary) {
                channelSummaries.push(summary);
            } else if (chMsgs.length > 0) {
                channelSummaries.push({
                    channelId: channels[i].id,
                    channelName: channels[i].name,
                    messageCount: chMsgs.length,
                    skippedReason: "Partial (cancelled)",
                });
            }
        }
    };

    try {
        callbacks.onLog(
            makeLog("info", `Scanning ${channels.length} DM chat(s) in parallel (${concurrency} concurrent workers)...`)
        );

        await runWithConcurrency(channels, concurrency, callbacks.signal, async (ch, idx) => {
            if (callbacks.signal?.aborted) throw new JobAbortedError();
            activeWorkers++;
            const localMessages = channelMessagesList[idx];

            try {
                await fetchViaDirectChannelScan({
                    channelId: ch.id,
                    channelNames,
                    effectiveAuthorId: "",
                    filters: emptyFilters,
                    maxCap: Infinity,
                    rateLimiter,
                    readScheduler,
                    limiterHooks,
                    seenIds,
                    collected: localMessages,
                    callbacks: {
                        signal: callbacks.signal,
                        onProgress: callbacks.onProgress,
                        onLog: callbacks.onLog,
                        onMessagesBatch: batch => {
                            totalLoadedMsgs += batch.length;
                        },
                    },
                    emitProgress: () => {
                        emitProgress({
                            processed: completedChannels,
                            succeeded: totalLoadedMsgs,
                            currentItemLabel: `Scanning ${activeWorkers} active (${completedChannels}/${channels.length}) • ${totalLoadedMsgs.toLocaleString()} msgs`,
                        });
                    },
                });

                activeWorkers = Math.max(0, activeWorkers - 1);
                completedChannels++;

                const countForChannel = localMessages.length;
                let summaryName = ch.name;
                if (!ch.isGroupDm && isPlaceholderChannelName(summaryName, ch.id) && countForChannel > 0) {
                    const peerMsg = localMessages.find(
                        m => m.authorId && m.authorId !== currentUserId && m.authorUsername && m.authorUsername !== "unknown"
                    );
                    if (peerMsg) {
                        summaryName = `DM: ${peerMsg.authorDisplayName || peerMsg.authorUsername}`;
                        for (let k = 0; k < localMessages.length; k++) {
                            localMessages[k].channelName = summaryName;
                        }
                    }
                }
                channelSummariesArr[idx] = {
                    channelId: ch.id,
                    channelName: summaryName,
                    messageCount: countForChannel,
                };
                if (countForChannel > 0 || channels.length <= 40) {
                    callbacks.onLog(makeLog("success", `Loaded ${countForChannel} message(s) from ${summaryName}.`));
                }
                emitProgress({
                    processed: completedChannels,
                    succeeded: totalLoadedMsgs,
                    currentItemLabel: `Scanning ${activeWorkers} active (${completedChannels}/${channels.length}) • ${totalLoadedMsgs.toLocaleString()} msgs`,
                });
            } catch (err: any) {
                activeWorkers = Math.max(0, activeWorkers - 1);
                if (err instanceof JobAbortedError || callbacks.signal?.aborted) {
                    throw new JobAbortedError();
                }

                completedChannels++;
                const info = extractDiscordErrorInfo(err);
                const reason = `Skipped (${info.status || info.code}: ${info.message})`;
                channelSummariesArr[idx] = {
                    channelId: ch.id,
                    channelName: ch.name,
                    messageCount: localMessages.length,
                    skippedReason: reason,
                };
                progress = { ...progress, skipped: progress.skipped + 1 };
                callbacks.onLog(makeLog("warn", `${ch.name}: ${reason}`));
                emitProgress({
                    processed: completedChannels,
                    succeeded: totalLoadedMsgs,
                });
            }
        });

        assembleOrderedResults();
        emitProgress({
            phase: "completed",
            processed: channels.length,
            succeeded: collected.length,
            currentItemLabel: undefined,
        });
        callbacks.onLog(makeLog("success", `Finished loading ${collected.length} message(s) across ${channels.length} chat(s).`));
        return { messages: collected, channelSummaries, cancelled: false };
    } catch (err: any) {
        if (err instanceof JobAbortedError || callbacks.signal?.aborted) {
            assembleOrderedResults();
            emitProgress({ phase: "cancelled", currentItemLabel: undefined });
            callbacks.onLog(makeLog("warn", `Stopped after loading ${collected.length} message(s).`));
            return { messages: collected, channelSummaries, cancelled: true };
        }
        const info = extractDiscordErrorInfo(err);
        emitProgress({ phase: "error", errorMessage: info.message });
        throw err;
    }
}
