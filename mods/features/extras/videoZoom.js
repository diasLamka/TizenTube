import { t } from 'i18next';
import { currentVideo, onWatchPage } from './player.js';

export const ZOOM_CHOICES = ['off', 'auto', 1.1, 1.2, 1.33, 1.5];

// Le zoom vaut pour la vidéo en cours : il retombe à zéro à la suivante.
const state = { level: 'off', videoId: null };

export function zoomChoiceLabel(choice) {
    if (choice === 'off') return t('extras.off');
    if (choice === 'auto') return t('extras.zoom.auto');
    return `${Math.round(choice * 100)} %`;
}

export function zoomSelection() {
    return state.videoId === currentVideo().id ? state.level : 'off';
}

function factorFor(video) {
    if (state.level === 'off') return 1;
    if (state.level !== 'auto') return state.level;
    if (!video.videoWidth || !video.videoHeight) return 1;
    const picture = video.videoWidth / video.videoHeight;
    const screen = window.innerWidth / window.innerHeight;
    return picture > screen ? picture / screen : screen / picture;
}

function apply(video) {
    if (!video || !video.style) return;
    if (state.level !== 'off' && (!onWatchPage() || currentVideo().id !== state.videoId)) {
        state.level = 'off';
    }
    const factor = factorFor(video);
    const wanted = factor > 1.01 ? `scale(${Math.round(factor * 1000) / 1000})` : '';
    if (video.style.transform === wanted) return;
    if (wanted) video.style.setProperty('transform', wanted, 'important');
    else video.style.removeProperty('transform');
}

export function setZoom(choice) {
    state.level = choice;
    state.videoId = currentVideo().id;
    apply(document.querySelector('video'));
}

const refresh = (event) => apply(event.target);
document.addEventListener('timeupdate', refresh, true);
document.addEventListener('loadedmetadata', refresh, true);
document.addEventListener('playing', refresh, true);
window.addEventListener('hashchange', () => apply(document.querySelector('video')));
