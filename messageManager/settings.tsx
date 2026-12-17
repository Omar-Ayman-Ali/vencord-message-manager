/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { definePluginSettings } from "@api/Settings";
import { OptionType } from "@utils/types";

import type { ExportFormat, RateLimitConfig } from "./types";
import { DEFAULT_RATE_LIMIT_CONFIG, sanitizeRateLimitConfig } from "./utils/rateLimiter";

export const settings = definePluginSettings({
    deleteDelayMs: {
        type: OptionType.NUMBER,
        description: "Delay between message deletions in milliseconds (minimum 1000ms, recommended 1500ms+ to avoid bans)",
        default: DEFAULT_RATE_LIMIT_CONFIG.deleteDelayMs,
        min: 1000,
        max: 60000,
    },
    editDelayMs: {
        type: OptionType.NUMBER,
        description: "Delay between message edits in milliseconds (minimum 1000ms, recommended 1500ms+)",
        default: DEFAULT_RATE_LIMIT_CONFIG.editDelayMs,
        min: 1000,
        max: 60000,
    },
    searchDelayMs: {
        type: OptionType.NUMBER,
        description: "Delay between search/history page fetches in milliseconds (minimum 500ms)",
        default: DEFAULT_RATE_LIMIT_CONFIG.searchDelayMs,
        min: 500,
        max: 30000,
    },
    enableJitter: {
        type: OptionType.BOOLEAN,
        description: "Add randomized delay jitter to avoid robotic request cadence",
        default: DEFAULT_RATE_LIMIT_CONFIG.enableJitter,
    },
    jitterMaxMs: {
        type: OptionType.NUMBER,
        description: "Maximum random jitter added per request (ms)",
        default: DEFAULT_RATE_LIMIT_CONFIG.jitterMaxMs,
        min: 0,
        max: 5000,
    },
    restBreakEnabled: {
        type: OptionType.BOOLEAN,
        description: "Automatically pause periodically during large bulk jobs",
        default: DEFAULT_RATE_LIMIT_CONFIG.restBreakEnabled,
    },
    restBreakEveryCount: {
        type: OptionType.NUMBER,
        description: "Number of deletions/edits before taking a safety rest break",
        default: DEFAULT_RATE_LIMIT_CONFIG.restBreakEveryCount,
        min: 10,
        max: 1000,
    },
    restBreakDurationSec: {
        type: OptionType.NUMBER,
        description: "Safety rest break duration in seconds",
        default: DEFAULT_RATE_LIMIT_CONFIG.restBreakDurationSec,
        min: 5,
        max: 600,
    },
    defaultOnlyMine: {
        type: OptionType.BOOLEAN,
        description: "Default to selecting/targeting only your own messages during bulk delete",
        default: true,
    },
    confirmBeforeMassAction: {
        type: OptionType.BOOLEAN,
        description: "Always show a confirmation modal before starting mass delete or bulk edit",
        default: true,
    },
    autoRunInBackground: {
        type: OptionType.BOOLEAN,
        description: "Automatically close the MessageManager popup and run Mass Delete in the background so you can keep chatting in other DMs",
        default: true,
    },
    defaultExportFormat: {
        type: OptionType.SELECT,
        description: "Default export format in the Export tab",
        options: [
            { label: "HTML Archive (Interactive)", value: "html", default: true },
            { label: "JSON (Structured)", value: "json" },
            { label: "CSV (Spreadsheet)", value: "csv" },
            { label: "Plain Text (.txt)", value: "txt" },
            { label: "ZIP Bundle (with optional media)", value: "zip" },
        ],
    },
});

export function getStoredRateLimitConfig(): RateLimitConfig {
    return sanitizeRateLimitConfig({
        deleteDelayMs: Number(settings.store.deleteDelayMs),
        editDelayMs: Number(settings.store.editDelayMs),
        searchDelayMs: Number(settings.store.searchDelayMs),
        enableJitter: Boolean(settings.store.enableJitter),
        jitterMaxMs: Number(settings.store.jitterMaxMs),
        restBreakEnabled: Boolean(settings.store.restBreakEnabled),
        restBreakEveryCount: Number(settings.store.restBreakEveryCount),
        restBreakDurationSec: Number(settings.store.restBreakDurationSec),
        maxRetries: DEFAULT_RATE_LIMIT_CONFIG.maxRetries,
    });
}

export function persistRateLimitConfig(next: RateLimitConfig) {
    const clean = sanitizeRateLimitConfig(next);
    settings.store.deleteDelayMs = clean.deleteDelayMs;
    settings.store.editDelayMs = clean.editDelayMs;
    settings.store.searchDelayMs = clean.searchDelayMs;
    settings.store.enableJitter = clean.enableJitter;
    settings.store.jitterMaxMs = clean.jitterMaxMs;
    settings.store.restBreakEnabled = clean.restBreakEnabled;
    settings.store.restBreakEveryCount = clean.restBreakEveryCount;
    settings.store.restBreakDurationSec = clean.restBreakDurationSec;
}

export function getDefaultExportFormat(): ExportFormat {
    const val = settings.store.defaultExportFormat;
    if (val === "html" || val === "json" || val === "csv" || val === "txt" || val === "zip") {
        return val;
    }
    return "html";
}
