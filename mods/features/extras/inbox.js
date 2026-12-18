// « Boîte de réception » des abonnements : on marque ce qu'on a vu, le reste reste en haut.
import { configRead, configWrite } from '../../config.js';
import { markSeen, unseenOnly } from './lists.js';

const MAX_SEEN = 3000;
// Les identifiants affichés dans la dernière liste d'abonnements analysée.
let lastIds = [];

export const inboxOn = () => !!configRead('subsInbox');
export const onSubscriptionsPage = (hash = location.hash) => /subscriptions/i.test(hash);

const idOf = (item) => (item && item.tileRenderer && item.tileRenderer.contentId) ||
    (item && item.lockupViewModel && item.lockupViewModel.contentId) || null;

// Appelée sur chaque liste d'abonnements : retient les vidéos et retire celles déjà vues.
export function inboxFilter(items) {
    if (!Array.isArray(items) || !onSubscriptionsPage()) return items;
    const ids = items.map(idOf).filter(Boolean);
    lastIds = lastIds.concat(ids.filter((id) => lastIds.indexOf(id) === -1)).slice(-400);
    return inboxOn() ? unseenOnly(items, idOf, configRead('seenVideos')) : items;
}

export function seenCount() {
    return Object.keys(configRead('seenVideos')).length;
}

export function markAllSeen() {
    const count = lastIds.length;
    configWrite('seenVideos', markSeen(configRead('seenVideos'), lastIds, Date.now(), MAX_SEEN));
    lastIds = [];
    return count;
}

export function resetSeen() {
    configWrite('seenVideos', {});
}
