// Temps regardé par chaîne, gardé sur la box : sert au classement de l'accueil et à l'écran des statistiques.
import { configRead, configWrite } from '../../config.js';
import { currentVideo, onWatchPage } from './player.js';
import { itemInfo, normalize } from './blocklist.js';
import { rankItems } from './ranking.js';

const MAX_CHANNELS = 200;
const SAVE_EVERY_MS = 30000;
const MAX_STEP_MS = 2500;

let pending = 0;
let savedAt = Date.now();
let lastTick = 0;

const stats = () => configRead('watchStats');

function save() {
    const channels = stats();
    const ids = Object.keys(channels);
    if (ids.length > MAX_CHANNELS) {
        ids.sort((a, b) => channels[b].seconds - channels[a].seconds).slice(MAX_CHANNELS).forEach((id) => delete channels[id]);
    }
    configWrite('watchStats', channels);
    pending = 0;
    savedAt = Date.now();
}

export function addWatchTime(channelId, name, seconds) {
    if (!channelId || !(seconds > 0)) return;
    const channels = stats();
    const entry = channels[channelId] || { name: name || '', seconds: 0 };
    entry.seconds += seconds;
    if (name) entry.name = name;
    channels[channelId] = entry;
    pending += seconds;
    if (Date.now() - savedAt >= SAVE_EVERY_MS) save();
}

export function topChannels(count) {
    const channels = stats();
    return Object.keys(channels)
        .map((id) => ({ id, name: channels[id].name || id, seconds: channels[id].seconds }))
        .sort((a, b) => b.seconds - a.seconds)
        .slice(0, count);
}

export function totalSeconds() {
    const channels = stats();
    return Object.keys(channels).reduce((sum, id) => sum + channels[id].seconds, 0);
}

export function resetStats() {
    configWrite('watchStats', {});
    pending = 0;
}

export function secondsForChannel(channel) {
    if (!channel) return 0;
    const channels = stats();
    if (channel.id && channels[channel.id]) return channels[channel.id].seconds;
    const wanted = normalize(channel.name);
    if (!wanted) return 0;
    const id = Object.keys(channels).filter((key) => normalize(channels[key].name) === wanted)[0];
    return id ? channels[id].seconds : 0;
}

// Pages où l'ordre a un sens (abonnements, historique, recherche, playlists, chaînes) : on n'y touche pas.
const KEEP_ORDER = /(\/search|\/watch|subscriptions|history|library|playlist|channel|\bUC[\w-]{10,}|\bVL)/i;

export function rankShelf(items, page = location.hash) {
    if (!configRead('enableHomeRanking') || KEEP_ORDER.test(page || '')) return items;
    if (!totalSeconds()) return items;
    return rankItems(items, (item) => {
        const info = itemInfo(item);
        return info ? secondsForChannel(info.channel) : 0;
    });
}

// Pendant la lecture, une mesure à chaque événement de lecture : le temps réel écoulé, jamais plus de 2,5 s d'un coup.
document.addEventListener('timeupdate', (event) => {
    const now = Date.now();
    const elapsed = now - lastTick;
    lastTick = now;
    const video = event.target;
    if (!video || video.paused || !onWatchPage() || elapsed <= 0 || elapsed > MAX_STEP_MS) return;
    const current = currentVideo();
    if (current.channelId && !current.isLive) addWatchTime(current.channelId, current.channelName, elapsed / 1000);
}, true);

document.addEventListener('pause', () => { if (pending > 0) save(); }, true);
