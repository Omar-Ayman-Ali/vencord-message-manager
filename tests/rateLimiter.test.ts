import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
    ConcurrentReadScheduler,
    DEFAULT_RATE_LIMIT_CONFIG,
    estimateDurationMs,
    HARD_MIN_DELAY_MS,
    JobAbortedError,
    parseRateLimitError,
    parseRateLimitHeaders,
    RATE_LIMIT_PRESETS,
    runWithConcurrency,
    SafeRateLimiter,
    sanitizeRateLimitConfig,
} from "../messageManager/utils/rateLimiter";

function createFakeClock() {
    let time = 10_000;
    const sleeps: number[] = [];
    return {
        now: () => time,
        sleep: async (ms: number) => {
            sleeps.push(ms);
            time += ms;
        },
        sleeps,
        getTime: () => time,
    };
}

describe("SafeRateLimiter", () => {
    it("defaults to 1500ms delete delay and enforces 1000ms hard safety floor", () => {
        assert.equal(DEFAULT_RATE_LIMIT_CONFIG.deleteDelayMs, 1500);

        const clamped = sanitizeRateLimitConfig({
            deleteDelayMs: 50,
            editDelayMs: 0,
            searchDelayMs: 100,
        });
        assert.equal(clamped.deleteDelayMs, HARD_MIN_DELAY_MS);
        assert.equal(clamped.editDelayMs, HARD_MIN_DELAY_MS);
        assert.equal(clamped.searchDelayMs, 500);
    });

    it("paces consecutive deletions by at least 1500ms + deterministic jitter", async () => {
        const clock = createFakeClock();
        const limiter = new SafeRateLimiter(
            { deleteDelayMs: 1500, enableJitter: true, jitterMaxMs: 300, restBreakEnabled: false },
            { now: clock.now, sleep: clock.sleep, random: () => 0.5, chunkMs: 10_000 }
        );

        const callTimes: number[] = [];
        for (let i = 0; i < 3; i++) {
            await limiter.executeWithBackoff("delete", async () => {
                callTimes.push(clock.getTime());
                return "ok";
            });
        }

        // First call is immediate at t=10000; next waits 1500 + 0.5*300 = 1650ms each
        assert.deepEqual(callTimes, [10_000, 11_650, 13_300]);
    });

    it("handles HTTP 429 retry_after with exponential backoff and resumes cleanly", async () => {
        const clock = createFakeClock();
        const limiter = new SafeRateLimiter(
            { deleteDelayMs: 1500, enableJitter: false, restBreakEnabled: false, maxRetries: 4 },
            { now: clock.now, sleep: clock.sleep, random: () => 0, chunkMs: 10_000 }
        );

        let attempts = 0;
        const rateLimitEvents: number[] = [];

        const res = await limiter.executeWithBackoff(
            "delete",
            async () => {
                attempts++;
                if (attempts <= 2) {
                    const err: any = new Error("Rate limited");
                    err.status = 429;
                    err.body = { retry_after: 1.2, global: false };
                    throw err;
                }
                return "deleted";
            },
            {
                onRateLimitHit: waitMs => rateLimitEvents.push(waitMs),
            }
        );

        assert.equal(res, "deleted");
        assert.equal(attempts, 3);
        assert.equal(rateLimitEvents.length, 2);
        // 1st 429: ceil(1.2*1000)*1 + 500 = 1700ms; 2nd 429: ceil(1200*1.5) + 500 = 2300ms
        assert.equal(rateLimitEvents[0], 1700);
        assert.equal(rateLimitEvents[1], 2300);
    });

    it("retries HTTP 202 search index warm-up responses automatically", async () => {
        const clock = createFakeClock();
        const limiter = new SafeRateLimiter(
            { searchDelayMs: 1000, enableJitter: false, maxRetries: 3 },
            { now: clock.now, sleep: clock.sleep, random: () => 0, chunkMs: 10_000 }
        );

        let calls = 0;
        const res = await limiter.executeWithBackoff("search", async () => {
            calls++;
            if (calls === 1) {
                return { status: 202, body: { retry_after: 2 } };
            }
            return { status: 200, body: { messages: [] } };
        });

        assert.equal(calls, 2);
        assert.equal(res.status, 200);
        assert.ok(clock.getTime() >= 12_000);
    });

    it("takes periodic rest breaks and supports skipping a break", async () => {
        const clock = createFakeClock();
        const limiter = new SafeRateLimiter(
            {
                deleteDelayMs: 1500,
                enableJitter: false,
                restBreakEnabled: true,
                restBreakEveryCount: 10,
                restBreakDurationSec: 30,
            },
            { now: clock.now, sleep: clock.sleep, random: () => 0, chunkMs: 5_000 }
        );

        const phases: string[] = [];
        await limiter.maybeRestBreak(10, 5, {
            onPhaseChange: phase => phases.push(phase),
        });
        assert.ok(phases.includes("resting"));
        assert.equal(clock.getTime(), 40_000);

        // Now verify skipCurrentBreak cuts a break short immediately
        const clock2 = createFakeClock();
        let stepCount = 0;
        const limiter2 = new SafeRateLimiter(
            {
                restBreakEnabled: true,
                restBreakEveryCount: 10,
                restBreakDurationSec: 30,
            },
            {
                now: clock2.now,
                sleep: async ms => {
                    stepCount++;
                    await clock2.sleep(ms);
                    if (stepCount === 1) limiter2.skipCurrentBreak();
                },
                chunkMs: 1000,
            }
        );

        await limiter2.maybeRestBreak(10, 5);
        assert.equal(clock2.getTime(), 11_000);
    });

    it("supports pause/resume and immediate AbortSignal cancellation", async () => {
        const clock = createFakeClock();
        const ac = new AbortController();
        let sleepTicks = 0;

        const limiter = new SafeRateLimiter(
            { deleteDelayMs: 1500, enableJitter: false, restBreakEnabled: false },
            {
                now: clock.now,
                sleep: async ms => {
                    sleepTicks++;
                    await clock.sleep(ms);
                    if (sleepTicks === 2) ac.abort();
                },
                chunkMs: 100,
            }
        );

        await limiter.executeWithBackoff("delete", async () => "first", { signal: ac.signal });
        await assert.rejects(
            () => limiter.executeWithBackoff("delete", async () => "second", { signal: ac.signal }),
            JobAbortedError
        );
    });

    it("parses header fallback 429s and estimates duration accurately", () => {
        const parsed = parseRateLimitError({
            status: 429,
            headers: { "retry-after": "3.5" },
        });
        assert.equal(parsed.isRateLimit, true);
        assert.equal(parsed.retryAfterMs, 3500);

        const eta = estimateDurationMs(11, "delete", {
            ...DEFAULT_RATE_LIMIT_CONFIG,
            deleteDelayMs: 1500,
            enableJitter: false,
            restBreakEnabled: true,
            restBreakEveryCount: 10,
            restBreakDurationSec: 30,
        });
        // 10 gaps * 1500ms + 1 rest break * 30_000ms = 45_000ms
        assert.equal(eta, 45_000);
    });

    it("accounts for throttled background timers using wall-clock elapsed time", async () => {
        let time = 10_000;
        let wakeups = 0;
        const limiter = new SafeRateLimiter(
            { deleteDelayMs: 1500, enableJitter: false, restBreakEnabled: false },
            {
                now: () => time,
                sleep: async () => {
                    wakeups++;
                    // Simulate browser throttling 100ms timer callbacks to ~600ms wall-clock gaps
                    time += 600;
                },
                random: () => 0,
                chunkMs: 100,
            }
        );

        const timestamps: number[] = [];
        await limiter.executeWithBackoff("delete", async () => {
            timestamps.push(time);
            return "one";
        });
        await limiter.executeWithBackoff("delete", async () => {
            timestamps.push(time);
            return "two";
        });

        // Instead of sleeping 15 * 600ms = 9000ms, 3 throttled wakeups (1800ms) satisfies the 1500ms gap
        assert.equal(wakeups, 3);
        assert.deepEqual(timestamps, [10_000, 11_800]);
    });

    it("paces deletes from request start so network RTT does not inflate delay, and provides a fast preset", async () => {
        assert.equal(RATE_LIMIT_PRESETS.fast.deleteDelayMs, 1000);
        assert.equal(RATE_LIMIT_PRESETS.fast.restBreakEnabled, false);

        let time = 10_000;
        const limiter = new SafeRateLimiter(
            { deleteDelayMs: 1500, enableJitter: false, restBreakEnabled: false },
            {
                now: () => time,
                sleep: async ms => {
                    time += ms;
                },
                random: () => 0,
                chunkMs: 10_000,
            }
        );

        const starts: number[] = [];
        for (let i = 0; i < 3; i++) {
            await limiter.executeWithBackoff("delete", async () => {
                starts.push(time);
                time += 300; // Simulate 300ms HTTP DELETE RTT
                return "ok";
            });
        }

        // Request 2 & 3 start at exact 1500ms intervals despite 300ms network RTT
        assert.deepEqual(starts, [10_000, 11_500, 13_000]);
    });

    it("uses Discord rate-limit headers to burst search tokens and proactively wait on reset", async () => {
        const clock = createFakeClock();
        const limiter = new SafeRateLimiter(
            { searchDelayMs: 600, enableJitter: false },
            { now: clock.now, sleep: clock.sleep, random: () => 0, chunkMs: 10_000 }
        );

        const hdr = parseRateLimitHeaders({
            headers: {
                "X-RateLimit-Remaining": "3",
                "X-RateLimit-Reset-After": "1.25",
                "X-RateLimit-Bucket": "abc",
            },
        });
        assert.equal(hdr.remaining, 3);
        assert.equal(hdr.resetAfterMs, 1250);
        assert.equal(hdr.bucket, "abc");

        const times: number[] = [];
        let call = 0;
        for (let i = 0; i < 3; i++) {
            await limiter.executeWithBackoff("search", async () => {
                call++;
                times.push(clock.getTime());
                if (call === 1) {
                    return { status: 200, headers: { "x-ratelimit-remaining": "2", "x-ratelimit-reset-after": "2" } };
                }
                if (call === 2) {
                    return { status: 200, headers: { "x-ratelimit-remaining": "0", "x-ratelimit-reset-after": "1.5" } };
                }
                return { status: 200 };
            });
        }

        // Call 2 bursts at +250ms (remaining > 0); Call 3 waits proactively 1500 + 80 = 1580ms (remaining === 0)
        assert.deepEqual(times, [10_000, 10_250, 11_830]);
    });

    it("coordinates concurrent channel reads, per-bucket resets, 429 retries, and runWithConcurrency", async () => {
        const clock = createFakeClock();
        const limiter = new SafeRateLimiter(
            { enableJitter: false, maxRetries: 3 },
            { now: clock.now, sleep: clock.sleep, random: () => 0, chunkMs: 10_000 }
        );
        const scheduler = new ConcurrentReadScheduler(limiter, {
            concurrency: 3,
            globalGapMs: 50,
            bucketGapMs: 60,
        });

        let attempts = 0;
        const results: string[] = [];
        await runWithConcurrency(["chA", "chB", "chA"], 3, undefined, async (ch, idx) => {
            const res = await scheduler.execute(ch, async () => {
                attempts++;
                if (ch === "chB" && idx === 1 && attempts <= 2) {
                    const err: any = new Error("Rate limited");
                    err.status = 429;
                    err.body = { retry_after: 0.4, global: false };
                    throw err;
                }
                return `${ch}:${idx}`;
            });
            results.push(res);
        });

        assert.equal(results.length, 3);
        assert.ok(results.includes("chA:0"));
        assert.ok(results.includes("chB:1"));
        assert.ok(results.includes("chA:2"));

        // Verify AbortSignal stops runWithConcurrency cleanly
        const ac = new AbortController();
        ac.abort();
        await assert.rejects(
            () => runWithConcurrency(["x", "y"], 2, ac.signal, async () => undefined),
            JobAbortedError
        );
    });
});
