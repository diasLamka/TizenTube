// Menus des ajouts. Toutes leurs actions commencent par « TTX_ ».
import { t } from 'i18next';
import qrcode from 'qrcode-npm';
import { configRead, configWrite } from '../../config.js';
import resolveCommand from '../../resolveCommand.js';
import { showModal, showToast, buttonItem, overlayPanelItemListRenderer, overlayMessageRenderer, QrCodeRenderer } from '../../ui/ytUI.js';
import { back, button, checkState, choiceMenu, show, submenu } from './menuKit.js';
import { openKeyboard } from '../../ui/keyboard.js';
import { SLEEP_CHOICES, sleepChoiceLabel, sleepSelection, describeSleepTimer, setSleepTimer } from './sleepTimer.js';
import { ZOOM_CHOICES, zoomChoiceLabel, zoomSelection, setZoom } from './videoZoom.js';
import { setChannelSpeed, forgetChannelSpeed, applyPreferredSpeed } from './channelSpeed.js';
import { blockChannel, unblockChannel, addBlockedWord, removeBlockedWord } from './blocklist.js';
import { BAR_COLORS, BAR_SIZES, SHADE_CHOICES, barColorLabel, barSizeLabel, shadeLabel, isHexColor, previewBarColor } from './playerBar.js';
import { openColorPicker } from './colorPicker.js';
import './styleAttribute.js';
import './pipCorners.js';
import './seekPreview.js';
import { REWIND_CHOICES, rewindLabel, undoJump } from './jumps.js';
import { activeGroup, maxMinutes } from './feedFilters.js';
import { unfinishedList } from './unfinished.js';
import { libraryActions, durationLabel } from './libraryMenus.js';
import { queueActions } from './queueMenus.js';
import { newActions, newEntries } from './newMenus.js';
import './history.js';
import { queueSummary } from './queue.js';
import { toolActions } from './toolMenus.js';
import { pipActions } from './pipControls.js';
import { SEEK_CHOICES, seekLabel, isLooping, toggleLoop, restartVideo } from './playback.js';
import { applyOriginalAudio } from './originalAudio.js';
import { commentLinksOf, rememberTitle, titleKey, setTitleFetcher } from './commentLinks.js';
import { innerTubeRequest } from '../../utils/innerTubeCalls.js';
import { currentVideo, onWatchPage } from './player.js';
import { backupParts, fetchBackup, applyBackup, BACKUP_REPOSITORY, BACKUP_BRANCH, BACKUP_FILE } from './backup.js';

const DEFAULT_SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2];
let pendingRestore = null;

function mainMenu(update, selected) {
    const open = (title, action, subtitle, icon) => ({ action, item: submenu(title, action, subtitle, icon) });
    const onOff = (value) => t(value ? 'extras.on' : 'extras.off');
    const entries = [
        ...newEntries(),
        open(t('extras.queue.title'), 'TTX_QUEUE_MENU', String(queueSummary().length), 'SKIP_NEXT'),
        open(t('extras.stats.title'), 'TTX_STATS_MENU', undefined, 'TIMER'),
        open(t('extras.unfinished.title'), 'TTX_UNFINISHED_MENU', String(unfinishedList().length), 'SKIP_NEXT'),
        open(t('extras.time.title'), 'TTX_TIME_MENU', durationLabel(maxMinutes()), 'TIMER'),
        open(t('extras.groups.title'), 'TTX_GROUPS_MENU', activeGroup() || t('extras.groups.showAll'), 'EYE_OFF'),
        open(t('extras.bookmarks.title'), 'TTX_BOOKMARKS_MENU', undefined, 'ADD'),
        open(t('extras.profile.title'), 'TTX_PROFILE_MENU', undefined, 'SETTINGS'),
        open(t('extras.sleep.title'), 'TTX_SLEEP_MENU', describeSleepTimer(), 'TIMER'),
        open(t('extras.night.title'), 'TTX_NIGHT_MENU', onOff(configRead('nightMode')), 'SETTINGS'),
        open(t('extras.zoom.title'), 'TTX_ZOOM_MENU', zoomChoiceLabel(zoomSelection()), 'TV'),
        open(t('extras.bar.title'), 'TTX_BAR_MENU', undefined, 'TV'),
        open(t('extras.playback.title'), 'TTX_PLAYBACK_MENU', undefined, 'SKIP_NEXT'),
        open(t('extras.pip.title'), 'TTX_PIP_MENU', undefined, 'TV'),
        open(t('extras.keys.title'), 'TTX_KEYS_MENU', String(Object.keys(configRead('keyActions')).length), 'SETTINGS'),
        { action: 'TTX_TOGGLE_CHANNEL_SPEED', item: button(t('extras.speed.perChannel'), 'TTX_TOGGLE_CHANNEL_SPEED', undefined, { icon: 'SLOW_MOTION_VIDEO', state: checkState(configRead('rememberSpeedPerChannel')) }) },
        open(t('extras.speed.saved'), 'TTX_SPEEDS_MENU', String(Object.keys(configRead('channelSpeeds')).length), 'SLOW_MOTION_VIDEO'),
        open(t('extras.channels.title'), 'TTX_CHANNELS_MENU', String(configRead('blockedChannels').length), 'EYE_OFF'),
        open(t('extras.words.title'), 'TTX_WORDS_MENU', String(configRead('blockedKeywords').length), 'EYE_OFF'),
        open(t('extras.backup.save'), 'TTX_BACKUP', undefined, 'OPEN_IN_NEW'),
        open(t('extras.backup.restore'), 'TTX_RESTORE', undefined, 'SYSTEM_UPDATE')
    ];
    show(t('extras.title'), '', entries.map((entry) => entry.item), 'ttx-main', update,
        entries.map((entry) => entry.action).indexOf(selected));
}

