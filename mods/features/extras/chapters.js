// Remet les chapitres sur la barre de lecture : YouTube ne les envoie plus à l'appli TV,
// on les reconstruit depuis la description reçue avec la réponse du lecteur.
import { configRead } from '../../config.js';
import resolveCommand from '../../resolveCommand.js';
import { chapterMarkers } from '../../ui/chapters.js';
import { chaptersFromText } from './lists.js';

const known = new Map();

function show(videoId) {
    // Les réponses du lecteur arrivent aussi pour les aperçus : seule la vidéo ouverte compte.
    if (!configRead('enableChapters') || window.location.hash.indexOf(videoId) === -1) return;
    const video = known.get(videoId);
    const entity = chapterMarkers(videoId, video.chapters, video.duration);
    resolveCommand({ entityUpdateCommand: { entityBatchUpdate: { mutations: [entity] } } });
    resolveCommand({ loadMarkersCommand: { visibleOnLoadKeys: [entity.entityKey], entityKeys: [entity.entityKey] } });
    console.log('TizenTube chapitres', videoId, video.chapters.length);
}

export function captureChapters(response) {
    const details = response && response.videoDetails;
    const videoId = details ? details.videoId : response?.currentVideoEndpoint?.watchEndpoint?.videoId;
    if (!videoId) return;
    if (details) {
        // Comme YouTube, on exige un premier repère à 0:00.
        const found = chaptersFromText(details.shortDescription);
        const chapters = found.length && found[0].seconds === 0 ? found.map((c) => ({ time: c.seconds * 1000, name: c.label })) : [];
        const duration = Number(details.lengthSeconds) * 1000;
        if (!chapters.length || !duration) return;
        if (known.size >= 20) known.delete(known.keys().next().value);
        known.set(videoId, { chapters, duration });
    }
    if (!known.has(videoId)) return;
    // Deux essais : la page de lecture peut remplacer les repères en finissant de se charger.
    [1500, 5000].forEach((delay) => setTimeout(() => show(videoId), delay));
}
