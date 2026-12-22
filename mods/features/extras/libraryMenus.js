// Menus des marque-pages, de la liste « à finir », du temps disponible et des groupes de chaînes.
import { showChapterList } from './chapters.js';
import { t } from 'i18next';
import resolveCommand from '../../resolveCommand.js';
import { showToast } from '../../ui/ytUI.js';
import { openKeyboard } from '../../ui/keyboard.js';
import { back, button, checkState, choiceMenu, show, submenu } from './menuKit.js';
import { currentVideo, formatDuration, onWatchPage, seekTo } from './player.js';
import { addBookmark, bookmarksFor, removeBookmark } from './bookmarks.js';
import { forgetUnfinished, unfinishedList } from './unfinished.js';
import { DURATION_CHOICES, activeGroup, addToGroup, createGroup, deleteGroup, groups, maxMinutes, removeFromGroup, setActiveGroup, setMaxMinutes } from './feedFilters.js';

export const durationLabel = (minutes) => minutes ? t('extras.time.upTo', { count: minutes }) : t('extras.time.all');

function reloadList() {
    // Sur la page de lecture, les listes suivantes seront filtrées d'elles-mêmes : inutile de la recharger.
    if (onWatchPage()) return;
    resolveCommand({ signalAction: { signal: 'SOFT_RELOAD_PAGE' } });
}

function bookmarksMenu(update) {
    const videoId = onWatchPage() ? currentVideo().id : null;
    if (!videoId) return showToast(t('extras.bookmarks.title'), t('extras.needVideo'));
    const times = bookmarksFor(videoId);
    const items = [button(t('extras.bookmarks.add'), 'TTX_ADD_BOOKMARK', undefined, { close: true, icon: 'ADD' })];
    times.forEach((time) => items.push(button(t('extras.bookmarks.goTo', { time: formatDuration(time) }), 'TTX_GO_TO', time, { close: true, icon: 'SKIP_NEXT' })));
    if (times.length) items.push(submenu(t('extras.bookmarks.remove'), 'TTX_BOOKMARKS_REMOVE_MENU', undefined, 'REMOVE'));
    show(t('extras.bookmarks.title'), '', items, 'ttx-bookmarks', update);
}

function removeMenu(update) {
    const videoId = currentVideo().id;
    show(t('extras.bookmarks.remove'), '', bookmarksFor(videoId).map((time) =>
        button(formatDuration(time), 'TTX_REMOVE_BOOKMARK', { videoId, time }, { subtitle: t('extras.select.remove'), icon: 'REMOVE' })
    ).concat(button(t('common.back'), 'TTX_BOOKMARKS_MENU', undefined, { close: true, icon: 'CHEVRON_RIGHT' })), 'ttx-bookmarks-remove', update);
}

function unfinishedMenu(update, forget) {
    const list = unfinishedList();
    if (!list.length && !update) return showToast(t('extras.unfinished.title'), t('extras.unfinished.empty'));
    const items = list.map((video) => button(video.title || video.id, forget ? 'TTX_FORGET_UNFINISHED' : 'TTX_RESUME', video.id, {
        subtitle: forget ? t('extras.select.remove') : t('extras.unfinished.left', { channel: video.channel, time: formatDuration(video.duration - video.position) }),
        icon: forget ? 'REMOVE' : 'SKIP_NEXT',
        close: !forget
    }));
    if (!forget && list.length) items.push(submenu(t('extras.unfinished.remove'), 'TTX_UNFINISHED_REMOVE_MENU', undefined, 'REMOVE'));
    if (!items.length) items.push(button(t('extras.unfinished.empty'), 'TTX_NOTHING', undefined, { close: true }));
    show(forget ? t('extras.unfinished.remove') : t('extras.unfinished.title'), '', items, forget ? 'ttx-unfinished-remove' : 'ttx-unfinished', update);
}

function groupsMenu(update) {
    const items = groups().map((group, index) => submenu(group.name, 'TTX_GROUP_MENU',
        t('extras.groups.count', { count: group.channels.length }), group.name === activeGroup() ? 'CHECK_BOX' : 'EYE_OFF', index));
    items.push(button(t('extras.groups.create'), 'TTX_GROUP_CREATE', undefined, { icon: 'ADD' }));
    if (activeGroup()) items.push(button(t('extras.groups.showAll'), 'TTX_GROUP_SHOW', -1, { close: true, icon: 'REMOVE' }));
    show(t('extras.groups.title'), t('extras.groups.hint'), items, 'ttx-groups', update);
}

