// Remet les chapitres sur la barre de lecture : YouTube ne les envoie plus à l'appli TV,
// on les reconstruit depuis la description de la vidéo.
import { configRead } from '../../config.js';
import resolveCommand from '../../resolveCommand.js';
import { chapterMarkers } from '../../ui/chapters.js';
import { chaptersFromText } from './lists.js';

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

function load(videoId, duration) {
    if (!known.has(videoId)) {
        if (known.size >= 20) known.delete(known.keys().next().value);
        known.set(videoId, fetchDescription(videoId).then((description) => {
            // Comme YouTube, on exige un premier repère à 0:00.
            const found = chaptersFromText(description);
            const chapters = found.length && found[0].seconds === 0 ? found.map((c) => ({ time: c.seconds * 1000, name: c.label })) : [];
            return { chapters, duration };
        }).catch((error) => {
            known.delete(videoId);
            return { chapters: [], duration };
        }));
    }
    return known.get(videoId);
}

function show(videoId, video) {
    if (!video.chapters.length || window.location.hash.indexOf(videoId) === -1) return;
    const entity = chapterMarkers(videoId, video.chapters, video.duration);
    resolveCommand({ entityUpdateCommand: { entityBatchUpdate: { mutations: [entity] } } });
    resolveCommand({ loadMarkersCommand: { visibleOnLoadKeys: [entity.entityKey], entityKeys: [entity.entityKey] } });
}

export function captureChapters(response) {
    const details = response && response.videoDetails;
    if (!details || !details.videoId || !configRead('enableChapters')) return;
    const videoId = details.videoId;
    const duration = Number(details.lengthSeconds) * 1000;
    // Les réponses du lecteur arrivent aussi pour les aperçus : seule la vidéo ouverte compte.
    setTimeout(() => {
        if (!duration || window.location.hash.indexOf(videoId) === -1) return;
        load(videoId, duration).then((video) => {
            // Deux essais : la page de lecture peut remplacer les repères en finissant de se charger.
            [500, 5000].forEach((delay) => setTimeout(() => show(videoId, video), delay));
        });
    }, 1000);
}
