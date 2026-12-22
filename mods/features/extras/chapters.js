// Remet les chapitres sur la barre de lecture : YouTube ne les envoie plus à l'appli TV,
// on les reconstruit depuis la description de la vidéo.
import { configRead } from '../../config.js';
import resolveCommand from '../../resolveCommand.js';
import { chapterMarkers } from '../../ui/chapters.js';
import { chaptersFromText } from './lists.js';
import { button } from './menuKit.js';
import { openChapterList, showChapterStrip, hideChapterStrip } from './chapterList.js';
import { t } from 'i18next';

// Par vidéo : la liste des chapitres (vide s'il n'y en a pas), ou la promesse qui la cherche.
const known = new Map();

// La réponse faite à l'appli TV a une description vide : on la redemande comme le ferait le site web.
function fetchDescription(videoId) {
    return fetch('/youtubei/v1/player?prettyPrint=false', {
        method: 'POST',
        credentials: 'omit',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ context: { client: { clientName: 'WEB', clientVersion: '2.20261201.00.00' } }, videoId })
    }).then((response) => response.json()).then((json) => json?.videoDetails?.shortDescription || '');
}

function load(videoId) {
    if (!known.has(videoId)) {
        if (known.size >= 20) known.delete(known.keys().next().value);
        known.set(videoId, fetchDescription(videoId).then((description) => {
            // Comme YouTube, on exige un premier repère à 0:00.
            const found = chaptersFromText(description);
            return found.length && found[0].seconds === 0 ? found.map((c) => ({ time: c.seconds * 1000, name: c.label })) : [];
        }).catch(() => {
            known.delete(videoId);
            return [];
        }));
    }
    return known.get(videoId);
}

function show(videoId, chapters, duration) {
    if (!chapters.length || window.location.hash.indexOf(videoId) === -1) return;
    const entity = chapterMarkers(videoId, chapters, duration);
    resolveCommand({ entityUpdateCommand: { entityBatchUpdate: { mutations: [entity] } } });
    resolveCommand({ loadMarkersCommand: { visibleOnLoadKeys: [entity.entityKey], entityKeys: [entity.entityKey] } });
}

const boards = new Map(); // videoId -> planches d'aperçus

// La rangée suit l'ouverture et la fermeture du panneau « Description ».
function syncStrip() {
    const videoId = (window.location.hash.match(/[?&]v=([\w-]{11})/) || [])[1];
    const label = t('player.chapters.title');
    const open = videoId && boards.has(videoId) && !document.querySelector('.ttx-chapters')
        && Array.prototype.some.call(document.querySelectorAll('ytlr-engagement-panel-section-list-renderer'), (panel) => {
            const rect = panel.getBoundingClientRect();
            return rect.width > 0 && rect.left < window.innerWidth && rect.right > 0 && panel.textContent.indexOf(label) !== -1;
        });
    if (!open) return hideChapterStrip();
    load(videoId).then((chapters) => {
        if (chapters.length) showChapterStrip(videoId, chapters, boards.get(videoId));
    });
}

setInterval(syncStrip, 500);

export function showChapterList(videoId) {
    load(videoId).then((chapters) => openChapterList(chapters, boards.get(videoId)));
}

// Sous le texte du panneau « Description » : un bouton qui ouvre la liste en images.
function listInDescription(response) {
    const panels = response && response.engagementPanels;
    if (!Array.isArray(panels)) return;
    panels.forEach((panel) => {
        const items = panel?.engagementPanelSectionListRenderer?.content?.structuredDescriptionContentRenderer?.items;
        const at = Array.isArray(items) ? items.findIndex((item) => item.expandableVideoDescriptionBodyRenderer) : -1;
        if (at === -1) return;
        const videoId = response.currentVideoEndpoint?.watchEndpoint?.videoId || (window.location.hash.match(/[?&]v=([\w-]{11})/) || [])[1];
        if (!videoId) return;
        load(videoId).then((chapters) => {
            if (!chapters.length) return;
            items.splice(at + 1, 0, button(t('player.chapters.title'), 'TTX_CHAPTER_LIST', videoId,
                { close: true, subtitle: String(chapters.length), icon: 'SKIP_NEXT' }));
        });
    });
}

export function captureChapters(response) {
    if (!configRead('enableChapters')) return;
    listInDescription(response);
    const details = response && response.videoDetails;
    if (!details || !details.videoId) return;
    const spec = response.storyboards?.playerStoryboardSpecRenderer?.spec;
    if (spec) {
        if (boards.size >= 20) boards.delete(boards.keys().next().value);
        boards.set(details.videoId, spec);
    }
    const videoId = details.videoId;
    const duration = Number(details.lengthSeconds) * 1000;
    // Les réponses du lecteur arrivent aussi pour les aperçus : seule la vidéo ouverte compte.
    setTimeout(() => {
        if (!duration || window.location.hash.indexOf(videoId) === -1) return;
        load(videoId).then((chapters) => {
            // Deux essais : la page de lecture peut remplacer les repères en finissant de se charger.
            [500, 5000].forEach((delay) => setTimeout(() => show(videoId, chapters, duration), delay));
        });
    }, 1000);
}
