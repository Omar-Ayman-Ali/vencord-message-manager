/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { React } from "@webpack/common";
import type { ReactNode } from "react";

import { isDmChannel } from "../api/discordApi";
import type { ManagedMessage } from "../types";

export function describeChannel(msg: Pick<ManagedMessage, "channelId" | "channelName">): string {
    const name = msg.channelName || msg.channelId;
    return isDmChannel(msg.channelId) || /^(DM|Group): |^#/.test(name) ? name : `#${name}`;
}

/** Names the chats the given messages actually live in, which can differ from the picker's current label. */
export function describeLocations(messages: ManagedMessage[], limit = 2): string {
    const names = new Map<string, string>();
    for (const msg of messages) {
        if (!names.has(msg.channelId)) names.set(msg.channelId, describeChannel(msg));
    }
    const list = [...names.values()];
    if (list.length === 0) return "no chat";
    if (list.length <= limit) return list.join(" and ");
    return `${list.slice(0, limit).join(", ")} and ${list.length - limit} more`;
}

export function plural(count: number, noun: string): string {
    return `${count.toLocaleString()} ${noun}${count === 1 ? "" : "s"}`;
}

export function ScopeSummary({ facts }: { facts: Array<[label: string, value: ReactNode] | false>; }) {
    return (
        <dl className="vc-mm-facts">
            {facts.map(fact => fact && (
                <React.Fragment key={fact[0]}>
                    <dt>{fact[0]}</dt>
                    <dd dir="auto">{fact[1]}</dd>
                </React.Fragment>
            ))}
        </dl>
    );
}
