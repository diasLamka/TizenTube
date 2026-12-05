// Liste « à finir » : les vidéos quittées en cours de route.
import { configRead, configWrite } from '../../config.js';
import { currentVideo, onWatchPage } from './player.js';

const MIN_DURATION = 180;
const MIN_POSITION = 60;
const DONE = 0.92;
const MAX_VIDEOS = 40;
const EVERY_MS = 10000;

export function unfinishedList() {
    const all = configRead('unfinished');
    return Object.keys(all).map((id) => Object.assign({ id }, all[id])).sort((a, b) => b.at - a.at);
}

export function forgetUnfinished(id) {
    const all = configRead('unfinished');
    if (!all[id]) return;
    delete all[id];
    configWrite('unfinished', all);
}

let savedAt = 0;
let savedId = null;

function record(video, force) {
    if (!onWatchPage() || !isFinite(video.duration) || video.duration < MIN_DURATION) return;
    const current = currentVideo();
    // Sans l'identifiant de chaîne, la réponse du lecteur décrit encore la vidéo précédente.
    if (!current.id || !current.channelId || current.isLive) return;
    if (!force && current.id === savedId && Date.now() - savedAt < EVERY_MS) return;
    savedId = current.id;
    savedAt = Date.now();
    if (video.currentTime > video.duration * DONE) return forgetUnfinished(current.id);
    if (video.currentTime < MIN_POSITION) return;
    const all = configRead('unfinished');
    all[current.id] = {
        title: current.title, channel: current.channelName,
        position: Math.floor(video.currentTime), duration: Math.floor(video.duration), at: Date.now()
    };
    Object.keys(all).sort((a, b) => all[b].at - all[a].at).slice(MAX_VIDEOS).forEach((id) => delete all[id]);
    configWrite('unfinished', all);
}

document.addEventListener('timeupdate', (event) => record(event.target, false), true);
document.addEventListener('pause', (event) => record(event.target, true), true);
