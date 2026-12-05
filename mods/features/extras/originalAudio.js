// Piste audio d'origine à la place d'un doublage imposé par défaut.
import { configRead } from '../../config.js';
import { currentVideo, getPlayer, onWatchPage } from './player.js';

function describe(track) {
    const info = (track && track.getLanguageInfo && track.getLanguageInfo()) || {};
    return {
        id: String((info.getId ? info.getId() : info.id) || (track && track.id) || ''),
        name: String((info.getName ? info.getName() : info.name) || '')
    };
}

// Les étiquettes des formats audio disent laquelle est la piste d'origine.
function markedOriginals(response) {
    const formats = (response && response.streamingData && response.streamingData.adaptiveFormats) || [];
    const ids = {};
    for (const format of formats) {
        if (!format.audioTrack || !format.xtags) continue;
        try {
            const tags = window.atob(decodeURIComponent(format.xtags).replace(/-/g, '+').replace(/_/g, '/'));
            if (tags.indexOf('original') !== -1) ids[format.audioTrack.id] = true;
        } catch (e) { }
    }
    return ids;
}

// Dans l'ordre : l'étiquette du format, le suffixe « .4 » des identifiants, puis le libellé.
export function findOriginal(tracks, response) {
    const marked = markedOriginals(response);
    const tests = [
        (track) => marked[track.id],
        (track) => /\.4$/.test(track.id),
        (track) => /origin/i.test(track.name)
    ];
    for (const test of tests) {
        for (const track of tracks) {
            if (test(describe(track))) return track;
        }
    }
    return null;
}

let handledId = null;

// Une seule fois par vidéo : un choix fait ensuite à la main est respecté.
export function applyOriginalAudio() {
    if (!configRead('preferOriginalAudio') || !onWatchPage()) return;
    const id = currentVideo().id;
    if (!id || id === handledId) return;
    const player = getPlayer();
    if (!player || !player.getAvailableAudioTracks || !player.setAudioTrack) return;
    const tracks = player.getAvailableAudioTracks() || [];
    const response = player.getPlayerResponse && player.getPlayerResponse();
    if (tracks.length < 2 || !response || !response.videoDetails || response.videoDetails.videoId !== id) return;
    handledId = id;
    const original = findOriginal(tracks, response);
    const current = player.getAudioTrack && player.getAudioTrack();
    if (original && describe(original).id !== describe(current).id) player.setAudioTrack(original);
}

let lastCheck = 0;

document.addEventListener('playing', applyOriginalAudio, true);
document.addEventListener('timeupdate', () => {
    if (Date.now() - lastCheck < 1000) return;
    lastCheck = Date.now();
    applyOriginalAudio();
}, true);