// Entrées rangées dans les catégories des réglages TizenTube (lecteur, interface, divers).
export function settingsEntries(group) {
    const entry = (title, action, subtitle, icon) => submenu(title, action, subtitle, icon);
    const count = (list) => String(list.length);
    const groups = {
        player: () => [
            entry(t('extras.playback.title'), 'TTX_PLAYBACK_MENU', undefined, 'SKIP_NEXT'),
            entry(t('extras.bar.title'), 'TTX_BAR_MENU', undefined, 'TV'),
            entry(t('extras.sleep.title'), 'TTX_SLEEP_MENU', describeSleepTimer(), 'TIMER'),
            entry(t('extras.zoom.title'), 'TTX_ZOOM_MENU', zoomChoiceLabel(zoomSelection()), 'TV'),
            entry(t('extras.pip.title'), 'TTX_PIP_MENU', undefined, 'TV'),
            entry(t('extras.profile.title'), 'TTX_PROFILE_MENU', undefined, 'SETTINGS'),
            { name: t('extras.speed.perChannel'), icon: 'SLOW_MOTION_VIDEO', value: 'rememberSpeedPerChannel' },
            entry(t('extras.speed.saved'), 'TTX_SPEEDS_MENU', count(Object.keys(configRead('channelSpeeds'))), 'SLOW_MOTION_VIDEO')
        ],
        interface: () => [
            ...newEntries().map((e) => e.item),
            entry(t('extras.queue.title'), 'TTX_QUEUE_MENU', count(queueSummary()), 'SKIP_NEXT'),
            entry(t('extras.stats.title'), 'TTX_STATS_MENU', undefined, 'TIMER'),
            { name: t('extras.ranking.toggle'), icon: 'SETTINGS', value: 'enableHomeRanking' },
            entry(t('extras.unfinished.title'), 'TTX_UNFINISHED_MENU', String(unfinishedList().length), 'SKIP_NEXT'),
            entry(t('extras.time.title'), 'TTX_TIME_MENU', durationLabel(maxMinutes()), 'TIMER'),
            entry(t('extras.groups.title'), 'TTX_GROUPS_MENU', activeGroup() || t('extras.groups.showAll'), 'EYE_OFF'),
            entry(t('extras.bookmarks.title'), 'TTX_BOOKMARKS_MENU', undefined, 'ADD'),
            entry(t('extras.night.title'), 'TTX_NIGHT_MENU', t(configRead('nightMode') ? 'extras.on' : 'extras.off'), 'SETTINGS'),
            entry(t('extras.keys.title'), 'TTX_KEYS_MENU', count(Object.keys(configRead('keyActions'))), 'SETTINGS')
        ],
        misc: () => [
            entry(t('extras.channels.title'), 'TTX_CHANNELS_MENU', count(configRead('blockedChannels')), 'EYE_OFF'),
            entry(t('extras.words.title'), 'TTX_WORDS_MENU', count(configRead('blockedKeywords')), 'EYE_OFF'),
            entry(t('extras.backup.save'), 'TTX_BACKUP', undefined, 'OPEN_IN_NEW'),
            entry(t('extras.backup.restore'), 'TTX_RESTORE', undefined, 'SYSTEM_UPDATE')
        ]
    };
    return groups[group] ? groups[group]() : [];
}

