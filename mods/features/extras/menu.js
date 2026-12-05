// Menus des ajouts. Toutes leurs actions commencent par « TTX_ ».
import { t } from 'i18next';
import qrcode from 'qrcode-npm';
import { configRead, configWrite } from '../../config.js';
import resolveCommand from '../../resolveCommand.js';
import { showModal, showToast, buttonItem, overlayPanelItemListRenderer, overlayMessageRenderer, QrCodeRenderer } from '../../ui/ytUI.js';
import { openKeyboard } from '../../ui/keyboard.js';
import { SLEEP_CHOICES, sleepChoiceLabel, sleepSelection, describeSleepTimer, setSleepTimer } from './sleepTimer.js';
import { ZOOM_CHOICES, zoomChoiceLabel, zoomSelection, setZoom } from './videoZoom.js';
import { setChannelSpeed, forgetChannelSpeed, applyPreferredSpeed } from './channelSpeed.js';
import { blockChannel, unblockChannel, addBlockedWord, removeBlockedWord } from './blocklist.js';
import { BAR_COLORS, BAR_SIZES, SHADE_CHOICES, barColorLabel, barSizeLabel, shadeLabel } from './playerBar.js';
import { SEEK_CHOICES, seekLabel, isLooping, toggleLoop, restartVideo } from './playback.js';
import { applyOriginalAudio } from './originalAudio.js';
import { backupParts, fetchBackup, applyBackup, BACKUP_REPOSITORY, BACKUP_BRANCH, BACKUP_FILE } from './backup.js';

const DEFAULT_SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2];
let pendingRestore = null;

const back = { signalAction: { signal: 'POPUP_BACK' } };

function button(title, action, parameters, options = {}) {
    const commands = [{ customAction: { action, parameters } }];
    if (options.close) commands.unshift(back);
    return buttonItem(
        { title, subtitle: options.subtitle },
        options.icon ? { icon: options.icon, secondaryIcon: options.state } : null,
        commands
    );
}

const radio = (selected) => selected ? 'RADIO_BUTTON_CHECKED' : 'RADIO_BUTTON_UNCHECKED';

function show(title, subtitle, items, id, update, selected = 0) {
    showModal({ title, subtitle }, overlayPanelItemListRenderer(items, Math.min(selected, items.length - 1)), id, update);
}

function mainMenu(update, selected) {
    const open = (title, action, subtitle, icon) => button(title, action, undefined, { subtitle, icon, state: 'CHEVRON_RIGHT' });
    show(t('extras.title'), '', [
        open(t('extras.sleep.title'), 'TTX_SLEEP_MENU', describeSleepTimer(), 'TIMER'),
        open(t('extras.zoom.title'), 'TTX_ZOOM_MENU', zoomChoiceLabel(zoomSelection()), 'TV'),
        open(t('extras.bar.title'), 'TTX_BAR_MENU', undefined, 'TV'),
        open(t('extras.playback.title'), 'TTX_PLAYBACK_MENU', undefined, 'SKIP_NEXT'),
        button(t('extras.speed.perChannel'), 'TTX_TOGGLE_CHANNEL_SPEED', undefined, {
            icon: 'SLOW_MOTION_VIDEO',
            state: configRead('rememberSpeedPerChannel') ? 'CHECK_BOX' : 'CHECK_BOX_OUTLINE_BLANK'
        }),
        open(t('extras.speed.saved'), 'TTX_SPEEDS_MENU', String(Object.keys(configRead('channelSpeeds')).length), 'SLOW_MOTION_VIDEO'),
        open(t('extras.channels.title'), 'TTX_CHANNELS_MENU', String(configRead('blockedChannels').length), 'EYE_OFF'),
        open(t('extras.words.title'), 'TTX_WORDS_MENU', String(configRead('blockedKeywords').length), 'EYE_OFF'),
        open(t('extras.backup.save'), 'TTX_BACKUP', undefined, 'OPEN_IN_NEW'),
        open(t('extras.backup.restore'), 'TTX_RESTORE', undefined, 'SYSTEM_UPDATE')
    ], 'ttx-main', update, selected);
}

function choiceMenu(title, subtitle, choices, selected, label, action, id, icon = 'TIMER') {
    show(title, subtitle, choices.map((choice) =>
        button(label(choice), action, choice, { close: true, icon, state: radio(choice === selected) })
    ), id, false, Math.max(0, choices.indexOf(selected)));
}

function checkbox(title, key, action, subtitle) {
    return button(title, action, undefined, { subtitle, icon: 'SETTINGS', state: configRead(key) ? 'CHECK_BOX' : 'CHECK_BOX_OUTLINE_BLANK' });
}

function playbackMenu(update, selected) {
    show(t('extras.playback.title'), '', [
        button(t('extras.playback.restart'), 'TTX_RESTART', undefined, { close: true, icon: 'REPLAY' }),
        button(t('extras.playback.loop'), 'TTX_TOGGLE_LOOP', undefined, { close: true, icon: 'REPLAY', state: isLooping() ? 'CHECK_BOX' : 'CHECK_BOX_OUTLINE_BLANK' }),
        checkbox(t('extras.playback.noAutoplay'), 'disableAutoplay', 'TTX_TOGGLE_AUTOPLAY'),
        button(t('extras.playback.seek'), 'TTX_SEEK_MENU', undefined, { subtitle: seekLabel(configRead('seekStep')), icon: 'SKIP_NEXT', state: 'CHEVRON_RIGHT' }),
        checkbox(t('extras.playback.originalAudio'), 'preferOriginalAudio', 'TTX_TOGGLE_ORIGINAL_AUDIO')
    ], 'ttx-playback', update, selected);
}

