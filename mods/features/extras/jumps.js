// Annuler le dernier saut, et reculer un peu après une longue pause.
import { t } from 'i18next';
import { configRead } from '../../config.js';
import { showToast } from '../../ui/ytUI.js';
import { currentVideo, formatDuration, onWatchPage, seekTo } from './player.js';

export const REWIND_CHOICES = [0, 5, 10, 30];
export const rewindLabel = (choice) => choice ? t('extras.playback.seconds', { count: choice }) : t('extras.off');

const LONG_PAUSE_MS = 60 * 1000;
// Des sauts rapprochés ne comptent que pour un : on revient au point de départ du premier.
const GROUP_MS = 3000;

let tracked = { id: null, time: 0 };
let undo = null;
let pause = null;
let ignoreUntil = 0;

function ownSeek(seconds) {
    ignoreUntil = Date.now() + 1500;
    seekTo(seconds);
}

document.addEventListener('timeupdate', (event) => {
    const video = event.target;
    if (!onWatchPage() || video.seeking) return;
    tracked = { id: currentVideo().id, time: video.currentTime };
}, true);

document.addEventListener('seeking', (event) => {
    const video = event.target;
    if (!onWatchPage()) return;
    const id = currentVideo().id;
    if (id !== tracked.id) return;
    const from = tracked.time;
    tracked.time = video.currentTime;
    const now = Date.now();
    // Au tout début, le saut vient de la reprise de lecture de YouTube.
    if (now < ignoreUntil || from < 2 || Math.abs(video.currentTime - from) < 3) return;
    if (!undo || undo.id !== id || now - undo.at > GROUP_MS) undo = { id, from };
    undo.at = now;
}, true);

// Revenir dans un passage que SponsorBlock a sauté : il ne doit pas le sauter de nouveau.
function keepSegment(time) {
    const handler = window.sponsorblock;
    if (!handler || !handler.segments) return;
    handler.segments = handler.segments.filter((s) => !(time > s.segment[0] - 2 && time < s.segment[1]));
}

export function undoJump() {
    const video = document.querySelector('video');
    if (!video || !undo || undo.id !== currentVideo().id) return showToast(t('extras.jumps.undo'), t('extras.jumps.nothing'));
    const target = undo.from;
    keepSegment(target);
    // Annuler une seconde fois refait le saut.
    undo = { id: undo.id, from: video.currentTime, at: 0 };
    ownSeek(target);
    showToast(t('extras.jumps.undo'), t('extras.jumps.back', { time: formatDuration(target) }));
}

document.addEventListener('pause', (event) => {
    if (onWatchPage()) pause = { id: currentVideo().id, time: event.target.currentTime, when: Date.now() };
}, true);

document.addEventListener('playing', (event) => {
    const last = pause;
    pause = null;
    const seconds = configRead('rewindAfterPause');
    if (!last || !seconds || !onWatchPage() || Date.now() - last.when < LONG_PAUSE_MS) return;
    const current = currentVideo();
    if (current.id !== last.id || current.isLive || Math.abs(event.target.currentTime - last.time) > 2) return;
    ownSeek(Math.max(0, last.time - seconds));
}, true);
