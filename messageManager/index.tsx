/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./styles.css";

import { ChatBarButton, ChatBarButtonFactory } from "@api/ChatButtons";
import { ApplicationCommandInputType, ApplicationCommandOptionType, findOption } from "@api/Commands";
import { findGroupChildrenByChildId, NavContextMenuPatchCallback } from "@api/ContextMenu";
import { Button } from "@components/Button";
import { Span } from "@components/Span";
import definePlugin from "@utils/types";
import { Channel, Guild, Message, User } from "@vencord/discord-types";
import { ChannelStore, Menu, React } from "@webpack/common";
import type { ReactElement } from "react";

import { isDmChannel, resolveChannelNames } from "./api/discordApi";
import { mountBackgroundJobOverlay, unmountBackgroundJobOverlay } from "./components/BackgroundJobOverlay";
import { MessageManagerIcon } from "./components/Icons";
import { openMessageManagerModal } from "./components/MessageManagerModal";
import { settings } from "./settings";
import type { TargetScope } from "./types";
import {
    disposeBackgroundRunner,
    promptQuickBackgroundPurge,
    useBackgroundJobState,
} from "./utils/backgroundRunner";
import { formatJobHeadline } from "./utils/jobState";

function buildChannelPurgeTarget(channel: Channel): { scope: TargetScope; label: string; } {
    const channelNames = resolveChannelNames([channel.id]);
    const isDm = isDmChannel(channel.id) || !channel.guild_id;
    const rawName = channelNames[channel.id] || channel.name || channel.id;
    const label = isDm ? rawName : (rawName.startsWith("#") ? rawName : `#${rawName}`);
    return {
        scope: {
            mode: isDm ? "dm" : "current_channel",
            guildId: channel.guild_id || undefined,
            channelIds: [channel.id],
            channelNames,
        },
        label,
    };
}

function insertMenuItem(
    children: Array<ReactElement<any> | null>,
    anchorIds: string[],
    item: ReactElement<any>
) {
    for (const anchorId of anchorIds) {
        const group = findGroupChildrenByChildId(anchorId, children);
        if (group) {
            const idx = group.findIndex(c => c?.props?.id === anchorId);
            if (idx !== -1) {
                group.splice(idx + 1, 0, item);
            } else {
                group.push(item);
            }
            return;
        }
    }
    children.push(<Menu.MenuGroup key={`${item.props?.id ?? "vc-mm"}-group`}>{item}</Menu.MenuGroup>);
}

const channelContextPatch: NavContextMenuPatchCallback = (
    children,
    { channel }: { channel?: Channel; }
) => {
    if (!channel?.id) return;
    insertMenuItem(
        children,
        ["mark-channel-read", "mute-channel", "channel-copy-link"],
        <Menu.MenuItem
            id="vc-mm-channel"
            key="vc-mm-channel"
            label="Manage Messages"
            icon={MessageManagerIcon}
            leadingAccessory={{ type: "icon", icon: MessageManagerIcon }}
            action={() => openMessageManagerModal({
                guildId: channel.guild_id || undefined,
                channelId: channel.id,
            })}
        />
    );
    insertMenuItem(
        children,
        ["vc-mm-channel"],
        <Menu.MenuItem
            id="vc-mm-channel-bg-purge"
            key="vc-mm-channel-bg-purge"
            label="Purge My Messages (Background)"
            color="danger"
            icon={MessageManagerIcon}
            leadingAccessory={{ type: "icon", icon: MessageManagerIcon }}
            action={() => {
                const target = buildChannelPurgeTarget(channel);
                promptQuickBackgroundPurge(
                    target.scope,
                    target.label,
                    () => openMessageManagerModal({ resumeJob: true })
                );
            }}
        />
    );
};

