/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import type { JobPhase, RateLimitConfig, RateLimitPreset } from "../types";

/**
 * Hard minimum delay enforced across delete/edit operations to protect user accounts
 * from aggressive rate limiting or automated anti-spam bans.
 */
export const HARD_MIN_DELAY_MS = 1000;
export const RECOMMENDED_MIN_DELAY_MS = 1500;
export const HARD_MIN_SEARCH_DELAY_MS = 500;

export const DEFAULT_RATE_LIMIT_CONFIG: RateLimitConfig = {
    deleteDelayMs: 1500,
    editDelayMs: 1500,
    searchDelayMs: 1000,
    enableJitter: true,
    jitterMaxMs: 350,
    restBreakEnabled: true,
    restBreakEveryCount: 100,
    restBreakDurationSec: 30,
    maxRetries: 5,
};

export const RATE_LIMIT_PRESETS: Record<Exclude<RateLimitPreset, "custom">, RateLimitConfig> = {
    standard: {
        ...DEFAULT_RATE_LIMIT_CONFIG,
    },
    conservative: {
        deleteDelayMs: 2500,
        editDelayMs: 2500,
        searchDelayMs: 1200,
        enableJitter: true,
        jitterMaxMs: 500,
        restBreakEnabled: true,
        restBreakEveryCount: 80,
        restBreakDurationSec: 45,
        maxRetries: 6,
    },
    ultraSafe: {
        deleteDelayMs: 5000,
        editDelayMs: 5000,
        searchDelayMs: 1500,
        enableJitter: true,
        jitterMaxMs: 1000,
        restBreakEnabled: true,
        restBreakEveryCount: 50,
        restBreakDurationSec: 60,
        maxRetries: 8,
    },
};

export type RateLimitedOpKind = "delete" | "edit" | "search";

export interface RateLimiterHooks {
    signal?: AbortSignal;
    onPhaseChange?: (phase: JobPhase, detail?: { waitRemainingMs?: number; restRemainingSec?: number; attempt?: number; }) => void;
    onRateLimitHit?: (waitMs: number, attempt: number, isGlobal: boolean) => void;
    onLog?: (level: "info" | "warn" | "error", message: string) => void;
}

export interface RateLimiterDeps {
    now?: () => number;
    sleep?: (ms: number) => Promise<void>;
    random?: () => number;
    chunkMs?: number;
}

export interface ParsedRateLimitError {
    isRateLimit: boolean;
    retryAfterMs: number;
    isGlobal: boolean;
    status?: number;
}

export class JobAbortedError extends Error {
    constructor(message = "Operation cancelled by user") {
        super(message);
        this.name = "JobAbortedError";
    }
}

export function sanitizeRateLimitConfig(partial?: Partial<RateLimitConfig>): RateLimitConfig {
    const merged: RateLimitConfig = {
        ...DEFAULT_RATE_LIMIT_CONFIG,
        ...partial,
    };
    return {
        deleteDelayMs: Math.max(HARD_MIN_DELAY_MS, Number.isFinite(merged.deleteDelayMs) ? merged.deleteDelayMs : DEFAULT_RATE_LIMIT_CONFIG.deleteDelayMs),
        editDelayMs: Math.max(HARD_MIN_DELAY_MS, Number.isFinite(merged.editDelayMs) ? merged.editDelayMs : DEFAULT_RATE_LIMIT_CONFIG.editDelayMs),
        searchDelayMs: Math.max(HARD_MIN_SEARCH_DELAY_MS, Number.isFinite(merged.searchDelayMs) ? merged.searchDelayMs : DEFAULT_RATE_LIMIT_CONFIG.searchDelayMs),
        enableJitter: Boolean(merged.enableJitter),
        jitterMaxMs: Math.max(0, Math.min(10000, Number.isFinite(merged.jitterMaxMs) ? merged.jitterMaxMs : 350)),
        restBreakEnabled: Boolean(merged.restBreakEnabled),
        restBreakEveryCount: Math.max(10, Math.min(2000, Math.floor(Number.isFinite(merged.restBreakEveryCount) ? merged.restBreakEveryCount : 100))),
        restBreakDurationSec: Math.max(5, Math.min(600, Math.floor(Number.isFinite(merged.restBreakDurationSec) ? merged.restBreakDurationSec : 30))),
        maxRetries: Math.max(1, Math.min(20, Math.floor(Number.isFinite(merged.maxRetries) ? merged.maxRetries : 5))),
    };
}

