/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

export interface ManagedAttachment {
    id: string;
    filename: string;
    url: string;
    proxyUrl?: string;
    size: number;
    contentType?: string;
    width?: number;
    height?: number;
    durationSecs?: number;
    waveform?: string;
}

export interface ManagedEmbed {
    title?: string;
    description?: string;
    url?: string;
    color?: number;
    authorName?: string;
    footerText?: string;
    thumbnailUrl?: string;
    imageUrl?: string;
    fields?: Array<{ name: string; value: string; inline?: boolean; }>;
}

export interface ManagedReaction {
    emojiName: string;
    emojiId?: string | null;
    animated?: boolean;
    count: number;
    me?: boolean;
}

export interface ManagedMessageReference {
    messageId?: string;
    channelId?: string;
    guildId?: string;
}

export interface ManagedMessage {
    id: string;
    channelId: string;
    channelName?: string;
    guildId?: string;
    guildName?: string;
    authorId: string;
    authorUsername: string;
    authorDisplayName?: string;
    authorAvatar?: string | null;
    authorBot?: boolean;
    content: string;
    timestamp: string;
    editedTimestamp?: string | null;
    type: number;
    flags?: number;
    pinned: boolean;
    attachments: ManagedAttachment[];
    embeds: ManagedEmbed[];
    reactions: ManagedReaction[];
    mentionIds: string[];
    mentionRoles: string[];
    mentionEveryone: boolean;
    stickerCount: number;
    referencedMessage?: ManagedMessageReference | null;
    callEndedTimestamp?: string | null;
    source: "api" | "data_package";
}

export type TargetScopeMode = "current_channel" | "guild" | "dm" | "multi_channel";

export interface TargetScope {
    mode: TargetScopeMode;
    guildId?: string;
    guildName?: string;
    channelIds: string[];
    channelNames: Record<string, string>;
}

export type SearchHasFilter = "link" | "embed" | "file" | "video" | "image" | "sound" | "sticker";

export type SearchMode = "search_api" | "channel_scan";

export interface SearchFilters {
    query: string;
    authorId: string;
    afterDate: string;
    beforeDate: string;
    hasTypes: SearchHasFilter[];
    pinnedOnly: boolean | null;
    sortOrder: "desc" | "asc";
    includeNsfw: boolean;
    onlyMine: boolean;
    maxMessages: number;
    searchMode: SearchMode;
}

export interface ClientFilters {
    text: string;
    isRegex: boolean;
    caseSensitive: boolean;
    normalizeUnicode: boolean;
    authorId: string;
    channelId: string;
    hasAttachments: boolean;
    hasLinks: boolean;
    hasEmbeds: boolean;
    pinnedOnly: boolean;
    includeSystemMessages: boolean;
    onlyMine: boolean;
    onlyDeletable: boolean;
    afterDate: string;
    beforeDate: string;
}

export type RateLimitPreset = "fast" | "standard" | "conservative" | "ultraSafe" | "custom";

export interface RateLimitConfig {
    deleteDelayMs: number;
    editDelayMs: number;
    searchDelayMs: number;
    enableJitter: boolean;
    jitterMaxMs: number;
    restBreakEnabled: boolean;
    restBreakEveryCount: number;
    restBreakDurationSec: number;
    maxRetries: number;
}

export type DmDiscoverySource =
    | "open"
    | "store"
    | "read_state"
    | "affinity"
    | "search"
    | "data_package"
    | "manual";

export type DmDiscoveryDepth = "fast" | "deep" | "exhaustive";

export interface ChannelChoice {
    id: string;
    name: string;
    guildId?: string;
    isDm: boolean;
    isGroupDm: boolean;
    isThread: boolean;
    recipientId?: string;
    discoverySource?: DmDiscoverySource;
}

export type JobPhase =
    | "idle"
    | "running"
    | "paused"
    | "rate_limited"
    | "resting"
    | "completed"
    | "cancelled"
    | "error";

export type JobActionKind = "fetch" | "purge" | "bulk_edit" | "export" | "discover_dms";

export interface JobProgress {
    kind: JobActionKind;
    phase: JobPhase;
    total: number;
    processed: number;
    succeeded: number;
    skipped: number;
    failed: number;
    rateLimitHits: number;
    waitRemainingMs: number;
    restRemainingSec: number;
    currentItemLabel?: string;
    startedAt: number;
    etaMs: number;
    errorMessage?: string;
}

export interface JobLogEntry {
    id: string;
    timestamp: number;
    level: "info" | "success" | "warn" | "error";
    message: string;
}

export type BulkEditMode = "replace_all" | "find_replace" | "prefix_suffix" | "redact";

export interface BulkEditConfig {
    mode: BulkEditMode;
    newContent: string;
    findText: string;
    replaceText: string;
    useRegex: boolean;
    caseSensitive: boolean;
    prefix: string;
    suffix: string;
    redactChar: string;
}

export interface MassDeleteOptions {
    onlyMine: boolean;
    attachmentsOnly: boolean;
    editBeforeDelete: boolean;
    editBeforeDeleteText: string;
    dryRun: boolean;
}

export type ExportFormat = "html" | "json" | "csv" | "txt" | "zip";

export interface ExportOptions {
    format: ExportFormat;
    innerZipFormat: Exclude<ExportFormat, "zip">;
    htmlTheme: "dark" | "light";
    includeEmbeds: boolean;
    includeReactions: boolean;
    includeAttachmentsMetadata: boolean;
    splitByChannel: boolean;
    bundleMediaInZip: boolean;
    maxMediaSizeMb: number;
}

export interface ExportMetadata {
    exportedAt: string;
    title: string;
    scopeLabel: string;
    totalMessages: number;
    exportedBy?: string;
}

export interface CountStat {
    key: string;
    label: string;
    count: number;
    extra?: number;
}

export interface AnalyticsSummary {
    totalMessages: number;
    totalWords: number;
    totalCharacters: number;
    uniqueAuthors: number;
    uniqueChannels: number;
    attachmentCount: number;
    totalAttachmentBytes: number;
    embedCount: number;
    reactionCount: number;
    editedCount: number;
    pinnedCount: number;
    earliestTimestamp: string | null;
    latestTimestamp: string | null;
    topAuthors: CountStat[];
    topChannels: CountStat[];
    hourlyActivity: number[];
    weekdayActivity: number[];
    monthlyActivity: CountStat[];
    topWords: CountStat[];
    topMentions: CountStat[];
}

export interface DataPackageChannel {
    id: string;
    name: string;
    type?: string | number;
    guildName?: string;
    guildId?: string;
    messageCount: number;
    messages: ManagedMessage[];
}

export interface DataPackageArchive {
    userId?: string;
    username?: string;
    channels: DataPackageChannel[];
    totalMessages: number;
    warnings: string[];
}

export type ManagerTabId =
    | "messages"
    | "purge"
    | "all_dms"
    | "tools";

export interface InitialModalContext {
    guildId?: string;
    channelId?: string;
    authorId?: string;
    query?: string;
    initialTab?: ManagerTabId;
    onlyMine?: boolean;
    autoSearch?: boolean;
    resumeJob?: boolean;
}