// Liens YouTube trouvés dans les commentaires de la vidéo regardée : un bouton par lien.
function currentCommentLinks() {
    return onWatchPage() ? commentLinksOf(currentVideo().id) : [];
}

// Titre d'une vidéo ou d'une playlist, lu dans la réponse de l'API (texte simple, runs ou vue).
function textOf(value) {
    if (!value) return null;
    if (typeof value === 'string') return value;
    if (typeof value.simpleText === 'string') return value.simpleText;
    if (value.runs && value.runs.length) return value.runs.map((run) => run.text).join('');
    return typeof value.content === 'string' ? value.content : null;
}

function findTitle(node, containers, depth) {
    if (!node || typeof node !== 'object' || depth > 30) return null;
    for (const key of Object.keys(node)) {
        if (containers.indexOf(key) !== -1 && node[key] && textOf(node[key].title)) return textOf(node[key].title);
    }
    for (const key of Object.keys(node)) {
        const found = findTitle(node[key], containers, depth + 1);
        if (found) return found;
    }
    return null;
}

// À défaut de conteneur connu : premier « title » lisible de la réponse.
function anyTitle(node, depth) {
    if (!node || typeof node !== 'object' || depth > 30) return null;
    for (const key of Object.keys(node)) {
        if (key === 'title' && textOf(node[key]) && textOf(node[key]).length > 2) return textOf(node[key]);
    }
    for (const key of Object.keys(node)) {
        const found = anyTitle(node[key], depth + 1);
        if (found) return found;
    }
    return null;
}

// Première image d'une réponse (liste « thumbnails »), pour illustrer une playlist.
function anyThumb(node, depth) {
    if (!node || typeof node !== 'object' || depth > 30) return null;
    if (Array.isArray(node.thumbnails) && node.thumbnails.length && typeof node.thumbnails[0].url === 'string') {
        const list = node.thumbnails;
        return list[list.length - 1].url;
    }
    for (const key of Object.keys(node)) {
        const found = anyThumb(node[key], depth + 1);
        if (found) return found;
    }
    return null;
}

const linkTitles = {};

function linkTitle(link) {
    const key = link.videoId ? `v:${link.videoId}` : `l:${link.playlistId}`;
    if (linkTitles[key] !== undefined) return Promise.resolve(linkTitles[key]);
    const request = link.videoId
        ? innerTubeRequest('/youtubei/v1/next', { videoId: link.videoId }).then((r) => findTitle(r, ['videoMetadataRenderer', 'videoPrimaryInfoRenderer', 'videoDetails'], 0))
        : innerTubeRequest('/youtubei/v1/browse', { browseId: 'VL' + link.playlistId }).then((r) => {
            const picture = anyThumb(r, 0);
            if (picture) rememberTitle(titleKey(link), null, picture.indexOf('//') === 0 ? 'https:' + picture : picture);
            return findTitle(r, ['playlistHeaderRenderer', 'playlistHeaderViewModel', 'header', 'metadata'], 0) || anyTitle(r, 0);
        });
    const limit = new Promise((resolve) => setTimeout(() => resolve(null), 3500));
    return Promise.race([request.then((title) => { linkTitles[key] = title; rememberTitle(titleKey(link), title); return title; }), limit]).catch(() => null);
}

setTitleFetcher(linkTitle);