/**
 * Parses Discord RestAPI / HTTP 429 error shapes to extract retry_after in ms.
 */
export function parseRateLimitError(err: any): ParsedRateLimitError {
    if (!err || typeof err !== "object") {
        return { isRateLimit: false, retryAfterMs: 0, isGlobal: false };
    }

    const status = Number(err.status ?? err.statusCode ?? err.body?.status ?? 0);
    const bodyRetryAfter = err.body?.retry_after ?? err.retry_after;
    const headerRetryAfter = err.headers?.["retry-after"] ?? err.headers?.["x-ratelimit-reset-after"];
    const isGlobal = Boolean(err.body?.global ?? err.global);

    if (status === 429 || (typeof bodyRetryAfter === "number" && bodyRetryAfter > 0 && status === 0)) {
        let retrySec = Number(bodyRetryAfter);
        if (!Number.isFinite(retrySec) || retrySec <= 0) {
            retrySec = Number(headerRetryAfter);
        }
        if (!Number.isFinite(retrySec) || retrySec <= 0) {
            retrySec = 2;
        }
        return {
            isRateLimit: true,
            retryAfterMs: Math.ceil(retrySec * 1000),
            isGlobal,
            status: status || 429,
        };
    }

    return { isRateLimit: false, retryAfterMs: 0, isGlobal: false, status };
}

/**
 * Estimates total duration in milliseconds for `count` operations under `config`,
 * including average jitter and scheduled rest breaks.
 */
export function estimateDurationMs(
    count: number,
    kind: RateLimitedOpKind,
    config: RateLimitConfig
): number {
    if (count <= 0) return 0;

    const clean = sanitizeRateLimitConfig(config);
    const baseDelay = kind === "delete"
        ? clean.deleteDelayMs
        : kind === "edit"
            ? clean.editDelayMs
            : clean.searchDelayMs;

    const avgJitter = clean.enableJitter ? clean.jitterMaxMs / 2 : 0;
    const perOpMs = baseDelay + avgJitter;

    // First operation starts without preceding gap; remaining (count - 1) wait perOpMs
    let totalMs = count > 1 ? (count - 1) * perOpMs : 0;

    if (clean.restBreakEnabled && kind !== "search" && count > clean.restBreakEveryCount) {
        const numBreaks = Math.floor((count - 1) / clean.restBreakEveryCount);
        totalMs += numBreaks * clean.restBreakDurationSec * 1000;
    }

    return Math.round(totalMs);
}

/**
 * Safe pacing scheduler with hard floor enforcement, randomized jitter,
 * automatic 429/202 backoff, pause/resume, rest breaks, and instant cancellation.
 */
export class SafeRateLimiter {
    private config: RateLimitConfig;
    private readonly nowFn: () => number;
    private readonly sleepFn: (ms: number) => Promise<void>;
    private readonly randomFn: () => number;
    private readonly chunkMs: number;

    private lastActionTimestamp = 0;
    private paused = false;
    private skipBreakRequested = false;

    constructor(config?: Partial<RateLimitConfig>, deps?: RateLimiterDeps) {
        this.config = sanitizeRateLimitConfig(config);
        this.nowFn = deps?.now ?? (() => Date.now());
        this.sleepFn = deps?.sleep ?? (ms => new Promise(resolve => setTimeout(resolve, ms)));
        this.randomFn = deps?.random ?? (() => Math.random());
        this.chunkMs = Math.max(10, deps?.chunkMs ?? 100);
    }

