import { t } from 'i18next';
import { showToast } from '../../ui/ytUI.js';
import { currentVideo, getPlayer, onWatchPage } from './player.js';

export const SLEEP_CHOICES = ['off', 15, 30, 45, 60, 90, 120, 'end'];

const WARNING_MS = 60 * 1000;
const state = { mode: 'off', minutes: 0, endsAt: 0 };
let timers = [];

function clearTimers() {
    timers.forEach(clearTimeout);
    timers = [];
}

export function sleepChoiceLabel(choice) {
    if (choice === 'off') return t('extras.off');
    if (choice === 'end') return t('extras.sleep.endOfVideo');
    return t('extras.sleep.minutes', { count: choice });
}

export function sleepSelection() {
    return state.mode === 'minutes' ? state.minutes : state.mode;
}

export function describeSleepTimer() {
    if (state.mode === 'off') return t('extras.off');
    if (state.mode === 'end') return t('extras.sleep.endOfVideo');
    const left = Math.max(1, Math.ceil((state.endsAt - Date.now()) / 60000));
    return t('extras.sleep.remaining', { count: left });
}

function expire() {
    clearTimers();
    state.mode = 'off';
    const player = getPlayer();
    if (player && player.pauseVideo) player.pauseVideo();
    const videos = document.querySelectorAll('video');
    for (let i = 0; i < videos.length; i++) videos[i].pause();
    showToast(t('extras.sleep.title'), t('extras.sleep.done'));
}

export function setSleepTimer(choice) {
    clearTimers();
    if (choice === 'off' || choice === 'end') {
        state.mode = choice;
    } else {
        const duration = Number(choice) * 60 * 1000;
        state.mode = 'minutes';
        state.minutes = Number(choice);
        state.endsAt = Date.now() + duration;
        timers.push(setTimeout(expire, duration));
        timers.push(setTimeout(() => showToast(t('extras.sleep.title'), t('extras.sleep.warning')), duration - WARNING_MS));
    }
    showToast(t('extras.sleep.title'), describeSleepTimer());
}

// « Fin de la vidéo » : pause juste avant la fin, pour que la suivante ne s'enchaîne pas.
function watchEndOfVideo(event) {
    if (state.mode !== 'end' || !onWatchPage()) return;
    const video = event.target;
    if (!video || !isFinite(video.duration) || video.duration <= 0 || currentVideo().isLive) return;
    if (event.type === 'ended' || video.duration - video.currentTime <= Math.max(1, video.playbackRate * 0.6)) {
        expire();
    }
}

document.addEventListener('timeupdate', watchEndOfVideo, true);
document.addEventListener('ended', watchEndOfVideo, true);
