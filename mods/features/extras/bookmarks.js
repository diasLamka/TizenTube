// Marque-pages personnels, visibles sur la barre de lecture.
import { t } from 'i18next';
import { configRead, configWrite } from '../../config.js';
import { showToast } from '../../ui/ytUI.js';
import { controlsVisible, currentVideo, formatDuration, onWatchPage } from './player.js';

const MAX_VIDEOS = 100;

export function bookmarksFor(videoId) {
    const entry = videoId && configRead('bookmarks')[videoId];
    return entry ? entry.times : [];
}

export function addBookmark() {
    const video = document.querySelector('video');
    const current = currentVideo();
    if (!video || !onWatchPage() || !current.id || current.isLive) return showToast(t('extras.bookmarks.title'), t('extras.needVideo'));
    const time = Math.floor(video.currentTime);
    const all = configRead('bookmarks');
    const entry = all[current.id] || { times: [] };
    if (!entry.times.some((other) => Math.abs(other - time) < 3)) {
        entry.times = entry.times.concat(time).sort((a, b) => a - b);
    }
    Object.assign(entry, { title: current.title, channel: current.channelName, at: Date.now() });
    all[current.id] = entry;
    Object.keys(all).sort((a, b) => all[b].at - all[a].at).slice(MAX_VIDEOS).forEach((id) => delete all[id]);
    configWrite('bookmarks', all);
    showToast(t('extras.bookmarks.title'), t('extras.bookmarks.added', { time: formatDuration(time) }));
}

export function removeBookmark(videoId, time) {
    const all = configRead('bookmarks');
    if (!all[videoId]) return;
    all[videoId].times = all[videoId].times.filter((other) => other !== time);
    if (!all[videoId].times.length) delete all[videoId];
    configWrite('bookmarks', all);
}

let layer = null;
let drawn = '';

// Les repères sont posés par-dessus la barre : YouTube reconstruit la sienne à sa guise.
function draw() {
    const video = document.querySelector('video');
    const times = onWatchPage() && video && video.duration ? bookmarksFor(currentVideo().id) : [];
    const slider = times.length && controlsVisible() && document.querySelector('ytlr-progress-bar [idomkey="slider"]');
    const rect = slider ? slider.getBoundingClientRect() : null;
    const key = rect && rect.width ? [rect.left, rect.top, rect.width, rect.height, video.duration, times.join()].join(' ') : '';
    if (key === drawn) return;
    drawn = key;
    if (!layer) {
        layer = document.createElement('div');
        layer.id = 'ttx-bookmarks';
        document.body.appendChild(layer);
    }
    while (layer.firstChild) layer.removeChild(layer.firstChild);
    if (!key) return;
    times.forEach((time) => {
        if (time > video.duration) return;
        const mark = document.createElement('div');
        const left = rect.left + rect.width * time / video.duration;
        mark.setAttribute('style', `position:fixed;left:${left - 3}px;top:${rect.top + rect.height / 2 - 11}px;width:6px;height:22px;border-radius:3px;background:#fff;box-shadow:0 0 4px #000;z-index:9998;pointer-events:none;`);
        layer.appendChild(mark);
    });
}

setInterval(draw, 250);
new MutationObserver(() => window.requestAnimationFrame(draw))
    .observe(document.body, { subtree: true, attributes: true, attributeFilter: ['hybridnavfocusable'] });