    updateConfig(next: Partial<RateLimitConfig>) {
        this.config = sanitizeRateLimitConfig({ ...this.config, ...next });
    }

    getConfig(): RateLimitConfig {
        return { ...this.config };
    }

    isPaused(): boolean {
        return this.paused;
    }

    pause() {
        this.paused = true;
    }

    resume() {
        this.paused = false;
    }

    skipCurrentBreak() {
        this.skipBreakRequested = true;
    }

    resetPacing() {
        this.lastActionTimestamp = 0;
        this.paused = false;
        this.skipBreakRequested = false;
    }

    private checkAborted(signal?: AbortSignal) {
        if (signal?.aborted) {
            throw new JobAbortedError();
        }
    }

    private async sleepInterruptible(
        totalMs: number,
        hooks?: RateLimiterHooks,
        onTick?: (remainingMs: number) => void,
        respectSkipBreak = false
    ) {
        let remaining = Math.max(0, totalMs);
        while (remaining > 0) {
            this.checkAborted(hooks?.signal);

            if (respectSkipBreak && this.skipBreakRequested) {
                this.skipBreakRequested = false;
                return;
            }

            if (this.paused) {
                hooks?.onPhaseChange?.("paused", { waitRemainingMs: remaining });
                while (this.paused) {
                    this.checkAborted(hooks?.signal);
                    await this.sleepFn(this.chunkMs);
                }
                hooks?.onPhaseChange?.("running");
            }

            const before = this.nowFn();
            const step = Math.min(this.chunkMs, remaining);
            await this.sleepFn(step);
            const elapsed = Math.max(step, this.nowFn() - before);
            remaining = Math.max(0, remaining - elapsed);
            onTick?.(remaining);
        }
    }

    private async waitIfPaused(hooks?: RateLimiterHooks) {
        if (!this.paused) return;
        hooks?.onPhaseChange?.("paused");
        while (this.paused) {
            this.checkAborted(hooks?.signal);
            await this.sleepFn(this.chunkMs);
        }
        hooks?.onPhaseChange?.("running");
    }

    private computeJitter(): number {
        if (!this.config.enableJitter || this.config.jitterMaxMs <= 0) return 0;
        return Math.round(this.randomFn() * this.config.jitterMaxMs);
    }

    private getRequiredDelay(kind: RateLimitedOpKind): number {
        const base = kind === "delete"
            ? this.config.deleteDelayMs
            : kind === "edit"
                ? this.config.editDelayMs
                : this.config.searchDelayMs;
        const floor = kind === "search" ? HARD_MIN_SEARCH_DELAY_MS : HARD_MIN_DELAY_MS;
        return Math.max(floor, base) + this.computeJitter();
    }

    /**
     * Waits until the next safe request slot for `kind`, honoring pause & abort signals.
     */
    async waitForNextSlot(kind: RateLimitedOpKind, hooks?: RateLimiterHooks): Promise<void> {
        this.checkAborted(hooks?.signal);
        await this.waitIfPaused(hooks);

        if (this.lastActionTimestamp > 0) {
            const targetDelay = this.getRequiredDelay(kind);
            const elapsed = this.nowFn() - this.lastActionTimestamp;
            const remaining = targetDelay - elapsed;
            if (remaining > 0) {
                await this.sleepInterruptible(remaining, hooks);
            }
        }

        await this.waitIfPaused(hooks);
        this.checkAborted(hooks?.signal);
    }

    /**
     * Marks the completion time of an API request so the next gap is measured cleanly.
     */
    markCompleted() {
        this.lastActionTimestamp = this.nowFn();
    }

