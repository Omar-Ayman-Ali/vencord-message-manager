/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { strFromU8, unzipSync } from "fflate";

import type { ChannelChoice, DataPackageArchive, DataPackageChannel, ManagedAttachment, ManagedMessage } from "../types";
import { isValidSnowflake } from "./snowflake";

/**
 * Parses an RFC-4180 CSV document including quoted fields with embedded newlines and commas.
 */
export function parseCsvRows(text: string): string[][] {
    const cleanText = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
    const rows: string[][] = [];
    let currentRow: string[] = [];
    let field = "";
    let inQuotes = false;

    for (let i = 0; i < cleanText.length; i++) {
        const ch = cleanText[i];

        if (inQuotes) {
            if (ch === '"') {
                if (cleanText[i + 1] === '"') {
                    field += '"';
                    i++;
                } else {
                    inQuotes = false;
                }
            } else {
                field += ch;
            }
            continue;
        }

        if (ch === '"') {
            inQuotes = true;
        } else if (ch === ",") {
            currentRow.push(field);
            field = "";
        } else if (ch === "\r") {
            if (cleanText[i + 1] === "\n") i++;
            currentRow.push(field);
            rows.push(currentRow);
            currentRow = [];
            field = "";
        } else if (ch === "\n") {
            currentRow.push(field);
            rows.push(currentRow);
            currentRow = [];
            field = "";
        } else {
            field += ch;
        }
    }

    if (field.length > 0 || currentRow.length > 0) {
        currentRow.push(field);
        rows.push(currentRow);
    }

    return rows.filter(r => !(r.length === 1 && r[0] === ""));
}