// Une carte par lien, comme dans la description : le titre de la vidéo ou de la playlist, puis son type.
function commentLinksMenu() {
    const links = currentCommentLinks();
    if (!links.length) return showToast(t('extras.links.title'), t('extras.links.none'));
    Promise.all(links.map(linkTitle)).then((titles) => {
        show(t('extras.links.title'), t('extras.links.hint'), links.map((link, i) => button(
            titles[i] || link.text.replace(/^https?:[/][/](www[.])?/i, ''), 'TTX_OPEN_LINK',
            { videoId: link.videoId, playlistId: link.playlistId, startTime: link.startTime },
            { close: true, subtitle: t(link.videoId ? (link.playlistId ? 'extras.links.videoInList' : 'extras.links.video') : 'extras.links.playlist'), icon: 'OPEN_IN_NEW' }
        )), 'ttx-links', false);
    });
}

function openLink(link) {
    if (!link) return;
    if (link.videoId) {
        const watchEndpoint = { videoId: link.videoId };
        if (link.playlistId) watchEndpoint.playlistId = link.playlistId;
        if (link.startTime > 0) watchEndpoint.startTimeSeconds = link.startTime;
        resolveCommand({ watchEndpoint });
    } else {
        resolveCommand({ browseEndpoint: { browseId: 'VL' + link.playlistId } });
    }
}

function checkbox(title, key, action, subtitle) {
    return button(title, action, undefined, { subtitle, icon: 'SETTINGS', state: checkState(configRead(key)) });
}

function playbackMenu(update, selected) {
    show(t('extras.playback.title'), '', [
        button(t('extras.playback.restart'), 'TTX_RESTART', undefined, { close: true, icon: 'REPLAY' }),
        button(t('extras.jumps.undo'), 'TTX_UNDO_JUMP', undefined, { close: true, icon: 'REPLAY' }),
        button(t('extras.playback.loop'), 'TTX_TOGGLE_LOOP', undefined, { close: true, icon: 'REPLAY', state: checkState(isLooping()) }),
        checkbox(t('extras.playback.noAutoplay'), 'disableAutoplay', 'TTX_TOGGLE_AUTOPLAY'),
        submenu(t('extras.playback.seek'), 'TTX_SEEK_MENU', seekLabel(configRead('seekStep')), 'SKIP_NEXT'),
        submenu(t('extras.jumps.rewind'), 'TTX_REWIND_MENU', rewindLabel(configRead('rewindAfterPause')), 'REPLAY'),
        checkbox(t('extras.playback.originalAudio'), 'preferOriginalAudio', 'TTX_TOGGLE_ORIGINAL_AUDIO')
    ], 'ttx-playback', update, selected);
}

const toggle = (key) => configWrite(key, !configRead(key));

function barMenu(update, selected) {
    show(t('extras.bar.title'), '', [
        checkbox(t('extras.bar.showEndTime'), 'showEndTime', 'TTX_TOGGLE_END_TIME'),
        submenu(t('extras.bar.color'), 'TTX_BAR_COLOR_MENU', barColorLabel(configRead('progressBarColor')), 'TV'),
        submenu(t('extras.bar.size'), 'TTX_BAR_SIZE_MENU', barSizeLabel(configRead('progressBarSize')), 'TV'),
        submenu(t('extras.bar.shade'), 'TTX_SHADE_MENU', shadeLabel(configRead('controlsShade')), 'TV'),
        checkbox(t('extras.bar.restartButton'), 'showRestartButton', 'TTX_TOGGLE_RESTART_BUTTON', t('extras.appliesNextLoad')),
        checkbox(t('extras.bar.bookmarkButton'), 'showBookmarkButton', 'TTX_TOGGLE_BOOKMARK_BUTTON', t('extras.appliesNextLoad')),
        checkbox(t('extras.bar.loopButton'), 'showLoopButton', 'TTX_TOGGLE_LOOP_BUTTON', t('extras.appliesNextLoad')),
        checkbox(t('extras.bar.sleepButton'), 'showSleepButton', 'TTX_TOGGLE_SLEEP_BUTTON', t('extras.appliesNextLoad')),
        checkbox(t('extras.bar.zoomButton'), 'showZoomButton', 'TTX_TOGGLE_ZOOM_BUTTON', t('extras.appliesNextLoad')),
        checkbox(t('extras.bar.seekPreview'), 'seekPreview', 'TTX_TOGGLE_SEEK_PREVIEW', t('extras.bar.seekPreviewHint'))
    ], 'ttx-bar', update, selected);
}

