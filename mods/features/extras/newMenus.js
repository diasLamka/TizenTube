// Historique local, recherches récentes, boîte de réception des abonnements, reprise rapide, chapitres des commentaires.
import { t } from 'i18next';
import resolveCommand from '../../resolveCommand.js';
import { showToast } from '../../ui/ytUI.js';
import { button, checkState, show, submenu } from './menuKit.js';
import { currentVideo, formatDuration, onWatchPage } from './player.js';
import { clearHistory, clearSearches, historyList, recentSearches } from './history.js';
import { inboxOn, markAllSeen, resetSeen, seenCount } from './inbox.js';
import { unfinishedList } from './unfinished.js';
import { chaptersOf } from './commentLinks.js';
import { configRead, configWrite } from '../../config.js';

function play(id, position) {
    const watchEndpoint = { videoId: id };
    if (position > 0) watchEndpoint.startTimeSeconds = position;
    resolveCommand({ watchEndpoint });
}

const when = (time) => new Date(time).toLocaleString(undefined, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

function historyMenu(update) {
    const list = historyList().slice(0, 50);
    if (!list.length) return showToast(t('extras.history.title'), t('extras.history.empty'));
    const items = list.map((video) => button(video.title || video.id, 'TTX_HISTORY_PLAY', video.id, {
        close: true, subtitle: `${video.channel || ''} · ${when(video.at)}`, icon: 'SKIP_NEXT'
    }));
    items.push(button(t('extras.history.clear'), 'TTX_HISTORY_CLEAR', undefined, { close: true, icon: 'REMOVE' }));
    show(t('extras.history.title'), t('extras.history.hint'), items, 'ttx-history', update);
}

function searchesMenu(update) {
    const list = recentSearches();
    if (!list.length) return showToast(t('extras.searches.title'), t('extras.searches.empty'));
    const items = list.map((entry) => button(entry.query, 'TTX_SEARCH_RUN', entry.query, { close: true, icon: 'SEARCH' }));
    items.push(button(t('extras.searches.clear'), 'TTX_SEARCHES_CLEAR', undefined, { close: true, icon: 'REMOVE' }));
    show(t('extras.searches.title'), '', items, 'ttx-searches', update);
}

function inboxMenu(update) {
    show(t('extras.inbox.title'), t('extras.inbox.hint'), [
        button(t('extras.inbox.toggle'), 'TTX_INBOX_TOGGLE', undefined, { icon: 'SETTINGS', state: checkState(inboxOn()) }),
        button(t('extras.inbox.markAll'), 'TTX_INBOX_MARK', undefined, { close: true, icon: 'CHECK' }),
        button(t('extras.inbox.reset'), 'TTX_INBOX_RESET', undefined, { subtitle: t('extras.inbox.seen', { count: seenCount() }), icon: 'REMOVE' })
    ], 'ttx-inbox', update);
}

function chaptersMenu() {
    const id = onWatchPage() ? currentVideo().id : null;
    const chapters = id ? chaptersOf(id) : [];
    if (!chapters.length) return showToast(t('extras.chapters.title'), t(id ? 'extras.chapters.none' : 'extras.needVideo'));
    show(t('extras.chapters.title'), t('extras.chapters.hint'), chapters.map((chapter) =>
        button(chapter.label, 'TTX_GO_TO', chapter.seconds, { close: true, subtitle: formatDuration(chapter.seconds), icon: 'SKIP_NEXT' })
    ), 'ttx-chapters', false);
}

export function resumeLast() {
    const last = unfinishedList()[0];
    if (!last) return showToast(t('extras.resume.title'), t('extras.resume.none'));
    play(last.id, last.position);
}

export const newActions = {
    TTX_HISTORY_MENU: () => historyMenu(false),
    TTX_HISTORY_PLAY: (id) => play(id, 0),
    TTX_HISTORY_CLEAR: () => clearHistory(),
    TTX_SEARCHES_MENU: () => searchesMenu(false),
    TTX_SEARCH_RUN: (query) => resolveCommand({ searchEndpoint: { query } }),
    TTX_SEARCHES_CLEAR: () => clearSearches(),
    TTX_INBOX_MENU: () => inboxMenu(false),
    TTX_INBOX_TOGGLE: () => { configWrite('subsInbox', !configRead('subsInbox')); inboxMenu(true); },
    TTX_INBOX_MARK: () => {
        const count = markAllSeen();
        showToast(t('extras.inbox.title'), t('extras.inbox.marked', { count }));
        resolveCommand({ signalAction: { signal: 'SOFT_RELOAD_PAGE' } });
    },
    TTX_INBOX_RESET: () => { resetSeen(); inboxMenu(true); },
    TTX_RESUME_LAST: () => resumeLast(),
    TTX_CHAPTERS_MENU: () => chaptersMenu()
};

// Entrées des menus : [titre, action, sous-titre, icône]
export function newEntries() {
    const last = unfinishedList()[0];
    return [
        [t('extras.resume.title'), 'TTX_RESUME_LAST', last ? (last.title || last.id) : t('extras.resume.none'), 'SKIP_NEXT'],
        [t('extras.history.title'), 'TTX_HISTORY_MENU', String(historyList().length), 'TIMER'],
        [t('extras.searches.title'), 'TTX_SEARCHES_MENU', String(recentSearches().length), 'SEARCH'],
        [t('extras.inbox.title'), 'TTX_INBOX_MENU', t(inboxOn() ? 'extras.on' : 'extras.off'), 'SUBSCRIPTIONS'],
        [t('extras.chapters.title'), 'TTX_CHAPTERS_MENU', undefined, 'SKIP_NEXT']
    ].map(([title, action, subtitle, icon]) => ({ action, item: submenu(title, action, subtitle, icon) }));
}