function normalizeEntryMap(entries: Record<string, Uint8Array>): Map<string, Uint8Array> {
    const map = new Map<string, Uint8Array>();
    for (const [key, val] of Object.entries(entries)) {
        const norm = key.replace(/\\/g, "/").replace(/^\.\//, "");
        map.set(norm, val);
    }
    return map;
}

function findEntryIgnoreCase(map: Map<string, Uint8Array>, exactOrSuffix: string): Uint8Array | undefined {
    const lowerTarget = exactOrSuffix.toLowerCase();
    for (const [k, v] of map.entries()) {
        const kl = k.toLowerCase();
        if (kl === lowerTarget || kl.endsWith(`/${lowerTarget}`)) {
            return v;
        }
    }
    return undefined;
}

function parseAttachmentsString(raw: string, messageId: string): ManagedAttachment[] {
    if (!raw || !raw.trim()) return [];
    return raw
        .split(/[\s,]+/)
        .map(s => s.trim())
        .filter(s => /^https?:\/\//i.test(s))
        .map((url, idx) => {
            const filename = url.split("?")[0].split("/").pop() || `attachment_${idx + 1}`;
            return {
                id: `${messageId}_${idx}`,
                filename,
                url,
                size: 0,
            };
        });
}

function buildCsvMessages(
    csvText: string,
    channelId: string,
    channelName: string,
    guildId: string | undefined,
    guildName: string | undefined,
    userId: string,
    username: string
): ManagedMessage[] {
    const rows = parseCsvRows(csvText);
    if (rows.length < 2) return [];

    const headers = rows[0].map(h => h.trim().toLowerCase());
    const idxId = headers.indexOf("id");
    const idxTs = headers.indexOf("timestamp");
    const idxContents = headers.indexOf("contents");
    const idxContent = idxContents !== -1 ? idxContents : headers.indexOf("content");
    const idxAttachments = headers.indexOf("attachments");

    const out: ManagedMessage[] = [];
    for (let i = 1; i < rows.length; i++) {
        const row = rows[i];
        const id = idxId !== -1 ? (row[idxId] ?? "").trim() : "";
        if (!id) continue;

        const timestamp = idxTs !== -1 ? (row[idxTs] ?? "").trim() : new Date().toISOString();
        const content = idxContent !== -1 ? (row[idxContent] ?? "") : "";
        const attRaw = idxAttachments !== -1 ? (row[idxAttachments] ?? "") : "";

        out.push({
            id,
            channelId,
            channelName,
            guildId,
            guildName,
            authorId: userId,
            authorUsername: username,
            authorDisplayName: username,
            content,
            timestamp: timestamp.includes("T") ? timestamp : timestamp.replace(" ", "T") + (timestamp.endsWith("Z") ? "" : "Z"),
            editedTimestamp: null,
            type: 0,
            pinned: false,
            attachments: parseAttachmentsString(attRaw, id),
            embeds: [],
            reactions: [],
            mentionIds: [],
            mentionRoles: [],
            mentionEveryone: false,
            stickerCount: 0,
            source: "data_package",
        });
    }
    return out;
}

function buildJsonMessages(
    jsonText: string,
    channelId: string,
    channelName: string,
    guildId: string | undefined,
    guildName: string | undefined,
    userId: string,
    username: string
): ManagedMessage[] {
    const parsed = JSON.parse(jsonText);
    if (!Array.isArray(parsed)) return [];

    const out: ManagedMessage[] = [];
    for (const item of parsed) {
        if (!item || typeof item !== "object") continue;
        const id = String(item.ID ?? item.id ?? "");
        if (!id) continue;

        const timestamp = String(item.Timestamp ?? item.timestamp ?? new Date().toISOString());
        const content = String(item.Contents ?? item.contents ?? item.Content ?? item.content ?? "");
        const attRaw = item.Attachments ?? item.attachments;

        let attachments: ManagedAttachment[] = [];
        if (typeof attRaw === "string") {
            attachments = parseAttachmentsString(attRaw, id);
        } else if (Array.isArray(attRaw)) {
            attachments = attRaw.map((a: any, idx: number) => ({
                id: String(a.id ?? `${id}_${idx}`),
                filename: String(a.filename ?? `attachment_${idx + 1}`),
                url: String(a.url ?? ""),
                size: Number(a.size ?? 0),
                contentType: a.content_type ?? a.contentType,
            }));
        }

        out.push({
            id,
            channelId,
            channelName,
            guildId,
            guildName,
            authorId: String(item.AuthorID ?? item.author_id ?? userId),
            authorUsername: String(item.AuthorUsername ?? item.author_username ?? username),
            authorDisplayName: String(item.AuthorUsername ?? item.author_username ?? username),
            content,
            timestamp: timestamp.includes("T") ? timestamp : timestamp.replace(" ", "T") + (timestamp.endsWith("Z") ? "" : "Z"),
            editedTimestamp: null,
            type: 0,
            pinned: false,
            attachments,
            embeds: [],
            reactions: [],
            mentionIds: [],
            mentionRoles: [],
            mentionEveryone: false,
            stickerCount: 0,
            source: "data_package",
        });
    }
    return out;
}

/**
 * Parses an official Discord Privacy Data Package `.zip` archive (supporting both
 * modern `messages.json` and legacy `messages.csv` layouts).
 */
export function parseDiscordDataPackage(zipBytes: Uint8Array): DataPackageArchive {
    const entries = normalizeEntryMap(unzipSync(zipBytes));
    const warnings: string[] = [];

    let userId = "package-owner";
    let username = "Package Owner";

    const userBytes = findEntryIgnoreCase(entries, "account/user.json");
    if (userBytes) {
        try {
            const userJson = JSON.parse(strFromU8(userBytes));
            if (userJson.id) userId = String(userJson.id);
            if (userJson.username) username = String(userJson.username);
        } catch {
            warnings.push("Could not parse account/user.json; using fallback author metadata.");
        }
    }

    let channelIndex: Record<string, string> = {};
    const indexBytes = findEntryIgnoreCase(entries, "messages/index.json");
    if (indexBytes) {
        try {
            channelIndex = JSON.parse(strFromU8(indexBytes)) ?? {};
        } catch {
            warnings.push("Could not parse messages/index.json; falling back to channel.json files.");
        }
    }

    // Group entries by channel folder under messages/c<id>/ or messages/<id>/
    const folderMap = new Map<string, { channelJson?: Uint8Array; messagesJson?: Uint8Array; messagesCsv?: Uint8Array; }>();
    const channelPathRegex = /(?:^|\/)messages\/c?(\d{15,21})\/(channel\.json|messages\.json|messages\.csv)$/i;

    for (const [path, data] of entries.entries()) {
        const match = path.match(channelPathRegex);
        if (!match) continue;
        const channelId = match[1];
        const fileName = match[2].toLowerCase();

        const bucket = folderMap.get(channelId) ?? {};
        if (fileName === "channel.json") bucket.channelJson = data;
        else if (fileName === "messages.json") bucket.messagesJson = data;
        else if (fileName === "messages.csv") bucket.messagesCsv = data;
        folderMap.set(channelId, bucket);
    }

    const channels: DataPackageChannel[] = [];
    let totalMessages = 0;

    for (const [channelId, bucket] of folderMap.entries()) {
        let name = channelIndex[channelId] || `Channel ${channelId}`;
        let type: string | number | undefined;
        let guildId: string | undefined;
        let guildName: string | undefined;

        if (bucket.channelJson) {
            try {
                const chMeta = JSON.parse(strFromU8(bucket.channelJson));
                if (chMeta.name) name = String(chMeta.name);
                else if (Array.isArray(chMeta.recipients) && chMeta.recipients.length > 0) {
                    name = `DM (${chMeta.recipients.join(", ")})`;
                }
                type = chMeta.type;
                if (chMeta.guild?.id) guildId = String(chMeta.guild.id);
                if (chMeta.guild?.name) guildName = String(chMeta.guild.name);
            } catch {
                warnings.push(`Malformed channel.json in channel ${channelId}.`);
            }
        }

        let messages: ManagedMessage[] = [];
        try {
            if (bucket.messagesJson) {
                messages = buildJsonMessages(
                    strFromU8(bucket.messagesJson),
                    channelId,
                    name,
                    guildId,
                    guildName,
                    userId,
                    username
                );
            } else if (bucket.messagesCsv) {
                messages = buildCsvMessages(
                    strFromU8(bucket.messagesCsv),
                    channelId,
                    name,
                    guildId,
                    guildName,
                    userId,
                    username
                );
            }
        } catch (err: any) {
            warnings.push(`Failed to parse messages for ${name} (${channelId}): ${err?.message ?? err}`);
        }

        totalMessages += messages.length;
        channels.push({
            id: channelId,
            name,
            type,
            guildId,
            guildName,
            messageCount: messages.length,
            messages,
        });
    }

    channels.sort((a, b) => b.messageCount - a.messageCount || a.name.localeCompare(b.name));

    return {
        userId,
        username,
        channels,
        totalMessages,
        warnings,
    };
}

const INDEX_DM_PREFIX_REGEX = /^Direct Message with\s+(.+)$/i;

export function cleanIndexDmLabel(rawLabel: string, channelId: string): string {
    const trimmed = rawLabel.trim();
    const match = trimmed.match(INDEX_DM_PREFIX_REGEX);
    if (!match) {
        return trimmed ? (trimmed.startsWith("DM:") ? trimmed : `DM: ${trimmed}`) : `DM (${channelId})`;
    }
    let person = match[1].trim();
    if (person.endsWith("#0") || person.endsWith("#0000")) {
        person = person.replace(/#0+$/, "").trim();
    }
    return person ? `DM: ${person}` : `DM (${channelId})`;
}

export function extractDmChannelsFromIndexJson(jsonText: string): {
    channels: ChannelChoice[];
    skippedCount: number;
    warnings: string[];
} {
    const warnings: string[] = [];
    let parsed: Record<string, unknown>;
    try {
        parsed = JSON.parse(jsonText);
    } catch (err: any) {
        return {
            channels: [],
            skippedCount: 0,
            warnings: [`Invalid JSON in index.json: ${err?.message ?? err}`],
        };
    }

    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return {
            channels: [],
            skippedCount: 0,
            warnings: ["Expected a channel ID map in messages/index.json."],
        };
    }

    const channels: ChannelChoice[] = [];
    let skippedCount = 0;
    let nullCount = 0;

    for (const [channelId, rawLabel] of Object.entries(parsed)) {
        if (!isValidSnowflake(channelId)) {
            skippedCount++;
            continue;
        }
        if (rawLabel === null) {
            nullCount++;
            skippedCount++;
            continue;
        }
        if (typeof rawLabel !== "string" || !INDEX_DM_PREFIX_REGEX.test(rawLabel.trim())) {
            skippedCount++;
            continue;
        }

        channels.push({
            id: channelId,
            name: cleanIndexDmLabel(rawLabel, channelId),
            isDm: true,
            isGroupDm: false,
            isThread: false,
            discoverySource: "data_package",
        });
    }

    if (nullCount > 0) {
        warnings.push(
            `Skipped ${nullCount} unnamed/Group DM entry(ies) marked as null in index.json — import the full Data Package .zip to also include unnamed Group DMs.`
        );
    }

    return { channels, skippedCount, warnings };
}

function isDmTypeFromMetadata(chMeta: any): { isDm: boolean; isGroupDm: boolean; } {
    if (!chMeta || typeof chMeta !== "object") return { isDm: false, isGroupDm: false };
    if (chMeta.guild?.id || chMeta.guild_id) return { isDm: false, isGroupDm: false };

    const t = chMeta.type;
    if (t === 3 || t === "GROUP_DM") return { isDm: true, isGroupDm: true };
    if (t === 1 || t === "DM") return { isDm: true, isGroupDm: false };
    if (t === undefined && Array.isArray(chMeta.recipients) && chMeta.recipients.length > 0) {
        return { isDm: true, isGroupDm: chMeta.recipients.length > 2 };
    }
    return { isDm: false, isGroupDm: false };
}

function formatPackageRecipientLabel(entry: unknown): string {
    if (typeof entry === "string") {
        const trimmed = entry.trim();
        return isValidSnowflake(trimmed) ? "" : trimmed;
    }
    if (entry && typeof entry === "object") {
        const obj = entry as Record<string, unknown>;
        return String(obj.global_name ?? obj.globalName ?? obj.username ?? "").trim();
    }
    return "";
}

function extractPackageRecipientId(recipients: unknown[], selfUserId?: string): string | undefined {
    const ids: string[] = [];
    for (const r of recipients) {
        if (typeof r === "string" && isValidSnowflake(r.trim())) {
            ids.push(r.trim());
        } else if (r && typeof r === "object") {
            const rid = String((r as Record<string, unknown>).id ?? "").trim();
            if (isValidSnowflake(rid)) ids.push(rid);
        }
    }
    return ids.find(id => id !== selfUserId) ?? ids[0];
}

export function extractDmChannelsFromDataPackageZip(zipBytes: Uint8Array): {
    channels: ChannelChoice[];
    warnings: string[];
} {
    const filterRegex = /(?:^|\/)(?:account\/user\.json|messages\/(?:index\.json|c?\d{15,21}\/channel\.json))$/i;
    const rawEntries = unzipSync(zipBytes, {
        filter: file => filterRegex.test(file.name.replace(/\\/g, "/")),
    });
    const entries = normalizeEntryMap(rawEntries);
    const warnings: string[] = [];

    let selfUserId: string | undefined;
    const userBytes = findEntryIgnoreCase(entries, "account/user.json");
    if (userBytes) {
        try {
            const userJson = JSON.parse(strFromU8(userBytes));
            if (userJson?.id && isValidSnowflake(String(userJson.id))) {
                selfUserId = String(userJson.id);
            }
        } catch {
            // Optional metadata
        }
    }

    let channelIndex: Record<string, unknown> = {};
    const indexBytes = findEntryIgnoreCase(entries, "messages/index.json");
    if (indexBytes) {
        try {
            channelIndex = JSON.parse(strFromU8(indexBytes)) ?? {};
        } catch {
            warnings.push("Could not parse messages/index.json; falling back to channel.json files.");
        }
    }

    const byId = new Map<string, ChannelChoice>();
    const channelJsonRegex = /(?:^|\/)messages\/c?(\d{15,21})\/channel\.json$/i;

    for (const [path, bytes] of entries.entries()) {
        const match = path.match(channelJsonRegex);
        if (!match) continue;
        const channelId = match[1];

        try {
            const chMeta = JSON.parse(strFromU8(bytes));
            const dmFlags = isDmTypeFromMetadata(chMeta);
            if (!dmFlags.isDm) continue;

            const indexLabel = typeof channelIndex[channelId] === "string"
                ? String(channelIndex[channelId]).trim()
                : "";
            const recipients: unknown[] = Array.isArray(chMeta.recipients) ? chMeta.recipients : [];
            const recipientId = dmFlags.isGroupDm ? undefined : extractPackageRecipientId(recipients, selfUserId);

            let name = "";
            if (dmFlags.isGroupDm) {
                const rawName = String(chMeta.name ?? "").trim();
                if (rawName) {
                    name = rawName.startsWith("Group:") ? rawName : `Group: ${rawName}`;
                } else if (indexLabel && !INDEX_DM_PREFIX_REGEX.test(indexLabel)) {
                    name = indexLabel.startsWith("Group:") ? indexLabel : `Group: ${indexLabel}`;
                } else {
                    const names = recipients.map(formatPackageRecipientLabel).filter(Boolean).slice(0, 3);
                    name = names.length > 0 ? `Group: ${names.join(", ")}` : `Group DM (${channelId})`;
                }
            } else if (indexLabel) {
                name = cleanIndexDmLabel(indexLabel, channelId);
            } else if (chMeta.name) {
                const rawName = String(chMeta.name).trim();
                name = rawName.startsWith("DM:") ? rawName : `DM: ${rawName}`;
            } else {
                const label = recipients.map(formatPackageRecipientLabel).find(Boolean);
                name = label ? `DM: ${label}` : `DM (${channelId})`;
            }

            byId.set(channelId, {
                id: channelId,
                name,
                isDm: true,
                isGroupDm: dmFlags.isGroupDm,
                isThread: false,
                recipientId,
                discoverySource: "data_package",
            });
        } catch {
            warnings.push(`Malformed channel.json for channel ${channelId}.`);
        }
    }

    for (const [channelId, rawLabel] of Object.entries(channelIndex)) {
        if (byId.has(channelId) || !isValidSnowflake(channelId)) continue;
        if (typeof rawLabel !== "string" || !INDEX_DM_PREFIX_REGEX.test(rawLabel.trim())) continue;

        byId.set(channelId, {
            id: channelId,
            name: cleanIndexDmLabel(rawLabel, channelId),
            isDm: true,
            isGroupDm: false,
            isThread: false,
            discoverySource: "data_package",
        });
    }

    return {
        channels: Array.from(byId.values()),
        warnings,
    };
}
