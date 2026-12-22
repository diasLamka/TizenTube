// Remet les chapitres sur la barre de lecture : YouTube ne les envoie plus à l'appli TV,
// on les reconstruit depuis la description de la vidéo.
import { configRead } from '../../config.js';
import resolveCommand from '../../resolveCommand.js';
import { chapterMarkers } from '../../ui/chapters.js';
import { chaptersFromText } from './lists.js';
import { button } from './menuKit.js';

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

const stamp = (ms) => {
    const seconds = Math.floor(ms / 1000);
    const two = (n) => ('0' + n).slice(-2);
    const hours = Math.floor(seconds / 3600);
    return `${hours ? `${hours}:${two(Math.floor(seconds / 60) % 60)}` : Math.floor(seconds / 60)}:${two(seconds % 60)}`;
};

// La liste des chapitres, sous le texte du panneau « Description ». Un appui va au passage.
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
            items.splice(at + 1, 0, ...chapters.map((chapter) =>
                button(chapter.name, 'TTX_GO_TO', chapter.time / 1000, { close: true, subtitle: stamp(chapter.time), icon: 'SKIP_NEXT' })));
        });
    });
}

export function captureChapters(response) {
    if (!configRead('enableChapters')) return;
    listInDescription(response);
    const details = response && response.videoDetails;
    if (!details || !details.videoId) return;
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
