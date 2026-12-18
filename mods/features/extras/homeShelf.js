// Étagère « file d'attente » en tête de l'accueil : reprise, vidéos en attente, gestion, statistiques.
import { t } from 'i18next';
import { ShelfRenderer, TileRenderer } from '../../ui/ytUI.js';
import { resumeTarget } from './queue.js';
import { totalSeconds } from './watchStats.js';

const HOME = /^#?\/?(\?.*)?$/;

// L'accueil : adresse vide ou « #/ », avec ou sans paramètres.
export function isHomePage(page = location.hash) {
    return HOME.test(page || '') || /FEwhat_to_watch/i.test(page || '');
}

const action = (name) => ({ customAction: { action: name } });

export function homeShelf() {
    const videos = (window.queuedVideos && window.queuedVideos.videos) || [];
    const hasStats = totalSeconds() > 0;
    if (!videos.length && !hasStats) return null;
    const items = [];
    if (videos.length) {
        if (resumeTarget()) items.push(TileRenderer(t('extras.queue.resume'), action('TTX_QUEUE_RESUME')));
        videos.forEach((video) => items.push(video));
        items.push(TileRenderer(t('extras.queue.manage'), action('TTX_QUEUE_MENU')));
    }
    if (hasStats) items.push(TileRenderer(t('extras.stats.title'), action('TTX_STATS_MENU')));
    return ShelfRenderer(videos.length ? t('player.queue.title') : t('extras.stats.shelf'), items, 0);
}
