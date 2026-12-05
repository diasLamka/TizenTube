import { configRead, configWrite } from '../../config.js';
import { currentVideo, onWatchPage } from './player.js';

export function channelForSpeed() {
    if (!configRead('rememberSpeedPerChannel') || !onWatchPage()) return null;
    const video = currentVideo();
    return video.channelId ? video : null;
}

export function preferredSpeed() {
    const video = channelForSpeed();
    const saved = video && configRead('channelSpeeds')[video.channelId];
    return saved ? saved.speed : configRead('videoSpeed');
}

export function applyPreferredSpeed(element) {
    const video = element || document.querySelector('video');
    if (video) video.playbackRate = preferredSpeed();
}

// Choisir la vitesse par défaut revient à oublier la chaîne.
export function setChannelSpeed(speed) {
    const video = channelForSpeed();
    if (video) {
        const speeds = configRead('channelSpeeds');
        if (speed === configRead('videoSpeed')) delete speeds[video.channelId];
        else speeds[video.channelId] = { speed, name: video.channelName };
        configWrite('channelSpeeds', speeds);
    }
    const element = document.querySelector('video');
    if (element) element.playbackRate = speed;
}

export function forgetChannelSpeed(channelId) {
    const speeds = configRead('channelSpeeds');
    delete speeds[channelId];
    configWrite('channelSpeeds', speeds);
    applyPreferredSpeed();
}
