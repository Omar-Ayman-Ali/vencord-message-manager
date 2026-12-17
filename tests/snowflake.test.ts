import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
    compareSnowflakes,
    dateToSnowflake,
    decrementSnowflake,
    DISCORD_EPOCH,
    extractUserId,
    incrementSnowflake,
    isValidSnowflake,
    snowflakeToTimestamp,
} from "../messageManager/utils/snowflake";

describe("snowflake utilities", () => {
    it("converts dates to Discord snowflakes and back accurately", () => {
        const targetMs = 1700000000000;
        const sf = dateToSnowflake(new Date(targetMs));
        assert.equal(isValidSnowflake(sf), true);
        assert.equal(snowflakeToTimestamp(sf), targetMs);
    });

    it("clamps dates before Discord epoch (2015-01-01) to 0", () => {
        assert.equal(dateToSnowflake(Number(DISCORD_EPOCH) - 10000), "0");
        assert.equal(dateToSnowflake("2010-01-01T00:00:00.000Z"), "0");
    });

    it("performs exact 64-bit integer decrement and increment without precision loss", () => {
        // Above Number.MAX_SAFE_INTEGER (2^53 - 1 = 9007199254740991)
        const id = "1234567890123456789";
        const dec = decrementSnowflake(id);
        const inc = incrementSnowflake(dec);
        assert.equal(dec, "1234567890123456788");
        assert.equal(inc, id);
        assert.equal(decrementSnowflake("0"), "0");
    });

    it("compares and validates snowflakes properly", () => {
        assert.equal(compareSnowflakes("100000000000000000", "200000000000000000"), -1);
        assert.equal(compareSnowflakes("200000000000000000", "200000000000000000"), 0);
        assert.equal(compareSnowflakes("300000000000000000", "200000000000000000"), 1);

        assert.equal(isValidSnowflake("12345678901234567"), true);
        assert.equal(isValidSnowflake("12345678901234567890"), true);
        assert.equal(isValidSnowflake("123"), false);
        assert.equal(isValidSnowflake("abc123456789012345"), false);
    });

    it("extracts user IDs from raw snowflakes and Discord mentions", () => {
        assert.equal(extractUserId("123456789012345678"), "123456789012345678");
        assert.equal(extractUserId(" <@123456789012345678> "), "123456789012345678");
        assert.equal(extractUserId("<@!123456789012345678>"), "123456789012345678");
        assert.equal(extractUserId("not-an-id"), null);
        assert.equal(extractUserId(""), null);
    });
});