function barColorMenu() {
    const current = configRead('progressBarColor');
    const custom = isHexColor(current) && BAR_COLORS.indexOf(current) === -1;
    choiceMenu(t('extras.bar.color'), '', BAR_COLORS.concat('custom'), custom ? 'custom' : current,
        (color) => color !== 'custom' ? barColorLabel(color) : custom ? `${t('extras.picker.custom')} (${current.toUpperCase()})` : t('extras.picker.custom'),
        'TTX_SET_BAR_COLOR', 'ttx-bar-color', 'TV');
}

function setBarColor(color) {
    if (color !== 'custom') {
        configWrite('progressBarColor', color);
        return barMenu(true, 1);
    }
    openColorPicker(t('extras.bar.color'), configRead('progressBarColor'), previewBarColor, (chosen) => {
        if (!chosen) return;
        configWrite('progressBarColor', chosen);
        barMenu(true, 1);
    });
}

function speedsMenu(update) {
    const speeds = configRead('channelSpeeds');
    const items = [button(t('extras.speed.default', { speed: configRead('videoSpeed') }), 'TTX_DEFAULT_SPEED_MENU', undefined, { icon: 'SLOW_MOTION_VIDEO', state: 'CHEVRON_RIGHT' })];
    Object.keys(speeds).forEach((id) => items.push(
        button(`${speeds[id].name || id} : ${speeds[id].speed}x`, 'TTX_FORGET_SPEED', id, { subtitle: t('extras.select.forget'), icon: 'REMOVE' })
    ));
    show(t('extras.speed.saved'), '', items, 'ttx-speeds', update);
}

function channelsMenu(update) {
    const items = [button(t('extras.channels.addByName'), 'TTX_ADD_CHANNEL', undefined, { icon: 'ADD' })];
    configRead('blockedChannels').forEach((channel, i) => items.push(
        button(channel.name || channel.id, 'TTX_UNBLOCK', i, { subtitle: t('extras.select.unblock'), icon: 'REMOVE' })
    ));
    show(t('extras.channels.title'), t('extras.channels.hint'), items, 'ttx-channels', update);
}

function wordsMenu(update) {
    const items = [button(t('extras.words.add'), 'TTX_ADD_WORD', undefined, { icon: 'ADD' })];
    configRead('blockedKeywords').forEach((word, i) => items.push(
        button(word, 'TTX_REMOVE_WORD', i, { subtitle: t('extras.select.remove'), icon: 'REMOVE' })
    ));
    show(t('extras.words.title'), t('extras.appliesNextLoad'), items, 'ttx-words', update);
}

function qrImage(text) {
    const code = qrcode.qrcode(10, 'L');
    code.addData(text);
    code.make();
    return code.createImgTag(5, 10).match(/src="([^"]+)"/)[1];
}

function backupMenu(index) {
    const { parts, skipped } = backupParts();
    if (!parts.length) return showToast(t('extras.backup.save'), t('extras.backup.nothing'));
    const items = [
        overlayMessageRenderer(t('extras.backup.hint', { file: BACKUP_FILE, repository: BACKUP_REPOSITORY, branch: BACKUP_BRANCH })),
        QrCodeRenderer(qrImage(parts[index]))
    ];
    if (skipped) items.push(overlayMessageRenderer(t('extras.backup.skipped', { count: skipped })));
    if (index + 1 < parts.length) items.push(button(t('extras.backup.next'), 'TTX_BACKUP', index + 1, { icon: 'CHEVRON_RIGHT' }));
    showModal(
        { title: t('extras.backup.save'), subtitle: t('extras.backup.part', { current: index + 1, total: parts.length }) },
        overlayPanelItemListRenderer(items),
        'ttx-backup',
        index > 0
    );
}

function restoreMenu() {
    fetchBackup().then((settings) => {
        pendingRestore = settings;
        show(t('extras.backup.restore'), t('extras.backup.found', { count: Object.keys(settings).length }), [
            button(t('extras.backup.apply'), 'TTX_RESTORE_APPLY', undefined, { close: true, icon: 'SYSTEM_UPDATE' }),
            buttonItem({ title: t('extras.keyboard.cancel') }, null, [back])
        ], 'ttx-restore', false);
    }).catch((error) => {
        console.error('TizenTube: restore failed:', error);
        showToast(t('extras.backup.restore'), error.message === 'missing'
            ? t('extras.backup.missing', { file: BACKUP_FILE, branch: BACKUP_BRANCH })
            : t('extras.backup.failed'));
    });
}

