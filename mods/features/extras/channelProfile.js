// Réglages propres à une chaîne : qualité, sous-titres, zoom et volume (la vitesse a sa mémoire à part).
import { t } from 'i18next';
import { configRead, configWrite } from '../../config.js';
import { currentVideo, getPlayer, onWatchPage } from './player.js';
import { ZOOM_CHOICES, zoomChoiceLabel, setZoom } from './videoZoom.js';

export const PROFILE_FIELDS = {
    volume: ['default', 85, 70, 55, 40, 25],
    quality: ['default', '2160p', '1440p', '1080p', '720p', '480p'],
    captions: ['default', 'on', 'off'],
    zoom: ['default'].concat(ZOOM_CHOICES.slice(1))
};

export function fieldLabel(field, choice) {
    if (choice === 'default') return t('extras.profile.default');
    if (field === 'captions') return t(`extras.profile.captionsChoice.${choice}`);
    if (field === 'zoom') return zoomChoiceLabel(choice);
    if (field === 'volume') return `${choice} %`;
    return choice;
}

export function profileOf(channelId) {
    return (channelId && configRead('channelProfiles')[channelId]) || {};
}

export const profileValue = (channelId, field) => profileOf(channelId)[field] || 'default';

let appliedVideo = null;
let forcedQuality = false;
let captionsBefore = null;
let loweredVolume = false;

function setQuality(player, wanted) {
    if (!player.setPlaybackQualityRange) return;
    if (wanted === 'default') {
        // Rendre la main au réglage général quand on quitte une chaîne réglée.
        if (!forcedQuality) return;
        forcedQuality = false;
        const general = configRead('preferredVideoQuality');
        if (!general || general === 'auto') return player.setPlaybackQualityRange('auto', 'auto');
        wanted = general;
    } else forcedQuality = true;
    const height = (label) => parseInt(label, 10) || 0;
    const available = ((player.getAvailableQualityData && player.getAvailableQualityData()) || []).filter((q) => height(q.qualityLabel));
    // La meilleure qualité qui ne dépasse pas celle demandée.
    const match = available.filter((q) => height(q.qualityLabel) <= height(wanted))[0] || available[available.length - 1];
    if (match) player.setPlaybackQualityRange(match.quality, match.quality);
}

function setCaptions(player, wanted) {
    if (!player.setOption || !player.getOption) return;
    if (wanted === 'default') {
        if (captionsBefore === null) return;
        player.setOption('captions', 'track', captionsBefore);
        captionsBefore = null;
        return;
    }
    if (player.loadModule) player.loadModule('captions');
    // La liste des pistes n'arrive qu'après le chargement du module.
    setTimeout(() => {
        if (captionsBefore === null) captionsBefore = player.getOption('captions', 'track') || {};
        if (wanted === 'off') return player.setOption('captions', 'track', {});
        const tracks = player.getOption('captions', 'tracklist') || [];
        const language = (navigator.language || 'fr').slice(0, 2);
        const track = tracks.filter((other) => other.languageCode === language)[0] || tracks[0];
        if (track) player.setOption('captions', 'track', track);
    }, 2000);
}

function setVolume(video, wanted) {
    if (wanted === 'default') {
        if (!loweredVolume) return;
        loweredVolume = false;
        video.volume = 1;
        return;
    }
    loweredVolume = true;
    if (Math.abs(video.volume - wanted / 100) > 0.01) video.volume = wanted / 100;
}

function apply() {
    const player = getPlayer();
    const video = document.querySelector('video');
    if (!player || !video || !onWatchPage()) return;
    const current = currentVideo();
    if (!current.channelId) return;
    const profile = profileOf(current.channelId);
    setVolume(video, profile.volume || 'default');
    if (current.id === appliedVideo || video.paused || video.currentTime < 1) return;
    appliedVideo = current.id;
    if (profile.zoom) setZoom(profile.zoom);
    setCaptions(player, profile.captions || 'default');
    setQuality(player, profile.quality || 'default');
}

export function setProfileValue(field, choice) {
    const current = currentVideo();
    if (!current.channelId || !PROFILE_FIELDS[field]) return;
    const value = PROFILE_FIELDS[field].filter((other) => String(other) === String(choice))[0];
    const all = configRead('channelProfiles');
    const profile = all[current.channelId] || {};
    profile.name = current.channelName;
    if (value === undefined || value === 'default') delete profile[field];
    else profile[field] = value;
    if (Object.keys(profile).length > 1) all[current.channelId] = profile;
    else delete all[current.channelId];
    configWrite('channelProfiles', all);
    if (field === 'zoom' && !profile.zoom) setZoom('off');
    appliedVideo = null;
    apply();
}

export function forgetProfile(channelId) {
    const all = configRead('channelProfiles');
    delete all[channelId];
    configWrite('channelProfiles', all);
    appliedVideo = null;
    apply();
}

document.addEventListener('timeupdate', apply, true);
document.addEventListener('playing', apply, true);
document.addEventListener('volumechange', apply, true);
