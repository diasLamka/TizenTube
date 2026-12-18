// Menus de la file d'attente : liste, déplacements, files enregistrées, reprise.
import { t } from 'i18next';
import resolveCommand from '../../resolveCommand.js';
import { showToast } from '../../ui/ytUI.js';
import { openKeyboard } from '../../ui/keyboard.js';
import { button, show, submenu } from './menuKit.js';
import { formatDuration } from './player.js';
import {
    appendToQueue, clearQueueState, deleteSavedQueue, moveInQueue, queueSummary, removeFromQueue,
    replaceQueue, resumeTarget, saveQueueAs, savedQueues
} from './queue.js';
import { resetStats, topChannels, totalSeconds } from './watchStats.js';

const hoursLabel = (seconds) => {
    const minutes = Math.round(seconds / 60);
    return minutes >= 60 ? `${Math.floor(minutes / 60)} h ${('0' + (minutes % 60)).slice(-2)}` : `${minutes} min`;
};

function play(id, position) {
    const watchEndpoint = { videoId: id };
    if (position > 0) watchEndpoint.startTimeSeconds = position;
    resolveCommand({ watchEndpoint });
}

function queueMenu(update, selected = 0) {
    const videos = queueSummary();
    const resume = resumeTarget();
    const items = [];
    if (resume) {
        items.push(button(t('extras.queue.resume'), 'TTX_QUEUE_RESUME', undefined, {
            close: true, icon: 'SKIP_NEXT',
            subtitle: resume.position > 0 ? t('extras.queue.resumeAt', { title: resume.title, time: formatDuration(resume.position) }) : resume.title
        }));
    }
    const offset = items.length;
    videos.forEach((video, index) => items.push(submenu(`${index + 1}. ${video.title || video.id}`, 'TTX_QUEUE_ITEM', video.channel, 'SKIP_NEXT', index)));
    if (!videos.length) items.push(button(t('extras.queue.empty'), 'TTX_NOTHING', undefined, { close: true }));
    if (videos.length) {
        items.push(button(t('extras.queue.save'), 'TTX_QUEUE_SAVE', undefined, { icon: 'ADD' }));
        items.push(button(t('extras.queue.clear'), 'TTX_QUEUE_CLEAR', undefined, { close: true, icon: 'REMOVE' }));
    }
    items.push(submenu(t('extras.queue.saved'), 'TTX_QUEUE_SAVED_MENU', String(savedQueues().length), 'ADD'));
    show(t('extras.queue.title'), t('extras.queue.hint'), items, 'ttx-queue', update, selected + offset);
}

function queueItemMenu(index, update) {
    const videos = queueSummary();
    const video = videos[index];
    if (!video) return queueMenu(true);
    show(video.title || video.id, video.channel, [
        button(t('extras.queue.playNow'), 'TTX_QUEUE_PLAY', video.id, { close: true, icon: 'SKIP_NEXT' }),
        button(t('extras.queue.up'), 'TTX_QUEUE_MOVE', { index, delta: -1 }, { icon: 'CHEVRON_RIGHT' }),
        button(t('extras.queue.down'), 'TTX_QUEUE_MOVE', { index, delta: 1 }, { icon: 'CHEVRON_RIGHT' }),
        button(t('extras.queue.remove'), 'TTX_QUEUE_REMOVE', index, { close: true, icon: 'REMOVE' })
    ], 'ttx-queue-item', update);
}

function savedMenu(update) {
    const all = savedQueues();
    const items = all.map((queue, index) => submenu(queue.name, 'TTX_SAVED_QUEUE', t('extras.queue.count', { count: queue.videos.length }), 'SKIP_NEXT', index));
    if (!items.length) items.push(button(t('extras.queue.noSaved'), 'TTX_NOTHING', undefined, { close: true }));
    show(t('extras.queue.saved'), '', items, 'ttx-queue-saved', update);
}

function savedItemMenu(index) {
    const queue = savedQueues()[index];
    if (!queue) return;
    show(queue.name, t('extras.queue.count', { count: queue.videos.length }), [
        button(t('extras.queue.load'), 'TTX_SAVED_LOAD', index, { close: true, icon: 'SKIP_NEXT' }),
        button(t('extras.queue.append'), 'TTX_SAVED_APPEND', index, { close: true, icon: 'ADD' }),
        button(t('extras.queue.delete'), 'TTX_SAVED_DELETE', index, { close: true, icon: 'REMOVE' })
    ], 'ttx-queue-saved-item', false);
}

function statsMenu(update) {
    const top = topChannels(10);
    const items = top.map((channel, index) => button(`${index + 1}. ${channel.name}`, 'TTX_NOTHING', undefined, { subtitle: hoursLabel(channel.seconds), icon: 'TIMER' }));
    if (!items.length) items.push(button(t('extras.stats.empty'), 'TTX_NOTHING', undefined, { close: true }));
    else items.push(button(t('extras.stats.reset'), 'TTX_STATS_RESET', undefined, { close: true, icon: 'REMOVE' }));
    show(t('extras.stats.title'), t('extras.stats.total', { time: hoursLabel(totalSeconds()) }), items, 'ttx-stats', update);
}

export const queueActions = {
    TTX_QUEUE_MENU: () => queueMenu(false),
    TTX_QUEUE_ITEM: (index) => queueItemMenu(Number(index), false),
    TTX_QUEUE_RESUME: () => {
        const target = resumeTarget();
        if (target) play(target.id, target.position);
    },
    TTX_QUEUE_PLAY: (id) => play(id, 0),
    TTX_QUEUE_MOVE: ({ index, delta }) => {
        moveInQueue(Number(index), Number(delta));
        queueMenu(true, Math.max(0, Math.min(Number(index) + Number(delta), queueSummary().length - 1)));
    },
    TTX_QUEUE_REMOVE: (index) => {
        removeFromQueue(Number(index));
        showToast(t('extras.queue.title'), t('extras.queue.removed'));
    },
    TTX_QUEUE_CLEAR: () => {
        clearQueueState();
        showToast(t('extras.queue.title'), t('toasts.videoQueueCleared'));
    },
    TTX_QUEUE_SAVE: () => openKeyboard(t('extras.queue.nameIt'), (name) => {
        if (saveQueueAs(name)) showToast(t('extras.queue.title'), t('extras.queue.savedAs', { name: name.trim() }));
    }),
    TTX_QUEUE_SAVED_MENU: () => savedMenu(false),
    TTX_SAVED_QUEUE: (index) => savedItemMenu(Number(index)),
    TTX_SAVED_LOAD: (index) => {
        const queue = savedQueues()[Number(index)];
        if (!queue) return;
        replaceQueue(queue.videos);
        showToast(queue.name, t('extras.queue.loaded', { count: queue.videos.length }));
        play(queue.videos[0].id, 0);
    },
    TTX_SAVED_APPEND: (index) => {
        const queue = savedQueues()[Number(index)];
        if (!queue) return;
        appendToQueue(queue.videos);
        showToast(queue.name, t('extras.queue.appended', { count: queue.videos.length }));
    },
    TTX_SAVED_DELETE: (index) => deleteSavedQueue(Number(index)),
    TTX_STATS_MENU: () => statsMenu(false),
    TTX_STATS_RESET: () => { resetStats(); showToast(t('extras.stats.title'), t('extras.stats.done')); }
};