const actions = {
    ...libraryActions,
    ...queueActions,
    ...newActions,
    ...toolActions,
    ...pipActions,
    TTX_MENU: () => mainMenu(false),
    TTX_VIDEO_MORE: (items) => show(t('player.moreOptions'), '', items, 'ttx-video-more', false),
    TTX_CLOSE_PARENT: () => setTimeout(() => resolveCommand(back), 900),
    TTX_COMMENT_LINKS: () => commentLinksMenu(),
    TTX_OPEN_LINK: (link) => openLink(link),
    TTX_UNDO_JUMP: () => undoJump(),
    TTX_REWIND_MENU: () => choiceMenu(t('extras.jumps.rewind'), t('extras.jumps.rewindHint'), REWIND_CHOICES, configRead('rewindAfterPause'), rewindLabel, 'TTX_SET_REWIND', 'ttx-rewind', 'REPLAY'),
    TTX_SET_REWIND: (seconds) => { configWrite('rewindAfterPause', Number(seconds)); playbackMenu(true, 5); },
    TTX_TOGGLE_BOOKMARK_BUTTON: () => { toggle('showBookmarkButton'); barMenu(true, 5); },
    TTX_SLEEP_MENU: () => choiceMenu(t('extras.sleep.title'), describeSleepTimer(), SLEEP_CHOICES, sleepSelection(), sleepChoiceLabel, 'TTX_SET_SLEEP', 'ttx-sleep'),
    TTX_SET_SLEEP: (choice) => setSleepTimer(choice),
    TTX_ZOOM_MENU: () => choiceMenu(t('extras.zoom.title'), t('extras.zoom.hint'), ZOOM_CHOICES, zoomSelection(), zoomChoiceLabel, 'TTX_SET_ZOOM', 'ttx-zoom'),
    TTX_SET_ZOOM: (choice) => setZoom(choice),
    TTX_BAR_MENU: () => barMenu(false),
    TTX_SHADE_MENU: () => choiceMenu(t('extras.bar.shade'), '', SHADE_CHOICES, configRead('controlsShade'), shadeLabel, 'TTX_SET_SHADE', 'ttx-shade', 'TV'),
    TTX_SET_SHADE: (shade) => { configWrite('controlsShade', shade); barMenu(true, 3); },
    TTX_TOGGLE_RESTART_BUTTON: () => { toggle('showRestartButton'); barMenu(true, 4); },
    TTX_TOGGLE_LOOP_BUTTON: () => { toggle('showLoopButton'); barMenu(true, 6); },
    TTX_TOGGLE_SLEEP_BUTTON: () => { toggle('showSleepButton'); barMenu(true, 7); },
    TTX_TOGGLE_ZOOM_BUTTON: () => { toggle('showZoomButton'); barMenu(true, 8); },
    TTX_TOGGLE_SEEK_PREVIEW: () => { toggle('seekPreview'); barMenu(true, 9); },
    TTX_PLAYBACK_MENU: () => playbackMenu(false),
    TTX_RESTART: () => restartVideo(),
    TTX_TOGGLE_LOOP: () => toggleLoop(),
    TTX_TOGGLE_AUTOPLAY: () => { toggle('disableAutoplay'); playbackMenu(true, 3); },
    TTX_SEEK_MENU: () => choiceMenu(t('extras.playback.seek'), t('extras.playback.seekHint'), SEEK_CHOICES, configRead('seekStep'), seekLabel, 'TTX_SET_SEEK', 'ttx-seek', 'SKIP_NEXT'),
    TTX_SET_SEEK: (step) => { configWrite('seekStep', step === 'default' ? step : Number(step)); playbackMenu(true, 4); },
    TTX_TOGGLE_ORIGINAL_AUDIO: () => { toggle('preferOriginalAudio'); applyOriginalAudio(); playbackMenu(true, 6); },
    TTX_TOGGLE_END_TIME: () => { configWrite('showEndTime', !configRead('showEndTime')); barMenu(true, 0); },
    TTX_BAR_COLOR_MENU: () => barColorMenu(),
    TTX_SET_BAR_COLOR: (color) => setBarColor(color),
    TTX_BAR_SIZE_MENU: () => choiceMenu(t('extras.bar.size'), '', BAR_SIZES, configRead('progressBarSize'), barSizeLabel, 'TTX_SET_BAR_SIZE', 'ttx-bar-size', 'TV'),
    TTX_SET_BAR_SIZE: (size) => { configWrite('progressBarSize', Number(size)); barMenu(true, 2); },
    TTX_TOGGLE_CHANNEL_SPEED: () => {
        configWrite('rememberSpeedPerChannel', !configRead('rememberSpeedPerChannel'));
        applyPreferredSpeed();
        mainMenu(true, 'TTX_TOGGLE_CHANNEL_SPEED');
    },
    TTX_SET_CHANNEL_SPEED: (speed) => setChannelSpeed(Number(speed)),
    TTX_SPEEDS_MENU: () => speedsMenu(false),
    TTX_FORGET_SPEED: (id) => { forgetChannelSpeed(id); speedsMenu(true); },
    TTX_DEFAULT_SPEED_MENU: () => choiceMenu(t('extras.speed.defaultTitle'), '', DEFAULT_SPEEDS, configRead('videoSpeed'), (s) => `${s}x`, 'TTX_SET_DEFAULT_SPEED', 'ttx-default-speed'),
    TTX_SET_DEFAULT_SPEED: (speed) => { configWrite('videoSpeed', Number(speed)); applyPreferredSpeed(); speedsMenu(true); },
    TTX_CHANNELS_MENU: () => channelsMenu(false),
    TTX_BLOCK_CHANNEL: (channel) => blockChannel(channel),
    TTX_UNBLOCK: (index) => { unblockChannel(index); channelsMenu(true); },
    TTX_ADD_CHANNEL: () => openKeyboard(t('extras.channels.addByName'), (name) => {
        if (!name.trim()) return;
        blockChannel({ id: null, name: name.trim() });
        channelsMenu(true);
    }),
    TTX_WORDS_MENU: () => wordsMenu(false),
    TTX_ADD_WORD: () => openKeyboard(t('extras.words.add'), (word) => { addBlockedWord(word); wordsMenu(true); }),
    TTX_REMOVE_WORD: (index) => { removeBlockedWord(index); wordsMenu(true); },
    TTX_BACKUP: (index) => backupMenu(index || 0),
    TTX_RESTORE: () => restoreMenu(),
    TTX_RESTORE_APPLY: () => {
        if (!pendingRestore) return;
        applyBackup(pendingRestore);
        pendingRestore = null;
        resolveCommand({ signalAction: { signal: 'RELOAD_PAGE' } });
    }
};

