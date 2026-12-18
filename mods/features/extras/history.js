// Historique local (sur la box) : vidéos regardées plus de 30 s, recherches récentes et chapitres des commentaires.
import { configRead, configWrite } from '../../config.js';
import { currentVideo, onWatchPage } from './player.js';
import { pushRecent, queryFromHash } from './lists.js';

const MAX_HISTORY = 200;
const MAX_SEARCHES = 30;
const MIN_WATCHED = 30;

export const historyList = () => configRead('watchHistory');
export const clearHistory = () => configWrite('watchHistory', []);
export const recentSearches = () => configRead('recentSearches');
export const clearSearches = () => configWrite('recentSearches', []);

let recordedId = null;

document.addEventListener('timeupdate', (event) => {
    const video = event.target;
    if (!onWatchPage() || !video || video.currentTime < MIN_WATCHED) return;
    const current = currentVideo();
    // Sans l'identifiant de chaîne, la réponse du lecteur décrit encore la vidéo précédente.
    if (!current.id || !current.channelId || current.id === recordedId) return;
    recordedId = current.id;
    configWrite('watchHistory', pushRecent(historyList(), {
        id: current.id, title: current.title, channel: current.channelName, at: Date.now()
    }, 'id', MAX_HISTORY));
}, true);

export function rememberSearch(query) {
    if (!query) return;
    configWrite('recentSearches', pushRecent(recentSearches(), { query, at: Date.now() }, 'query', MAX_SEARCHES));
}

function onHash() {
    rememberSearch(queryFromHash(location.hash));
}

window.addEventListener('hashchange', onHash);
onHash();
