// Lecture : répétition, retour au début, enchaînement automatique, sauts gauche/droite.
import { t } from 'i18next';
import { configRead } from '../../config.js';
import { showToast } from '../../ui/ytUI.js';
import { currentVideo, getPlayer, onWatchPage } from './player.js';

export const SEEK_CHOICES = ['default', 5, 10, 30, 60];

export const seekLabel = (choice) => choice === 'default' ? t('extras.playback.seekDefault') : t('extras.playback.seconds', { count: choice });

// La répétition vaut pour la vidéo choisie seulement.
let loopedId = null;
let heldId = null;

export function isLooping() {
    return loopedId !== null && loopedId === currentVideo().id;
}

export function toggleLoop() {
    loopedId = isLooping() ? null : currentVideo().id;
    showToast(t('extras.playback.loop'), t(loopedId ? 'extras.playback.loopOn' : 'extras.off'));
}

function seekTo(seconds) {
    const player = getPlayer();
    if (player && player.seekTo) player.seekTo(seconds, true);
    else {
        const video = document.querySelector('video');
        if (video) video.currentTime = seconds;
    }
}

export function restartVideo() {
    seekTo(0);
    const player = getPlayer();
    if (player && player.playVideo) player.playVideo();
}

// Répétition, ou pause juste avant la fin pour que la suivante ne s'enchaîne pas.
function watchEnd(event) {
    const video = event.target;
    if (!onWatchPage() || !video || !isFinite(video.duration) || video.duration <= 0) return;
    const left = video.duration - video.currentTime;
    if (left > 10) {
        heldId = null;
        return;
    }
    if (event.type !== 'ended' && left > Math.max(0.6, video.playbackRate * 0.6)) return;
    const current = currentVideo();
    if (current.isLive) return;
    if (isLooping()) return restartVideo();
    // Une seule pause par fin de vidéo : relancer la lecture laisse passer à la suite.
    if (configRead('disableAutoplay') && current.id !== heldId) {
        heldId = current.id;
        const player = getPlayer();
        if (player && player.pauseVideo) player.pauseVideo();
        video.pause();
    }
}

document.addEventListener('timeupdate', watchEnd, true);
document.addEventListener('ended', watchEnd, true);

let badge = null;
let badgeTimer = null;
let total = 0;

function showJump(delta) {
    if (!badge) {
        badge = document.createElement('div');
        badge.id = 'ttx-jump';
        badge.setAttribute('style', 'position:fixed;top:44%;width:9em;margin-left:-4.5em;padding:0.4em 0;border-radius:2em;background:rgba(0,0,0,0.7);color:#fff;font:2.4vw Roboto,sans-serif;text-align:center;z-index:9999;pointer-events:none;');
        document.body.appendChild(badge);
    }
    total = badge.style.display === 'block' && (total < 0) === (delta < 0) ? total + delta : delta;
    badge.style.left = delta < 0 ? '25%' : '75%';
    badge.textContent = `${total > 0 ? '+' : '−'}${Math.abs(total)} s`;
    badge.style.display = 'block';
    clearTimeout(badgeTimer);
    badgeTimer = setTimeout(() => { badge.style.display = 'none'; }, 900);
}

// Seulement quand la vidéo est seule à l'écran : avec les commandes ou un menu, les flèches y naviguent.
function videoAlone() {
    if (!onWatchPage() || document.querySelector('.ttx-keyboard')) return false;
    const watch = document.querySelector('ytlr-watch-default');
    return !!watch && watch.getAttribute('hybridnavfocusable') === 'true';
}

const captured = {};

function onArrow(event) {
    const code = event.keyCode;
    if (code !== 37 && code !== 39) return;
    if (event.type === 'keydown') {
        const step = configRead('seekStep');
        const video = document.querySelector('video');
        captured[code] = step !== 'default' && videoAlone() && !!video && isFinite(video.duration);
        if (captured[code]) {
            const delta = code === 39 ? Number(step) : -Number(step);
            seekTo(Math.max(0, Math.min(video.duration - 1, video.currentTime + delta)));
            showJump(delta);
        }
    }
    if (!captured[code]) return;
    if (event.type === 'keyup') captured[code] = false;
    event.preventDefault();
    event.stopImmediatePropagation();
}

['keydown', 'keypress', 'keyup'].forEach((type) => window.addEventListener(type, onArrow, true));