const toggle = (key) => configWrite(key, !configRead(key));

function barMenu(update, selected) {
    show(t('extras.bar.title'), '', [
        button(t('extras.bar.showEndTime'), 'TTX_TOGGLE_END_TIME', undefined, {
            icon: 'TIMER',
            state: configRead('showEndTime') ? 'CHECK_BOX' : 'CHECK_BOX_OUTLINE_BLANK'
        }),
        button(t('extras.bar.color'), 'TTX_BAR_COLOR_MENU', undefined, { subtitle: barColorLabel(configRead('progressBarColor')), icon: 'TV', state: 'CHEVRON_RIGHT' }),
        button(t('extras.bar.size'), 'TTX_BAR_SIZE_MENU', undefined, { subtitle: barSizeLabel(configRead('progressBarSize')), icon: 'TV', state: 'CHEVRON_RIGHT' }),
        button(t('extras.bar.shade'), 'TTX_SHADE_MENU', undefined, { subtitle: shadeLabel(configRead('controlsShade')), icon: 'TV', state: 'CHEVRON_RIGHT' }),
        checkbox(t('extras.bar.restartButton'), 'showRestartButton', 'TTX_TOGGLE_RESTART_BUTTON', t('extras.appliesNextLoad'))
    ], 'ttx-bar', update, selected);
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
    TTX_MENU: () => mainMenu(false),
    TTX_SLEEP_MENU: () => choiceMenu(t('extras.sleep.title'), describeSleepTimer(), SLEEP_CHOICES, sleepSelection(), sleepChoiceLabel, 'TTX_SET_SLEEP', 'ttx-sleep'),
    TTX_SET_SLEEP: (choice) => setSleepTimer(choice),
    TTX_ZOOM_MENU: () => choiceMenu(t('extras.zoom.title'), t('extras.zoom.hint'), ZOOM_CHOICES, zoomSelection(), zoomChoiceLabel, 'TTX_SET_ZOOM', 'ttx-zoom'),
    TTX_SET_ZOOM: (choice) => setZoom(choice),
    TTX_BAR_MENU: () => barMenu(false),
    TTX_SHADE_MENU: () => choiceMenu(t('extras.bar.shade'), '', SHADE_CHOICES, configRead('controlsShade'), shadeLabel, 'TTX_SET_SHADE', 'ttx-shade', 'TV'),
    TTX_SET_SHADE: (shade) => { configWrite('controlsShade', shade); barMenu(true, 3); },
    TTX_TOGGLE_RESTART_BUTTON: () => { toggle('showRestartButton'); barMenu(true, 4); },
    TTX_PLAYBACK_MENU: () => playbackMenu(false),
    TTX_RESTART: () => restartVideo(),
    TTX_TOGGLE_LOOP: () => toggleLoop(),
    TTX_TOGGLE_AUTOPLAY: () => { toggle('disableAutoplay'); playbackMenu(true, 2); },
    TTX_SEEK_MENU: () => choiceMenu(t('extras.playback.seek'), t('extras.playback.seekHint'), SEEK_CHOICES, configRead('seekStep'), seekLabel, 'TTX_SET_SEEK', 'ttx-seek', 'SKIP_NEXT'),
    TTX_SET_SEEK: (step) => { configWrite('seekStep', step === 'default' ? step : Number(step)); playbackMenu(true, 3); },
    TTX_TOGGLE_ORIGINAL_AUDIO: () => { toggle('preferOriginalAudio'); applyOriginalAudio(); playbackMenu(true, 4); },
    TTX_TOGGLE_END_TIME: () => { configWrite('showEndTime', !configRead('showEndTime')); barMenu(true, 0); },
    TTX_BAR_COLOR_MENU: () => choiceMenu(t('extras.bar.color'), '', BAR_COLORS, configRead('progressBarColor'), barColorLabel, 'TTX_SET_BAR_COLOR', 'ttx-bar-color', 'TV'),
    TTX_SET_BAR_COLOR: (color) => { configWrite('progressBarColor', color); barMenu(true, 1); },
    TTX_BAR_SIZE_MENU: () => choiceMenu(t('extras.bar.size'), '', BAR_SIZES, configRead('progressBarSize'), barSizeLabel, 'TTX_SET_BAR_SIZE', 'ttx-bar-size', 'TV'),
    TTX_SET_BAR_SIZE: (size) => { configWrite('progressBarSize', Number(size)); barMenu(true, 2); },
    TTX_TOGGLE_CHANNEL_SPEED: () => {
        configWrite('rememberSpeedPerChannel', !configRead('rememberSpeedPerChannel'));
        applyPreferredSpeed();
        mainMenu(true, 4);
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

export function playerMenuButtons() {
    return [
        button(t('extras.playback.restart'), 'TTX_RESTART', undefined, { close: true, icon: 'REPLAY' }),
        button(t('extras.playback.loop'), 'TTX_TOGGLE_LOOP', undefined, { close: true, icon: 'REPLAY', state: isLooping() ? 'CHECK_BOX' : 'CHECK_BOX_OUTLINE_BLANK' }),
        button(t('extras.sleep.title'), 'TTX_SLEEP_MENU', undefined, { icon: 'TIMER' }),
        button(t('extras.zoom.title'), 'TTX_ZOOM_MENU', undefined, { icon: 'TV' })
    ];
}
