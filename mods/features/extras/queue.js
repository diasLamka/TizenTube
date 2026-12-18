// File d'attente : mémorisée entre deux lancements, réordonnable, enregistrable comme playlist locale.
import { configRead, configWrite } from '../../config.js';
import { describeVideo, moveVideo, removeVideo, tileFor, uniqueVideos, videoIdOf } from './queueLogic.js';
import { unfinishedList } from './unfinished.js';

const MAX_SAVED = 20;
const MAX_VIDEOS = 100;

const state = () => window.queuedVideos;

export function queueSummary() {
    return uniqueVideos(state().videos.map(describeVideo));
}

export function saveQueue() {
    configWrite('queueState', { videos: queueSummary().slice(0, MAX_VIDEOS), lastVideoId: state().lastVideoId || null });
}

// Au démarrage : la file du lancement précédent, si l'on n'en a pas déjà commencé une autre.
export function restoreQueue() {
    const saved = configRead('queueState');
    if (!saved || !saved.videos || !saved.videos.length || state().videos.length) return;
    state().videos = saved.videos.map(tileFor);
    state().lastVideoId = saved.lastVideoId || null;
}

export function replaceQueue(videos) {
    state().videos = uniqueVideos(videos).slice(0, MAX_VIDEOS).map(tileFor);
    state().lastVideoId = null;
    saveQueue();
}

export function appendToQueue(videos) {
    const known = queueSummary();
    replaceQueue(known.concat(videos));
    state().lastVideoId = null;
}

export function moveInQueue(index, delta) {
    state().videos = moveVideo(state().videos, index, delta);
    saveQueue();
}

export function removeFromQueue(index) {
    state().videos = removeVideo(state().videos, index);
    saveQueue();
}

export function clearQueueState() {
    state().videos = [];
    state().lastVideoId = null;
    saveQueue();
}

// Où reprendre : la dernière vidéo lue de la file (sinon la première), à la position où l'on l'avait quittée.
export function resumeTarget() {
    const videos = queueSummary();
    if (!videos.length) return null;
    const last = videos.filter((video) => video.id === state().lastVideoId)[0];
    const target = last || videos[0];
    const left = unfinishedList().filter((video) => video.id === target.id)[0];
    return { id: target.id, title: target.title, position: left ? left.position : 0 };
}

export const savedQueues = () => configRead('savedQueues');

export function saveQueueAs(name) {
    const clean = String(name || '').trim();
    const videos = queueSummary();
    if (!clean || !videos.length) return false;
    const all = savedQueues().filter((queue) => queue.name.toLowerCase() !== clean.toLowerCase());
    all.unshift({ name: clean, videos: videos.slice(0, MAX_VIDEOS) });
    configWrite('savedQueues', all.slice(0, MAX_SAVED));
    return true;
}

export function deleteSavedQueue(index) {
    const all = savedQueues().slice();
    all.splice(index, 1);
    configWrite('savedQueues', all);
}

export { videoIdOf };
