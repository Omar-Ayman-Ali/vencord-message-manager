import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { strFromU8, unzipSync } from "fflate";

import type { ExportMetadata, ExportOptions, ManagedMessage } from "../messageManager/types";
import {
    bytesToBase64,
    exportMultiChatToSingleFile,
    exportToCsv,
    exportToHtml,
    exportToJson,
    exportToTxt,
    exportToZip,
    type ZipChannelSummary,
} from "../messageManager/utils/exporters";

const SAMPLE_MESSAGES: ManagedMessage[] = [
    {
        id: "1001",
        channelId: "ch-1",
        channelName: "general",
        guildId: "g-1",
        authorId: "u-1",
        authorUsername: "alice",
        authorDisplayName: "Alice <Admin>",
        content: 'Hello "world",\nNext line <script>alert(1)</script>',
        timestamp: "2026-02-01T10:00:00.000Z",
        editedTimestamp: null,
        type: 0,
        pinned: true,
        attachments: [
            {
                id: "att-1",
                filename: "pic.png",
                url: "https://cdn.discordapp.com/attachments/1/2/pic.png",
                size: 128,
                contentType: "image/png",
            },
            {
                id: "att-2",
                filename: "huge.bin",
                url: "https://cdn.discordapp.com/attachments/1/2/huge.bin",
                size: 50 * 1024 * 1024,
            },
            {
                id: "att-3",
                filename: "clip.mp4",
                url: "https://cdn.discordapp.com/attachments/1/2/clip.mp4",
                size: 256,
                contentType: "video/mp4",
            },
            {
                id: "att-4",
                filename: "voice-message.ogg",
                url: "https://cdn.discordapp.com/attachments/1/2/voice-message.ogg",
                size: 512,
                contentType: "audio/ogg",
                durationSecs: 14.2,
            },
        ],
        flags: 8192,
        embeds: [{ title: "Example", description: "<b>desc</b>", url: "https://example.com" }],
        reactions: [{ emojiName: "🔥", count: 3 }],
        mentionIds: [],
        mentionRoles: [],
        mentionEveryone: false,
        stickerCount: 0,
        source: "api",
    },
    {
        id: "1002",
        channelId: "ch-2",
        channelName: "random",
        guildId: "g-1",
        authorId: "u-2",
        authorUsername: "bob",
        content: "Second channel message",
        timestamp: "2026-02-01T11:00:00.000Z",
        editedTimestamp: "2026-02-01T11:05:00.000Z",
        type: 0,
        pinned: false,
        attachments: [],
        embeds: [],
        reactions: [],
        mentionIds: [],
        mentionRoles: [],
        mentionEveryone: false,
        stickerCount: 0,
        source: "api",
    },
];

const META: ExportMetadata = {
    exportedAt: "2026-02-02T00:00:00.000Z",
    title: "Test Export",
    scopeLabel: "Test Server",
    totalMessages: 2,
    exportedBy: "alice",
};

const OPTIONS: ExportOptions = {
    format: "zip",
    innerZipFormat: "html",
    htmlTheme: "dark",
    includeEmbeds: true,
    includeReactions: true,
    includeAttachmentsMetadata: true,
    splitByChannel: true,
    bundleMediaInZip: true,
    maxMediaSizeMb: 5,
};

function extractEmbeddedArchive(html: string): {
    title: string;
    scopeLabel: string;
    totalMessages: number;
    chats: Array<{
        id: string;
        name: string;
        messageCount: number;
        messages: Array<{
            id: string;
            channelId: string;
            authorName: string;
            content: string;
            attachments: Array<{ filename: string; kind: string; isVoice: boolean; duration: string; src: string; }>;
            embeds: Array<{ title: string; description: string; footerText: string; }>;
            reactions: Array<{ name: string; count: number; }>;
        }>;
    }>;
} {
    const marker = '<script id="mm-archive-data" type="application/json">';
    const start = html.indexOf(marker);
    assert.ok(start !== -1, "Missing #mm-archive-data script block");
    const end = html.indexOf("</script>", start + marker.length);
    assert.ok(end !== -1, "Missing closing script tag for #mm-archive-data");
    return JSON.parse(html.slice(start + marker.length, end));
}