const gdmContextPatch: NavContextMenuPatchCallback = (
    children,
    { channel }: { channel?: Channel; }
) => {
    if (!channel?.id) return;
    insertMenuItem(
        children,
        ["mark-channel-read", "leave-gdm", "mute-channel"],
        <Menu.MenuItem
            id="vc-mm-gdm"
            key="vc-mm-gdm"
            label="Manage Messages"
            icon={MessageManagerIcon}
            leadingAccessory={{ type: "icon", icon: MessageManagerIcon }}
            action={() => openMessageManagerModal({
                channelId: channel.id,
            })}
        />
    );
    insertMenuItem(
        children,
        ["vc-mm-gdm"],
        <Menu.MenuItem
            id="vc-mm-gdm-bg-purge"
            key="vc-mm-gdm-bg-purge"
            label="Purge My Messages (Background)"
            color="danger"
            icon={MessageManagerIcon}
            leadingAccessory={{ type: "icon", icon: MessageManagerIcon }}
            action={() => {
                const target = buildChannelPurgeTarget(channel);
                promptQuickBackgroundPurge(
                    target.scope,
                    target.label,
                    () => openMessageManagerModal({ resumeJob: true })
                );
            }}
        />
    );
};

const guildContextPatch: NavContextMenuPatchCallback = (
    children,
    { guild }: { guild?: Guild; }
) => {
    if (!guild?.id) return;
    insertMenuItem(
        children,
        ["mark-guild-read", "privacy", "guild-notifications"],
        <Menu.MenuItem
            id="vc-mm-guild"
            key="vc-mm-guild"
            label="Manage Server Messages"
            icon={MessageManagerIcon}
            leadingAccessory={{ type: "icon", icon: MessageManagerIcon }}
            action={() => openMessageManagerModal({
                guildId: guild.id,
            })}
        />
    );
};

const userContextPatch: NavContextMenuPatchCallback = (
    children,
    { user, channel, guildId }: { user?: User; channel?: Channel; guildId?: string; }
) => {
    if (!user?.id) return;
    const dmChannelId = ChannelStore.getDMFromUserId(user.id);
    if (!dmChannelId && !channel?.id && !guildId) return;

    insertMenuItem(
        children,
        ["block", "message-user", "user-profile"],
        <Menu.MenuItem
            id="vc-mm-user"
            key="vc-mm-user"
            label="Manage User Messages"
            icon={MessageManagerIcon}
            leadingAccessory={{ type: "icon", icon: MessageManagerIcon }}
            action={() => {
                if (dmChannelId && !guildId) {
                    openMessageManagerModal({
                        channelId: dmChannelId,
                        authorId: user.id,
                        onlyMine: false,
                    });
                } else {
                    openMessageManagerModal({
                        guildId: guildId || channel?.guild_id || undefined,
                        channelId: channel?.id,
                        authorId: user.id,
                        onlyMine: false,
                    });
                }
            }}
        />
    );

    if (dmChannelId && !guildId) {
        const dmLabel = resolveChannelNames([dmChannelId])[dmChannelId] || `@${user.globalName || user.username}`;
        insertMenuItem(
            children,
            ["vc-mm-user"],
            <Menu.MenuItem
                id="vc-mm-user-bg-purge"
                key="vc-mm-user-bg-purge"
                label="Purge My Messages in DM (Background)"
                color="danger"
                icon={MessageManagerIcon}
                leadingAccessory={{ type: "icon", icon: MessageManagerIcon }}
                action={() => promptQuickBackgroundPurge(
                    {
                        mode: "dm",
                        channelIds: [dmChannelId],
                        channelNames: { [dmChannelId]: dmLabel },
                    },
                    dmLabel,
                    () => openMessageManagerModal({ resumeJob: true })
                )}
            />
        );
    }
};

const messageContextPatch: NavContextMenuPatchCallback = (
    children,
    { message, channel }: { message?: Message; channel?: Channel; }
) => {
    if (!message?.channel_id) return;
    insertMenuItem(
        children,
        ["copy-text", "copy-link", "mark-unread"],
        <Menu.MenuItem
            id="vc-mm-msg-author"
            key="vc-mm-msg-author"
            label="Manage Messages by Author"
            icon={MessageManagerIcon}
            leadingAccessory={{ type: "icon", icon: MessageManagerIcon }}
            action={() => openMessageManagerModal({
                guildId: channel?.guild_id || undefined,
                channelId: message.channel_id,
                authorId: message.author?.id,
                onlyMine: false,
                autoSearch: true,
            })}
        />
    );
};

