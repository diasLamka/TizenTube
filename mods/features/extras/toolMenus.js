// Menus des réglages par chaîne, du mode nuit et des touches de la télécommande.
import { t } from 'i18next';
import { configRead, configWrite } from '../../config.js';
import resolveCommand from '../../resolveCommand.js';
import { showToast } from '../../ui/ytUI.js';
import { button, checkState, choiceMenu, show, submenu } from './menuKit.js';
import { currentVideo, onWatchPage } from './player.js';
import { PROFILE_FIELDS, fieldLabel, forgetProfile, profileValue, setProfileValue } from './channelProfile.js';
import { preferredSpeed } from './channelSpeed.js';
import { applyNightMode } from './nightMode.js';
import { keyName, learnKey, onKeyAction, setKeyAction } from './keymap.js';

export const KEY_ACTIONS = [
    'TTX_ADD_BOOKMARK', 'TTX_BOOKMARKS_MENU', 'TTX_UNDO_JUMP', 'TTX_RESTART', 'TTX_TOGGLE_LOOP',
    'TTX_UNFINISHED_MENU', 'TTX_SLEEP_MENU', 'TTX_ZOOM_MENU', 'TT_SPEED_SETTINGS_SHOW',
    'TTX_PROFILE_MENU', 'TTX_TOGGLE_NIGHT', 'SCREEN_OFF', 'SHARE', 'TTX_MENU',
    'TTX_PIP_MENU', 'TTX_PIP_CORNER_NEXT', 'TTX_PIP_SIZE_NEXT', 'TTX_PIP_CLOSE'
];

const actionLabel = (action) => action ? t(`extras.keys.actions.${action}`) : t('extras.keys.none');

onKeyAction((action) => resolveCommand({ customAction: { action } }));

function profileMenu(update, selected) {
    const current = onWatchPage() ? currentVideo() : null;
    if (!current || !current.channelId) return savedProfilesMenu(update);
    const fields = Object.keys(PROFILE_FIELDS);
    const items = [submenu(t('extras.profile.speed'), 'TT_SPEED_SETTINGS_SHOW', `${preferredSpeed()}x`, 'SLOW_MOTION_VIDEO')];
    fields.forEach((field) => items.push(submenu(t(`extras.profile.fields.${field}`), `TTX_PROFILE_FIELD_${field}`,
        fieldLabel(field, profileValue(current.channelId, field)), 'SETTINGS')));
    items.push(submenu(t('extras.profile.saved'), 'TTX_PROFILES_MENU', String(Object.keys(configRead('channelProfiles')).length), 'SETTINGS'));
    show(t('extras.profile.title'), current.channelName, items, 'ttx-profile', update, selected);
}

function savedProfilesMenu(update) {
    const all = configRead('channelProfiles');
    const items = Object.keys(all).map((id) => button(all[id].name || id, 'TTX_FORGET_PROFILE', id, {
        subtitle: Object.keys(PROFILE_FIELDS).filter((field) => all[id][field])
            .map((field) => `${t(`extras.profile.fields.${field}`)} : ${fieldLabel(field, all[id][field])}`).join(', '),
        icon: 'REMOVE'
    }));
    if (!items.length) {
        if (!update) return showToast(t('extras.profile.title'), t('extras.needVideo'));
        items.push(button(t('extras.profile.empty'), 'TTX_NOTHING', undefined, { close: true }));
    }
    show(t('extras.profile.saved'), t('extras.select.forget'), items, 'ttx-profiles', update);
}

function fieldMenu(field) {
    const channelId = currentVideo().channelId;
    choiceMenu(t(`extras.profile.fields.${field}`), field === 'volume' ? t('extras.profile.volumeHint') : '',
        PROFILE_FIELDS[field], profileValue(channelId, field), (choice) => fieldLabel(field, choice),
        `TTX_PROFILE_SET_${field}`, `ttx-profile-${field}`, 'SETTINGS');
}

function nightMenu(update, selected) {
    const item = (key, title, subtitle, action) => button(title, action, undefined, { subtitle, icon: 'SETTINGS', state: checkState(configRead(key)) });
    show(t('extras.night.title'), '', [
        item('nightMode', t('extras.night.enable'), t('extras.night.enableHint'), 'TTX_NIGHT_ENABLE'),
        item('nightModeBoost', t('extras.night.boost'), t('extras.night.boostHint'), 'TTX_TOGGLE_BOOST')
    ], 'ttx-night', update, selected);
}

function toggleNight(key) {
    configWrite(key, !configRead(key));
    applyNightMode();
}

function keysMenu(update) {
    const assigned = configRead('keyActions');
    const items = [button(t('extras.keys.assign'), 'TTX_KEY_LEARN', undefined, { icon: 'ADD' })];
    Object.keys(assigned).forEach((code) => items.push(
        button(`${keyName(Number(code))} : ${actionLabel(assigned[code])}`, 'TTX_KEY_FORGET', code, { subtitle: t('extras.select.remove'), icon: 'REMOVE' })
    ));
    show(t('extras.keys.title'), t('extras.keys.hint'), items, 'ttx-keys', update);
}

let pendingKey = null;

export const toolActions = {
    TTX_PROFILE_MENU: () => profileMenu(false),
    TTX_PROFILES_MENU: () => savedProfilesMenu(false),
    TTX_FORGET_PROFILE: (id) => { forgetProfile(id); savedProfilesMenu(true); },
    TTX_NIGHT_MENU: () => nightMenu(false),
    TTX_NIGHT_ENABLE: () => { toggleNight('nightMode'); nightMenu(true, 0); },
    // Pour une touche assignée : aucun menu n'est ouvert.
    TTX_TOGGLE_NIGHT: () => {
        toggleNight('nightMode');
        showToast(t('extras.night.title'), t(configRead('nightMode') ? 'extras.on' : 'extras.off'));
    },
    TTX_TOGGLE_BOOST: () => { toggleNight('nightModeBoost'); nightMenu(true, 1); },
    TTX_KEYS_MENU: () => keysMenu(false),
    TTX_KEY_LEARN: () => learnKey((code) => {
        pendingKey = code;
        choiceMenu(keyName(code), '', KEY_ACTIONS, configRead('keyActions')[code], actionLabel, 'TTX_KEY_SET', 'ttx-key-action', 'SETTINGS');
    }),
    TTX_KEY_SET: (action) => {
        if (pendingKey === null) return;
        setKeyAction(pendingKey, action);
        pendingKey = null;
        keysMenu(true);
    },
    TTX_KEY_FORGET: (code) => { setKeyAction(code, null); keysMenu(true); }
};

Object.keys(PROFILE_FIELDS).forEach((field, i) => {
    toolActions[`TTX_PROFILE_FIELD_${field}`] = () => fieldMenu(field);
    toolActions[`TTX_PROFILE_SET_${field}`] = (choice) => { setProfileValue(field, choice); profileMenu(true, i + 1); };
});
