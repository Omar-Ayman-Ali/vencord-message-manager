import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { strToU8, zipSync } from "fflate";

import {
    extractDmChannelsFromDataPackageZip,
    extractDmChannelsFromIndexJson,
    parseCsvRows,
    parseDiscordDataPackage,
} from "../messageManager/utils/dataPackage";

describe("Discord Data Package parser", () => {
    it("parses RFC-4180 CSV with quoted commas and multiline fields", () => {
        const rows = parseCsvRows('ID,Timestamp,Contents,Attachments\r\n123,"2025-01-01 00:00:00","hello, ""world""\nline2",https://cdn.discord/a.png\r\n');
        assert.equal(rows.length, 2);
        assert.equal(rows[1][2], 'hello, "world"\nline2');
    });

    it("parses both modern JSON and legacy CSV channels in a Discord Data Package ZIP", () => {
        const zip = zipSync({
            "account/user.json": strToU8(JSON.stringify({ id: "999", username: "arslan" })),
            "messages/index.json": strToU8(JSON.stringify({
                "11111111111111111": "DM with Bob",
                "22222222222222222": "general",
            })),
            "messages/c11111111111111111/channel.json": strToU8(JSON.stringify({
                id: "11111111111111111",
                type: 1,
                recipients: ["Bob"],
            })),
            "messages/c11111111111111111/messages.json": strToU8(JSON.stringify([
                {
                    ID: 500000000000000001,
                    Timestamp: "2026-01-01 12:00:00",
                    Contents: "Modern JSON message",
                    Attachments: "https://cdn.discordapp.com/attachments/1/2/test.png",
                },
            ])),
            "messages/c22222222222222222/channel.json": strToU8(JSON.stringify({
                id: "22222222222222222",
                name: "general",
                guild: { id: "777", name: "Dev Server" },
            })),
            "messages/c22222222222222222/messages.csv": strToU8(
                'ID,Timestamp,Contents,Attachments\n500000000000000002,2026-01-02 08:00:00,"Legacy, CSV\nmessage",""\n'
            ),
        });

        const parsed = parseDiscordDataPackage(zip);
        assert.equal(parsed.userId, "999");
        assert.equal(parsed.username, "arslan");
        assert.equal(parsed.channels.length, 2);
        assert.equal(parsed.totalMessages, 2);
        assert.equal(parsed.warnings.length, 0);

        const dm = parsed.channels.find(c => c.id === "11111111111111111")!;
        assert.equal(dm.messages[0].content, "Modern JSON message");
        assert.equal(dm.messages[0].attachments.length, 1);

        const ch = parsed.channels.find(c => c.id === "22222222222222222")!;
        assert.equal(ch.guildName, "Dev Server");
        assert.equal(ch.messages[0].content, "Legacy, CSV\nmessage");
        assert.equal(ch.messages[0].authorId, "999");
    });

    it("extracts only DM and Group DM IDs cleanly from index.json and huge ZIPs without decompressing messages.json", () => {
        const indexText = JSON.stringify({
            "111111111111111111": "Direct Message with alice#0000",
            "222222222222222222": "Direct Message with bob",
            "333333333333333333": "general in My Guild",
            "444444444444444444": null,
            bad_key: "Direct Message with invalid",
        });

        const idxRes = extractDmChannelsFromIndexJson(indexText);
        assert.equal(idxRes.channels.length, 2);
        assert.equal(idxRes.skippedCount, 3);
        assert.equal(idxRes.channels[0].name, "DM: alice");
        assert.equal(idxRes.channels[1].name, "DM: bob");
        assert.ok(idxRes.warnings.some(w => w.includes("null")));

        const zip = zipSync({
            "account/user.json": strToU8(JSON.stringify({ id: "999999999999999999", username: "me" })),
            "messages/index.json": strToU8(JSON.stringify({
                "111111111111111111": "Direct Message with alice#0000",
                "333333333333333333": "general in Dev",
                "444444444444444444": null,
                "555555555555555555": "Direct Message with old_deleted_dm",
            })),
            "messages/c111111111111111111/channel.json": strToU8(JSON.stringify({
                id: "111111111111111111",
                type: "DM",
                recipients: ["999999999999999999", "888888888888888888"],
            })),
            // Would crash JSON.parse if unzipped — filter must skip it
            "messages/c111111111111111111/messages.json": strToU8("{not_valid_json_intentionally"),
            "messages/c444444444444444444/channel.json": strToU8(JSON.stringify({
                id: "444444444444444444",
                type: 3,
                name: "Weekend Crew",
                recipients: ["999999999999999999", "777777777777777777", "666666666666666666"],
            })),
            "messages/c333333333333333333/channel.json": strToU8(JSON.stringify({
                id: "333333333333333333",
                type: "GUILD_TEXT",
                name: "general",
                guild: { id: "700000000000000001", name: "Dev" },
            })),
        });

        const zipRes = extractDmChannelsFromDataPackageZip(zip);
        assert.equal(zipRes.warnings.length, 0);
        assert.equal(zipRes.channels.length, 3);

        const dm1 = zipRes.channels.find(c => c.id === "111111111111111111")!;
        assert.equal(dm1.name, "DM: alice");
        assert.equal(dm1.recipientId, "888888888888888888");
        assert.equal(dm1.isGroupDm, false);

        const grp = zipRes.channels.find(c => c.id === "444444444444444444")!;
        assert.equal(grp.name, "Group: Weekend Crew");
        assert.equal(grp.isGroupDm, true);

        const indexOnly = zipRes.channels.find(c => c.id === "555555555555555555")!;
        assert.equal(indexOnly.name, "DM: old_deleted_dm");
    });
});