function groupMenu(index, update) {
    const group = groups()[index];
    if (!group) return;
    const items = [button(t('extras.groups.show'), 'TTX_GROUP_SHOW', index, { close: true, icon: 'SKIP_NEXT', state: checkState(group.name === activeGroup()) })];
    const current = onWatchPage() ? currentVideo() : null;
    if (current && current.channelId) {
        items.push(button(t('extras.groups.addCurrent', { name: current.channelName }), 'TTX_GROUP_ADD_CURRENT', index, { icon: 'ADD' }));
    }
    group.channels.forEach((channel, position) => items.push(
        button(channel.name || channel.id, 'TTX_GROUP_REMOVE', { index, position }, { subtitle: t('extras.select.remove'), icon: 'REMOVE' })
    ));
    items.push(button(t('extras.groups.delete'), 'TTX_GROUP_DELETE', index, { close: true, icon: 'REMOVE' }));
    show(group.name, '', items, 'ttx-group', update);
}

// Appui long sur une vidéo : choisir le groupe qui recevra sa chaîne.
function pickGroup(channel) {
    const items = groups().map((group, index) =>
        button(group.name, 'TTX_GROUP_ADD', { index, channel }, { close: true, icon: 'ADD' }));
    items.push(button(t('extras.groups.create'), 'TTX_GROUP_CREATE', channel, { close: true, icon: 'ADD' }));
    items.push({ ...button(t('extras.keyboard.cancel'), 'TTX_NOTHING', undefined, { close: true }) });
    show(t('extras.groups.addChannel'), channel.name, items, 'ttx-group-pick', false);
}

function added(index, channel) {
    addToGroup(index, channel);
    showToast(groups()[index].name, t('extras.groups.added', { name: channel.name }));
}

export const libraryActions = {
    TTX_NOTHING: () => { },
    TTX_ADD_BOOKMARK: () => addBookmark(),
    TTX_BOOKMARKS_MENU: () => bookmarksMenu(false),
    TTX_BOOKMARKS_REMOVE_MENU: () => removeMenu(false),
    TTX_REMOVE_BOOKMARK: ({ videoId, time }) => { removeBookmark(videoId, time); removeMenu(true); },
    TTX_GO_TO: (time) => seekTo(Number(time)),
    TTX_CHAPTER_LIST: (videoId) => showChapterList(videoId),
    TTX_UNFINISHED_MENU: () => unfinishedMenu(false),
    TTX_UNFINISHED_REMOVE_MENU: () => unfinishedMenu(false, true),
    TTX_FORGET_UNFINISHED: (id) => { forgetUnfinished(id); unfinishedMenu(true, true); },
    TTX_RESUME: (id) => {
        const video = unfinishedList().filter((other) => other.id === id)[0];
        if (video) resolveCommand({ watchEndpoint: { videoId: id, startTimeSeconds: video.position } });
    },
    TTX_TIME_MENU: () => choiceMenu(t('extras.time.title'), t('extras.time.hint'), DURATION_CHOICES, maxMinutes(), durationLabel, 'TTX_SET_TIME', 'ttx-time'),
    TTX_SET_TIME: (minutes) => {
        setMaxMinutes(Number(minutes));
        reloadList();
        showToast(t('extras.time.title'), durationLabel(Number(minutes)));
    },
    TTX_GROUPS_MENU: () => groupsMenu(false),
    TTX_GROUP_MENU: (index) => groupMenu(index, false),
    TTX_GROUP_CREATE: (channel) => openKeyboard(t('extras.groups.create'), (name) => {
        if (!createGroup(name)) return;
        if (channel) added(groups().length - 1, channel);
        else groupsMenu(true);
    }),
    TTX_GROUP_PICK: (channel) => pickGroup(channel),
    TTX_GROUP_ADD: ({ index, channel }) => added(index, channel),
    TTX_GROUP_ADD_CURRENT: (index) => {
        const current = currentVideo();
        addToGroup(index, { id: current.channelId, name: current.channelName });
        groupMenu(index, true);
    },
    TTX_GROUP_REMOVE: ({ index, position }) => { removeFromGroup(index, position); groupMenu(index, true); },
    TTX_GROUP_DELETE: (index) => { deleteGroup(index); groupsMenu(true); },
    TTX_GROUP_SHOW: (index) => {
        const group = groups()[index];
        setActiveGroup(group ? group.name : null);
        resolveCommand(back);
        if (group) resolveCommand({ browseEndpoint: { browseId: 'FEsubscriptions' } });
        setTimeout(reloadList, 600);
        showToast(t('extras.groups.title'), group ? group.name : t('extras.groups.showAll'));
    }
};