export function extrasAction(action, parameters) {
    if (actions[action]) actions[action](parameters);
}

// Entrées ajoutées aux réglages de la vidéo en cours ; resolveCommand.js les range par importance.
export function playerMenuButtons() {
    return {
        loop: button(t('extras.playback.loop'), 'TTX_TOGGLE_LOOP', undefined, { close: true, icon: 'LOOP', state: checkState(isLooping()) }),
        restart: button(t('extras.playback.restart'), 'TTX_RESTART', undefined, { close: true, icon: 'REPLAY' }),
        undo: button(t('extras.jumps.undo'), 'TTX_UNDO_JUMP', undefined, { close: true, icon: 'REPLAY' }),
        bookmarks: button(t('extras.bookmarks.title'), 'TTX_BOOKMARKS_MENU', undefined, { icon: 'ADD' }),
        sleep: button(t('extras.sleep.title'), 'TTX_SLEEP_MENU', undefined, { icon: 'TIMER' }),
        zoom: button(t('extras.zoom.title'), 'TTX_ZOOM_MENU', undefined, { icon: 'TV' }),
        night: button(t('extras.night.title'), 'TTX_NIGHT_MENU', undefined, { icon: 'SETTINGS' }),
        profile: button(t('extras.profile.title'), 'TTX_PROFILE_MENU', undefined, { icon: 'SETTINGS' })
    };
}