describe("exporters", () => {
    it("embeds images, videos, and voice messages safely in the unified HTML viewer", () => {
        const html = exportToHtml(SAMPLE_MESSAGES, OPTIONS, META);
        assert.equal(html.includes("<script>alert(1)</script>"), false);
        assert.ok(html.includes("\\u003cscript>alert(1)\\u003c/script>"));
        assert.ok(html.includes('data-theme="dark"'));
        assert.ok(html.includes("midnight"));
        assert.ok(html.includes("sepia"));
        assert.ok(html.includes("quickSwitcherBtn"));
        assert.ok(html.includes("pickInitialChatId"));
        assert.ok(html.includes("stripLightMarkdown"));
        assert.ok(html.includes("jumpToMessage"));
        assert.ok(html.includes("backToSearchBtn"));
        assert.ok(html.includes("msg-jump-highlight"));

        const data = extractEmbeddedArchive(html);
        assert.equal(data.totalMessages, 2);
        assert.equal(data.chats.length, 2);
        const msg = data.chats[0].messages[0];
        assert.equal(msg.id, "1001");
        assert.equal(msg.authorName, "Alice <Admin>");
        assert.equal(msg.attachments.find(a => a.kind === "image")?.filename, "pic.png");
        assert.equal(msg.attachments.find(a => a.kind === "video")?.filename, "clip.mp4");
        const voice = msg.attachments.find(a => a.filename === "voice-message.ogg");
        assert.ok(voice);
        assert.equal(voice.kind, "audio");
        assert.equal(voice.isVoice, true);
        assert.equal(voice.duration, "0:14");
        assert.equal(msg.embeds[0].title, "Example");
        assert.equal(msg.reactions[0].name, "🔥");
        assert.equal(msg.reactions[0].count, 3);
    });

    it("generates valid JSON, UTF-8 BOM RFC-4180 CSV, and readable TXT", () => {
        const jsonParsed = JSON.parse(exportToJson(SAMPLE_MESSAGES, META));
        assert.equal(jsonParsed.messages.length, 2);
        assert.equal(jsonParsed.metadata.totalMessages, 2);

        const csv = exportToCsv(SAMPLE_MESSAGES);
        assert.ok(csv.startsWith("\uFEFFMessage ID,Timestamp"));
        assert.ok(csv.includes('"Hello ""world"",\nNext line <script>alert(1)</script>"'));

        const txt = exportToTxt(SAMPLE_MESSAGES, META);
        assert.ok(txt.includes("Test Export"));
        assert.ok(txt.includes("[#general]"));
        assert.ok(txt.includes("[PINNED]"));
    });

    it("bundles split channel transcripts, Discord-style index.html, manifest, and media into a valid ZIP", async () => {
        const zipBytes = await exportToZip(
            SAMPLE_MESSAGES,
            OPTIONS,
            META,
            async url => {
                if (url.endsWith("pic.png")) return new Uint8Array([1, 2, 3, 4]);
                if (url.endsWith("clip.mp4")) return new Uint8Array([5, 6, 7, 8]);
                if (url.endsWith("voice-message.ogg")) return new Uint8Array([9, 10, 11]);
                return null;
            }
        );

        const entries = unzipSync(zipBytes);
        const names = Object.keys(entries);
        assert.ok(names.includes("index.html"));
        assert.ok(names.includes("channels/general_ch-1.html"));
        assert.ok(names.includes("channels/random_ch-2.html"));
        assert.ok(names.includes("media/1001_att-1_pic.png"));
        assert.ok(names.includes("media/1001_att-3_clip.mp4"));
        assert.ok(names.includes("media/1001_att-4_voice-message.ogg"));
        assert.ok(names.includes("manifest.json"));

        const channelHtml = strFromU8(entries["channels/general_ch-1.html"]);
        assert.ok(channelHtml.includes("../media/1001_att-1_pic.png"));
        assert.ok(channelHtml.includes("../media/1001_att-3_clip.mp4"));
        assert.ok(channelHtml.includes("../media/1001_att-4_voice-message.ogg"));

        const indexHtml = strFromU8(entries["index.html"]);
        assert.ok(indexHtml.includes("mm-archive-data"));
        assert.ok(indexHtml.includes("media/1001_att-4_voice-message.ogg"));
        assert.equal(indexHtml.includes("</script>"), true);
        assert.equal(indexHtml.includes("<script>alert(1)</script>"), false);

        const manifest = JSON.parse(strFromU8(entries["manifest.json"]));
        assert.equal(manifest.mediaBundledCount, 3);
        assert.equal(manifest.mediaSkipped.length, 1);
        assert.equal(manifest.mediaSkipped[0].filename, "huge.bin");
        assert.equal(manifest.channels.length, 2);
    });

    it("exports all chats into one self-contained HTML file with embedded media or single TXT/JSON/CSV files", async () => {
        const summaries: ZipChannelSummary[] = [
            { channelId: "ch-1", channelName: "DM: Alice", messageCount: 1 },
            { channelId: "ch-2", channelName: "DM: Bob", messageCount: 1 },
        ];

        const htmlRes = await exportMultiChatToSingleFile(
            SAMPLE_MESSAGES,
            summaries,
            { ...OPTIONS, format: "html", innerZipFormat: "html", splitByChannel: false },
            META,
            async url => {
                if (url.endsWith("pic.png")) return new Uint8Array([137, 80, 78, 71]);
                if (url.endsWith("clip.mp4")) return new Uint8Array([0, 0, 0, 24]);
                if (url.endsWith("voice-message.ogg")) return new Uint8Array([79, 103, 103, 83]);
                return null;
            }
        );

        assert.equal(htmlRes.extension, "html");
        assert.equal(htmlRes.mediaEmbeddedCount, 3);
        assert.equal(htmlRes.mediaSkippedCount, 1);
        assert.ok(htmlRes.content.includes("data:image/png;base64,"));
        assert.ok(htmlRes.content.includes("data:video/mp4;base64,"));
        assert.ok(htmlRes.content.includes("data:audio/ogg;base64,"));
        assert.ok(htmlRes.content.includes("All Chats Combined"));
        assert.ok(htmlRes.content.includes("__ALL__"));
        assert.ok(htmlRes.content.includes("jumpToMessage"));
        assert.ok(htmlRes.content.includes("backToSearchBtn"));
        assert.ok(htmlRes.content.includes("msg-jump-highlight"));
        assert.ok(htmlRes.content.includes("search-hit"));
        assert.ok(htmlRes.content.includes('"channelId":"ch-1"'));
        assert.equal(htmlRes.content.includes("<script>alert(1)</script>"), false);

        const txtRes = await exportMultiChatToSingleFile(
            SAMPLE_MESSAGES,
            summaries,
            { ...OPTIONS, format: "txt", innerZipFormat: "txt", splitByChannel: false, bundleMediaInZip: false },
            META
        );
        assert.equal(txtRes.extension, "txt");
        assert.ok(txtRes.content.includes("======== DM: Alice (1 messages) ========"));
        assert.ok(txtRes.content.includes("======== DM: Bob (1 messages) ========"));

        const jsonRes = await exportMultiChatToSingleFile(
            SAMPLE_MESSAGES,
            summaries,
            { ...OPTIONS, format: "json", innerZipFormat: "json", splitByChannel: false, bundleMediaInZip: false },
            META
        );
        assert.equal(jsonRes.extension, "json");
        const jsonParsed = JSON.parse(jsonRes.content);
        assert.equal(jsonParsed.metadata.totalMessages, 2);
        assert.equal(jsonParsed.channels.length, 2);
        assert.equal(jsonParsed.messages.length, 2);

        const csvRes = await exportMultiChatToSingleFile(
            SAMPLE_MESSAGES,
            summaries,
            { ...OPTIONS, format: "csv", innerZipFormat: "csv", splitByChannel: false, bundleMediaInZip: false },
            META
        );
        assert.equal(csvRes.extension, "csv");
        assert.ok(csvRes.content.startsWith("\uFEFFMessage ID,Timestamp"));
        assert.ok(csvRes.content.includes("ch-1"));
        assert.ok(csvRes.content.includes("ch-2"));
    });

    it("encodes bytesToBase64 identically to Buffer across chunk boundaries and deduplicates concurrent media fetches", async () => {
        for (const len of [0, 1, 2, 3, 16382, 16383, 16384, 16385, 40_000]) {
            const bytes = new Uint8Array(len);
            for (let i = 0; i < len; i++) {
                bytes[i] = (i * 131 + 7) & 0xff;
            }
            assert.equal(bytesToBase64(bytes), Buffer.from(bytes).toString("base64"));
        }

        const sharedUrl = "https://cdn.discordapp.com/attachments/1/2/shared.png";
        const dupMessages: ManagedMessage[] = [
            {
                ...SAMPLE_MESSAGES[0],
                id: "m-dup-1",
                attachments: [{ id: "a1", filename: "shared.png", url: sharedUrl, size: 10, contentType: "image/png" }],
            },
            {
                ...SAMPLE_MESSAGES[1],
                id: "m-dup-2",
                attachments: [{ id: "a2", filename: "shared.png", url: sharedUrl, size: 10, contentType: "image/png" }],
            },
        ];

        let fetchCount = 0;
        const zipBytes = await exportToZip(
            dupMessages,
            { ...OPTIONS, splitByChannel: false, bundleMediaInZip: true },
            META,
            async () => {
                fetchCount++;
                return new Uint8Array([1, 2, 3, 4]);
            }
        );

        assert.equal(fetchCount, 1);
        const entries = unzipSync(zipBytes);
        assert.ok(entries["media/m-dup-1_a1_shared.png"]);
        assert.ok(entries["media/m-dup-2_a2_shared.png"]);
    });
});
