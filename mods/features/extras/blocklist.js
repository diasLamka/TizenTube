// Masque les vidéos des chaînes bloquées et les titres contenant un mot bloqué.
import { t } from 'i18next';
import { configRead, configWrite } from '../../config.js';
import { showToast } from '../../ui/ytUI.js';
import { currentVideo, getPlayer, onWatchPage } from './player.js';
import { filterFeed } from './feedFilters.js';

// Ponctuation, espaces typographiques et émojis séparent les mots.
const SEPARATORS = /[\s!-\/:-@\[-`{-~ «»–—‘’“”… ☀-➿\ud800-\udfff️]+/g;

export function normalize(text) {
    let value = String(text || '').toLowerCase();
    if (value.normalize) value = value.normalize('NFD').replace(/[̀-ͯ]/g, '');
    return value.replace(SEPARATORS, ' ').trim();
}

function textOf(node) {
    if (!node) return '';
    if (typeof node === 'string') return node;
    if (node.simpleText) return node.simpleText;
    if (node.content) return node.content;
    return (node.runs || []).map((run) => run.text || '').join('');
}

function isChannelId(id) {
    return typeof id === 'string' && id.indexOf('UC') === 0;
}

function tileChannel(tile) {
    const target = tile.onSelectCommand && tile.onSelectCommand.browseEndpoint;
    const meta = tile.metadata && tile.metadata.tileMetadataRenderer;
    if (target && isChannelId(target.browseId)) {
        return { id: target.browseId, name: textOf(meta && meta.title) };
    }
    const lines = (meta && meta.lines) || [];
    for (const line of lines) {
        for (const entry of (line.lineRenderer && line.lineRenderer.items) || []) {
            const text = entry.lineItemRenderer && entry.lineItemRenderer.text;
            for (const run of (text && text.runs) || []) {
                const id = run.navigationEndpoint && run.navigationEndpoint.browseEndpoint && run.navigationEndpoint.browseEndpoint.browseId;
                if (isChannelId(id)) return { id, name: run.text };
            }
        }
    }
    const first = lines[0] && lines[0].lineRenderer && lines[0].lineRenderer.items && lines[0].lineRenderer.items[0];
    const name = textOf(first && first.lineItemRenderer && first.lineItemRenderer.text).trim();
    return name ? { id: null, name } : null;
}

export function itemInfo(item) {
    if (item && item.tileRenderer) {
        const meta = item.tileRenderer.metadata && item.tileRenderer.metadata.tileMetadataRenderer;
        return { title: textOf(meta && meta.title), channel: tileChannel(item.tileRenderer) };
    }
    const metadata = item && item.lockupViewModel && item.lockupViewModel.metadata && item.lockupViewModel.metadata.lockupMetadataViewModel;
    if (!metadata) return null;
    const rows = metadata.metadata && metadata.metadata.contentMetadataViewModel && metadata.metadata.contentMetadataViewModel.metadataRows;
    const part = rows && rows[0] && rows[0].metadataParts && rows[0].metadataParts[0];
    const name = textOf(part && part.text).trim();
    return { title: textOf(metadata.title), channel: name ? { id: null, name } : null };
}

function sameChannel(blocked, channel) {
    if (blocked.id && channel.id) return blocked.id === channel.id;
    const name = normalize(blocked.name);
    return !!name && name === normalize(channel.name);
}

export function isChannelBlocked(channel) {
    return !!channel && configRead('blockedChannels').some((blocked) => sameChannel(blocked, channel));
}

export function hasBlockedWord(title) {
    const words = configRead('blockedKeywords');
    if (!words.length) return false;
    const haystack = ` ${normalize(title)} `;
    return words.some((word) => {
        const needle = normalize(word);
        // Mot entier, pluriel compris.
        return !!needle && ['', 's', 'x'].some((plural) => haystack.indexOf(` ${needle}${plural} `) !== -1);
    });
}

function withoutBlocked(items) {
    if (!configRead('blockedChannels').length && !configRead('blockedKeywords').length) return items;
    return items.filter((item) => {
        const info = itemInfo(item);
        return !info || !(isChannelBlocked(info.channel) || hasBlockedWord(info.title));
    });
}

export function filterBlocked(items) {
    return filterFeed(withoutBlocked(items), (item) => {
        const info = itemInfo(item);
        return info && info.channel;
    });
}

export function blockChannel(channel) {
    if (!channel || (!channel.id && !channel.name)) return;
    if (!isChannelBlocked(channel)) {
        const channels = configRead('blockedChannels');
        channels.push({ id: channel.id || null, name: channel.name });
        configWrite('blockedChannels', channels);
    }
    showToast(t('extras.channels.blocked', { name: channel.name }), t('extras.appliesNextLoad'));
}

export function unblockChannel(index) {
    const channels = configRead('blockedChannels');
    channels.splice(index, 1);
    configWrite('blockedChannels', channels);
}

export function addBlockedWord(word) {
    const clean = word.trim();
    const words = configRead('blockedKeywords');
    if (!normalize(clean) || words.some((other) => normalize(other) === normalize(clean))) return;
    words.push(clean);
    configWrite('blockedKeywords', words);
}

export function removeBlockedWord(index) {
    const words = configRead('blockedKeywords');
    words.splice(index, 1);
    configWrite('blockedKeywords', words);
}

// L'enchaînement automatique ne passe pas par les listes : la vidéo est mise en pause à son démarrage.
let checkedVideo = null;
document.addEventListener('playing', () => {
    if (!onWatchPage()) return;
    const video = currentVideo();
    if (!video.channelId || video.id === checkedVideo) return;
    checkedVideo = video.id;
    if (!isChannelBlocked({ id: video.channelId, name: video.channelName })) return;
    const player = getPlayer();
    if (player && player.pauseVideo) player.pauseVideo();
    showToast(t('extras.channels.blocked', { name: video.channelName }), t('extras.channels.paused'));
}, true);