    /**
     * Triggers an automatic rest break when `completedCount` hits a multiple of `restBreakEveryCount`.
     */
    async maybeRestBreak(completedCount: number, remainingCount: number, hooks?: RateLimiterHooks): Promise<void> {
        if (!this.config.restBreakEnabled || completedCount <= 0 || remainingCount <= 0) {
            return;
        }
        if (completedCount % this.config.restBreakEveryCount !== 0) {
            return;
        }

        this.skipBreakRequested = false;
        const totalMs = this.config.restBreakDurationSec * 1000;
        let lastAnnouncedSec = this.config.restBreakDurationSec;

        hooks?.onLog?.(
            "info",
            `Taking a safety rest break for ${this.config.restBreakDurationSec}s after ${completedCount} operations.`
        );
        hooks?.onPhaseChange?.("resting", { restRemainingSec: lastAnnouncedSec });

        await this.sleepInterruptible(
            totalMs,
            hooks,
            remainingMs => {
                const sec = Math.ceil(remainingMs / 1000);
                if (sec !== lastAnnouncedSec) {
                    lastAnnouncedSec = sec;
                    hooks?.onPhaseChange?.("resting", { restRemainingSec: sec });
                }
            },
            true
        );

        this.skipBreakRequested = false;
        this.checkAborted(hooks?.signal);
        hooks?.onPhaseChange?.("running", { restRemainingSec: 0 });
    }

    /**
     * Executes a Discord API request with safe pacing before each attempt and automatic
     * handling of HTTP 429 (rate limit retry_after + buffer + exponential backoff) and
     * HTTP 202 (Discord search index warm-up retry).
     */
    async executeWithBackoff<T>(
        kind: RateLimitedOpKind,
        fn: () => Promise<T>,
        hooks?: RateLimiterHooks
    ): Promise<T> {
        let attempt = 0;

        while (true) {
            await this.waitForNextSlot(kind, hooks);

            try {
                const result = await fn();
                this.markCompleted();

                // Discord search endpoints return 202 Accepted when a guild index is still warming up
                const maybeResp = result as any;
                if (kind === "search" && maybeResp && typeof maybeResp === "object" && maybeResp.status === 202) {
                    attempt++;
                    if (attempt > this.config.maxRetries) {
                        throw new Error("Discord search index is still warming up (202 Accepted). Please retry shortly.");
                    }
                    const warmupSec = Number(maybeResp.body?.retry_after ?? 2);
                    const waitMs = Math.max(1000, Math.ceil(warmupSec * 1000) + this.computeJitter());
                    hooks?.onLog?.("warn", `Discord search index warming up (202). Waiting ${(waitMs / 1000).toFixed(1)}s...`);
                    hooks?.onPhaseChange?.("rate_limited", { waitRemainingMs: waitMs, attempt });
                    await this.sleepInterruptible(waitMs, hooks, rem => {
                        hooks?.onPhaseChange?.("rate_limited", { waitRemainingMs: rem, attempt });
                    });
                    hooks?.onPhaseChange?.("running", { waitRemainingMs: 0 });
                    continue;
                }

                return result;
            } catch (err: any) {
                this.markCompleted();

                if (err instanceof JobAbortedError || hooks?.signal?.aborted) {
                    throw new JobAbortedError();
                }

                const rl = parseRateLimitError(err);
                if (rl.isRateLimit && attempt < this.config.maxRetries) {
                    attempt++;
                    const backoffFactor = attempt > 1 ? Math.pow(1.5, attempt - 1) : 1;
                    const waitMs = Math.ceil(rl.retryAfterMs * backoffFactor) + 500 + this.computeJitter();

                    hooks?.onRateLimitHit?.(waitMs, attempt, rl.isGlobal);
                    hooks?.onLog?.(
                        "warn",
                        `Hit ${rl.isGlobal ? "global " : ""}rate limit (429). Backing off ${(waitMs / 1000).toFixed(2)}s (attempt ${attempt}/${this.config.maxRetries}).`
                    );
                    hooks?.onPhaseChange?.("rate_limited", { waitRemainingMs: waitMs, attempt });

                    await this.sleepInterruptible(waitMs, hooks, rem => {
                        hooks?.onPhaseChange?.("rate_limited", { waitRemainingMs: rem, attempt });
                    });
                    hooks?.onPhaseChange?.("running", { waitRemainingMs: 0 });
                    continue;
                }

                throw err;
            }
        }
    }
}
