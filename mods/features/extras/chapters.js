// Remet les chapitres sur la barre de lecture : YouTube ne les envoie plus à l'appli TV,
// on les reconstruit depuis la description de la vidéo.
import { configRead } from '../../config.js';
import resolveCommand from '../../resolveCommand.js';
import { chapterMarkers } from '../../ui/chapters.js';
import { chaptersFromText } from './lists.js';
import { setStripProvider, pictureFor } from './chapterList.js';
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
    const entity = chapterMarkers(videoId, chapters, duration, (chapter) => pictureFor(boards.get(videoId), chapter));
    resolveCommand({ entityUpdateCommand: { entityBatchUpdate: { mutations: [entity] } } });
    resolveCommand({ loadMarkersCommand: { visibleOnLoadKeys: [entity.entityKey], entityKeys: [entity.entityKey] } });
}

const boards = new Map(); // videoId -> planches d'aperçus

// Chapitres déjà trouvés, pour ouvrir la rangée dès l'appui sur la télécommande.
const ready = new Map();

setStripProvider(() => {
    const videoId = (window.location.hash.match(/[?&]v=([\w-]{11})/) || [])[1];
    const chapters = ready.get(videoId);
    return chapters && chapters.length && boards.has(videoId) ? { chapters, spec: boards.get(videoId) } : null;
});

// La liste de YouTube : son panneau est fourni avec la commande qui l'ouvre.
function openPanel(videoId) {
    const panelIdentifier = 'engagement-panel-macro-markers-description-chapters';
    return {
        showEngagementPanelEndpoint: {
            panelIdentifier,
            globalConfiguration: {
                reuseModelAndState: false,
                initialState: {
                    engagementPanelSectionListRenderer: {
                        panelIdentifier,
                        header: { engagementPanelTitleHeaderRenderer: { title: { runs: [{ text: t('player.chapters.title') }] } } },
                        content: {
                            macroMarkersListViewModel: {
                                macroMarkerListEntityKey: `${videoId}-key`,
                                context: 'MACRO_MARKERS_LIST_VIEW_MODEL_CONTEXT_DETAIL_VIEW',
                                markersEngagementPanelSyncEntityKey: `${videoId}-sync`
                            }
                        }
                    }
                }
            }
        }
    };
}

// Sous la description, la section « Chapitres » de YouTube, avec ses images. YouTube ne la met pas sur
// toutes les vidéos : là où elle manque, on l'ajoute, et elle lit les mêmes repères que la barre.
function listInDescription(response) {
    const panels = response && response.engagementPanels;
    if (!Array.isArray(panels)) return;
    panels.forEach((panel) => {
        const items = panel?.engagementPanelSectionListRenderer?.content?.structuredDescriptionContentRenderer?.items;
        if (!Array.isArray(items) || items.some((item) => item.macroMarkersListViewModel)) return;
        const videoId = response.currentVideoEndpoint?.watchEndpoint?.videoId || (window.location.hash.match(/[?&]v=([\w-]{11})/) || [])[1];
        if (!videoId) return;
        load(videoId).then((chapters) => {
            if (!chapters.length || items.some((item) => item.macroMarkersListViewModel)) return;
            const transcript = items.findIndex((item) => item.videoDescriptionTranscriptSectionRenderer);
            items.splice(transcript === -1 ? items.length : transcript, 0, {
                macroMarkersListViewModel: {
                    title: { content: t('player.chapters.title') },
                    macroMarkerListEntityKey: `${videoId}-key`,
                    // OK sur le bloc ouvre la liste verticale des chapitres, comme sur les vidéos où YouTube en a.
                    rendererContext: { commandContext: { onTap: { innertubeCommand: openPanel(videoId) } } }
                }
            });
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
            if (ready.size >= 20) ready.delete(ready.keys().next().value);
            ready.set(videoId, chapters);
            // Deux essais : la page de lecture peut remplacer les repères en finissant de se charger.
            [500, 5000].forEach((delay) => setTimeout(() => show(videoId, chapters, duration), delay));
        });
    }, 1000);
}