const MessageManagerChatBarButton: ChatBarButtonFactory = ({ channel, isMainChat }) => {
    const jobState = useBackgroundJobState();
    if (!isMainChat) return null;

    const tooltip = jobState.isActive && jobState.activeJob
        ? `Message Manager — ${formatJobHeadline(jobState.activeJob.kind, jobState.activeJob, jobState.jobScopeLabel)} (Click to view)`
        : "Message Manager (Shift+Click to Background Purge)";

    return (
        <ChatBarButton
            tooltip={tooltip}
            onClick={e => {
                if (e.shiftKey) {
                    const target = buildChannelPurgeTarget(channel);
                    promptQuickBackgroundPurge(
                        target.scope,
                        target.label,
                        () => openMessageManagerModal({ resumeJob: true })
                    );
                } else if (jobState.isActive) {
                    openMessageManagerModal({ resumeJob: true });
                } else {
                    openMessageManagerModal({
                        guildId: channel.guild_id || undefined,
                        channelId: channel.id,
                    });
                }
            }}
            onContextMenu={e => {
                e.preventDefault();
                const target = buildChannelPurgeTarget(channel);
                promptQuickBackgroundPurge(
                    target.scope,
                    target.label,
                    () => openMessageManagerModal({ resumeJob: true })
                );
            }}
            buttonProps={{
                "aria-haspopup": "dialog",
            }}
        >
            <span className="vc-mm-chatbar-wrap">
                <MessageManagerIcon />
                {jobState.isActive && <span className="vc-mm-chatbar-dot" aria-hidden="true" />}
            </span>
        </ChatBarButton>
    );
};

function MessageManagerAbout() {
    return (
        <div className="vc-mm-card">
            <Span size="sm">
                <strong>MessageManager</strong> brings Discrub-style message searching, filtering,
                safe rate-limited mass deletion (defaulting to <strong>1 message per 1,500ms</strong> +
                jitter + automatic HTTP 429 backoff + periodic rest breaks), bulk editing,
                HTML/JSON/CSV/TXT/ZIP exports, analytics, and Discord Data Package ZIP inspection right inside Vencord.
            </Span>
            <div>
                <Button variant="primary" size="small" onClick={() => openMessageManagerModal()}>
                    Open Message Manager
                </Button>
            </div>
        </div>
    );
}

export default definePlugin({
    name: "MessageManager",
    description: "Discrub-style Discord message manager with safe rate-limited mass deletion (1.5s/msg + jitter + 429 backoff), bulk edit, search, export, analytics, and Data Package ZIP viewer.",
    tags: ["Chat", "Utility", "Privacy"],
    authors: [{ name: "MessageManager", id: 0n }],
    settings,
    settingsAboutComponent: MessageManagerAbout,

    start() {
        mountBackgroundJobOverlay();
    },

    stop() {
        disposeBackgroundRunner();
        unmountBackgroundJobOverlay();
    },

    contextMenus: {
        "channel-context": channelContextPatch,
        "gdm-context": gdmContextPatch,
        "guild-context": guildContextPatch,
        "user-context": userContextPatch,
        "message": messageContextPatch,
    },

    chatBarButton: {
        icon: MessageManagerIcon,
        render: MessageManagerChatBarButton,
    },

    commands: [
        {
            name: "messagemanager",
            description: "Open MessageManager for the current channel or DM",
            inputType: ApplicationCommandInputType.BUILT_IN,
            options: [
                {
                    name: "query",
                    description: "Optional search text to prefill",
                    type: ApplicationCommandOptionType.STRING,
                    required: false,
                },
                {
                    name: "author",
                    description: "Optional author to filter by",
                    type: ApplicationCommandOptionType.USER,
                    required: false,
                },
            ],
            execute(args, ctx) {
                const query = findOption<string>(args, "query") ?? "";
                const authorId = findOption<string>(args, "author") ?? "";
                openMessageManagerModal({
                    guildId: ctx.guild?.id,
                    channelId: ctx.channel.id,
                    query,
                    authorId,
                    onlyMine: !authorId,
                    autoSearch: Boolean(query || authorId),
                });
            },
        },
    ],
});
