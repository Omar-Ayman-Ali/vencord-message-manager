/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/**
 * Discord epoch in milliseconds (2015-01-01T00:00:00.000Z).
 */
export const DISCORD_EPOCH = 1420070400000n;

const SNOWFLAKE_REGEX = /^\d{17,20}$/;

/**
 * Checks whether a string looks like a valid Discord snowflake ID.
 */
export function isValidSnowflake(id: string): boolean {
    return SNOWFLAKE_REGEX.test(id);
}

/**
 * Extracts a Discord user ID from a raw snowflake string or a `<@id>` / `<@!id>` mention.
 */
export function extractUserId(input: string): string | null {
    const trimmed = input.trim();
    if (!trimmed) return null;
    if (SNOWFLAKE_REGEX.test(trimmed)) return trimmed;
    const mention = trimmed.match(/^<@!?(\d{17,20})>$/);
    return mention ? mention[1] : null;
}

/**
 * Converts a Date or epoch millisecond timestamp to a Discord snowflake string.
 * Dates before the Discord epoch clamp to "0".
 */
export function dateToSnowflake(date: Date | number | string): string {
    const ms = date instanceof Date
        ? date.getTime()
        : typeof date === "number"
            ? date
            : Date.parse(date);

    if (!Number.isFinite(ms)) {
        throw new Error(`Invalid date value for snowflake conversion: ${String(date)}`);
    }

    const diff = BigInt(Math.floor(ms)) - DISCORD_EPOCH;
    if (diff <= 0n) return "0";
    return (diff << 22n).toString();
}

/**
 * Extracts the UTC millisecond timestamp from a Discord snowflake ID.
 */
export function snowflakeToTimestamp(id: string): number {
    if (!/^\d+$/.test(id)) {
        throw new Error(`Invalid snowflake: ${id}`);
    }
    const value = BigInt(id);
    return Number((value >> 22n) + DISCORD_EPOCH);
}

/**
 * Returns a snowflake ID decremented by 1 using exact 64-bit integer math.
 * Safe for snowflaked pagination where float arithmetic loses precision.
 */
export function decrementSnowflake(id: string): string {
    if (!/^\d+$/.test(id)) {
        throw new Error(`Invalid snowflake: ${id}`);
    }
    const value = BigInt(id);
    if (value <= 0n) return "0";
    return (value - 1n).toString();
}

/**
 * Returns a snowflake ID incremented by 1 using exact 64-bit integer math.
 */
export function incrementSnowflake(id: string): string {
    if (!/^\d+$/.test(id)) {
        throw new Error(`Invalid snowflake: ${id}`);
    }
    return (BigInt(id) + 1n).toString();
}

/**
 * Compares two snowflake strings numerically (-1 if a < b, 0 if equal, 1 if a > b).
 */
export function compareSnowflakes(a: string, b: string): number {
    const bigA = BigInt(a);
    const bigB = BigInt(b);
    if (bigA < bigB) return -1;
    if (bigA > bigB) return 1;
    return 0;
}
