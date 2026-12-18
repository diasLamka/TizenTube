// Liens de vidéos et de playlists YouTube cliquables dans les commentaires (comme dans la description).
//
// Les réponses de commentaires contiennent le texte brut ; la description, elle, vient avec des
// « runs » qui portent un point d'arrivée. On ajoute ce point d'arrivée (lecture de la vidéo dans
// l'app) aux adresses youtube.com/watch, youtu.be, shorts, live, embed et youtube.com/playlist.
// Deux formes de réponse sont gérées :
//   - contentText.runs                                        (commentRenderer)
//   - commentEntityPayload.properties.content.commandRuns     (commentViewModel)

const VIDEO_URL = /(?<![\w/.@-])(?:https?:\/\/)?(?:www\.|m\.|music\.)?(?:youtube\.com\/(?:watch\?[^\s<>"]*?\bv=|shorts\/|live\/|embed\/)|youtu\.be\/)([\w-]{11})(?![\w-])[^\s<>"]*/gi;
const PLAYLIST_URL = /(?<![\w/.@-])(?:https?:\/\/)?(?:www\.|m\.|music\.)?youtube\.com\/playlist\?[^\s<>"]*?\blist=([\w-]{13,})[^\s<>"]*/gi;
const TRAILING = /[.,;:!?)\]}»"'’”]+$/;

// « 90 », « 90s », « 1m30s », « 1h2m3s » -> secondes.
function seconds(value) {
    if (!value) return 0;
    if (/^\d+$/.test(value)) return Number(value);
    const parts = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/i.exec(value);
    return parts ? (Number(parts[1] || 0) * 3600 + Number(parts[2] || 0) * 60 + Number(parts[3] || 0)) : 0;
}

// Les adresses d'un texte : { start, length, videoId?, playlistId?, startTime }.
export function findVideoLinks(text) {
    const links = [];
    if (typeof text !== 'string') return links;
    [VIDEO_URL, PLAYLIST_URL].forEach((pattern) => {
        pattern.lastIndex = 0;
        let match;
        while ((match = pattern.exec(text)) !== null) {
            const raw = match[0].replace(TRAILING, '');
            const time = /[?&#](?:t|start)=([0-9hms]+)/i.exec(raw);
            const list = /[?&]list=([\w-]{13,})/i.exec(raw);
            const link = { start: match.index, length: raw.length, startTime: seconds(time && time[1]) };
            if (pattern === VIDEO_URL) { link.videoId = match[1]; if (list) link.playlistId = list[1]; }
            else link.playlistId = match[1];
            links.push(link);
        }
    });
    return links.sort((a, b) => a.start - b.start);
}

function endpoint(link) {
    if (!link.videoId) {
        // Playlist seule : on ouvre la playlist (identifiant de page « VL » + liste).
        return {
            commandMetadata: { webCommandMetadata: { url: `/playlist?list=${link.playlistId}`, webPageType: 'WEB_PAGE_TYPE_PLAYLIST', rootVe: 5754 } },
            browseEndpoint: { browseId: `VL${link.playlistId}` }
        };
    }
    const watchEndpoint = { videoId: link.videoId, nofollow: true };
    if (link.playlistId) watchEndpoint.playlistId = link.playlistId;
    if (link.startTime > 0) watchEndpoint.startTimeSeconds = link.startTime;
    return {
        commandMetadata: { webCommandMetadata: { url: `/watch?v=${link.videoId}`, webPageType: 'WEB_PAGE_TYPE_WATCH', rootVe: 3832 } },
        watchEndpoint
    };
}

// Forme « runs » : découpe les runs de texte qui contiennent une adresse.
function linkRuns(runs) {
    const result = [];
    let added = 0;
    runs.forEach((run) => {
        // Un run déjà lié à une lecture ou à une page YouTube reste tel quel ; un run lié à une simple adresse
        // (redirection que la TV ne sait pas ouvrir) reçoit à la place la lecture de la vidéo ou de la playlist.
        const own = run && run.navigationEndpoint;
        const replaceable = !own || (!own.watchEndpoint && !own.browseEndpoint);
        const links = run && replaceable ? findVideoLinks(run.text) : [];
        if (!links.length) return result.push(run);
        const plain = Object.assign({}, run);
        delete plain.navigationEndpoint;
        let cursor = 0;
        links.forEach((link) => {
            if (link.start > cursor) result.push(Object.assign({}, plain, { text: run.text.slice(cursor, link.start) }));
            result.push(Object.assign({}, plain, { text: run.text.substr(link.start, link.length), navigationEndpoint: endpoint(link) }));
            cursor = link.start + link.length;
            added++;
        });
        if (cursor < run.text.length) result.push(Object.assign({}, plain, { text: run.text.slice(cursor) }));
    });
    return { runs: result, added };
}

// Forme « commandRuns » : ajoute un point d'arrivée sur la plage de chaque adresse, sans toucher aux plages existantes.
function linkCommandRuns(content) {
    const taken = (content.commandRuns || []).map((run) => [run.startIndex, run.startIndex + run.length]);
    const fresh = findVideoLinks(content.content)
        .filter((link) => !taken.some((range) => link.start < range[1] && link.start + link.length > range[0]))
        .map((link) => ({ startIndex: link.start, length: link.length, onTap: { innertubeCommand: endpoint(link) } }));
    if (fresh.length) content.commandRuns = (content.commandRuns || []).concat(fresh).sort((a, b) => a.startIndex - b.startIndex);
    return fresh.length;
}

// Titres déjà connus (voir menu.js), pour nommer les cartes.
const knownTitles = {};
const knownThumbs = {};
export function rememberTitle(key, title, thumb) {
    if (title) knownTitles[key] = title;
    if (thumb) knownThumbs[key] = thumb;
}

// Recherche des titres (fournie par menu.js) : lancée dès qu'un lien est repéré, pour qu'il soit connu à l'ouverture des commentaires.
let titleFetcher = null;
export function setTitleFetcher(fetcher) { titleFetcher = fetcher; }
function prefetch(link) {
    if (!titleFetcher) return;
    try { Promise.resolve(titleFetcher(link)).catch(() => {}); } catch (error) { /* sans gravité */ }
}
export const titleKey = (link) => (link.videoId ? `v:${link.videoId}` : `l:${link.playlistId}`);

// Texte des liens d'un élément de liste (un commentaire), sans doublon.
function linksIn(node, depth, out) {
    if (depth > 40 || node === null || typeof node !== 'object') return;
    Object.keys(node).forEach((key) => {
        const value = node[key];
        if (typeof value === 'string') {
            if (value.indexOf('youtu') === -1) return;
            findVideoLinks(value).forEach((link) => {
                if (!out.some((known) => known.videoId === link.videoId && known.playlistId === link.playlistId && known.startTime === link.startTime)) {
                    out.push(Object.assign({ text: value.substr(link.start, link.length) }, link));
                }
            });
        } else linksIn(value, depth + 1, out);
    });
}

// Carte « lien » : même forme que les boutons des menus (compactLinkRenderer), ouvrant la vidéo ou la playlist.
function card(link) {
    const label = knownTitles[titleKey(link)] || link.text.replace(/^https?:[/][/](www[.])?/i, '');
    const result = {
        ttxLinkCard: true,
        compactLinkRenderer: {
            serviceEndpoint: { commandExecutorCommand: { commands: [{ customAction: { action: 'TTX_OPEN_LINK', parameters: { videoId: link.videoId, playlistId: link.playlistId, startTime: link.startTime } } }] } },
            title: { simpleText: label },
            subtitle: { simpleText: link.videoId ? (link.playlistId ? 'Vidéo dans une playlist' : 'Vidéo YouTube') : 'Playlist YouTube' }
        }
    };
    // Image de la vidéo (miniature connue d'avance) ou de la playlist (lue avec son titre) ; à défaut, une icône.
    const picture = link.videoId ? `https://i.ytimg.com/vi/${link.videoId}/mqdefault.jpg` : knownThumbs[titleKey(link)];
    if (picture) result.compactLinkRenderer.thumbnail = { thumbnails: [{ url: picture, width: 320, height: 180 }] };
    else result.compactLinkRenderer.icon = { iconType: 'OPEN_IN_NEW' };
    return result;
}

// Remplace, dans le texte du commentaire, chaque adresse par « ▶ titre » (ou son type tant que le titre est inconnu).
function inlineLabels(node, depth) {
    if (depth > 40 || node === null || typeof node !== 'object') return;
    const hasRuns = !Array.isArray(node) && node.commandRuns;
    Object.keys(node).forEach((key) => {
        const value = node[key];
        if (typeof value === 'string') {
            if (hasRuns || value.indexOf('youtu') === -1) return;
            const links = findVideoLinks(value);
            if (!links.length) return;
            let text = value;
            links.slice().reverse().forEach((link) => {
                const name = knownTitles[titleKey(link)] || (link.videoId ? 'Vidéo YouTube' : 'Playlist YouTube');
                text = text.slice(0, link.start) + '▶ ' + name + text.slice(link.start + link.length);
            });
            node[key] = text;
        } else inlineLabels(value, depth + 1);
    });
}

function cardsOf(item) {
    if (!item || typeof item !== 'object' || Array.isArray(item) || item.ttxLinkCard) return [];
    if (!Object.keys(item).some((key) => /^comment/i.test(key))) return [];
    const links = [];
    linksIn(item, 0, links);
    return links.map(card);
}

function visit(node, stats, depth) {
    if (!node || typeof node !== 'object' || depth > 40) return;
    if (Array.isArray(node)) {
        for (let i = 0; i < node.length; i++) {
            visit(node[i], stats, depth + 1);
            // Sous un commentaire qui contient des liens YouTube : une carte par lien, comme dans la description.
            // (déjà fait si la carte suit : une réponse peut être analysée deux fois)
            const cards = node[i + 1] && node[i + 1].ttxLinkCard ? [] : cardsOf(node[i]);
            if (cards.length) {
                inlineLabels(node[i], 0);
                node.splice(i + 1, 0, ...cards);
                i += cards.length;
                stats.cards = (stats.cards || 0) + cards.length;
            }
        }
        return;
    }
    if (node.contentText && Array.isArray(node.contentText.runs)) {
        stats.seen++;
        const result = linkRuns(node.contentText.runs);
        if (result.added) { node.contentText.runs = result.runs; stats.added += result.added; }
    }
    const content = node.commentEntityPayload && node.commentEntityPayload.properties && node.commentEntityPayload.properties.content;
    if (content && typeof content.content === 'string') {
        stats.seen++;
        stats.added += linkCommandRuns(content);
    }
    Object.keys(node).forEach((key) => visit(node[key], stats, depth + 1));
}

import { chaptersFromText } from './lists.js';

// Chapitres trouvés dans les commentaires (une liste d'horodatages), par vidéo.
const chapters = {};
export const chaptersOf = (videoId) => (chapters[videoId] || []).slice();

function collectChapters(node, videoId, depth) {
    if (depth > 40 || node === null || typeof node !== 'object') return;
    if (Array.isArray(node.runs)) {
        const joined = node.runs.map((run) => (run && run.text) || '').join('');
        const found = chaptersFromText(joined);
        if (found.length > (chapters[videoId] || []).length) chapters[videoId] = found;
    }
    Object.keys(node).forEach((key) => {
        const value = node[key];
        if (typeof value === 'string') {
            if (value.indexOf(':') === -1 || value.indexOf('\n') === -1) return;
            const found = chaptersFromText(value);
            if (found.length > (chapters[videoId] || []).length) chapters[videoId] = found;
        } else collectChapters(value, videoId, depth + 1);
    });
}

const MARKERS = ['commentEntityPayload', 'commentRenderer', 'commentThreadRenderer', 'commentViewModel', 'commentsEntryPoint'];

// Les liens de vidéos et de playlists trouvés dans les commentaires, par vidéo. Le texte d'un commentaire
// n'est pas sélectionnable à la télécommande : ils sont proposés dans un menu (voir menu.js).
const found = {};

function collect(node, videoId, depth, out) {
    if (depth > 40 || node === null || typeof node !== 'object') return;
    Object.keys(node).forEach((key) => {
        const value = node[key];
        if (typeof value === 'string') {
            if (value.indexOf('youtu') === -1) return;
            findVideoLinks(value).forEach((link) => {
                const id = `${link.videoId || ''}|${link.playlistId || ''}|${link.startTime}`;
                if (!found[videoId].some((known) => known.id === id)) {
                    const text = value.substr(link.start, link.length);
                    found[videoId].push(Object.assign({ id, text }, link));
                    out.added++;
                    prefetch(link);
                }
            });
        } else collect(value, videoId, depth + 1, out);
    });
}

export function commentLinksOf(videoId) {
    return (found[videoId] || []).slice();
}

// Appelée sur chaque réponse analysée : ne fait rien tant que ce n'est pas une réponse de commentaires.
// `videoId` : identifiant de la vidéo regardée (valeur ou fonction) ; `report` : message à l'écran.
export function linkComments(response, text, report, videoId) {
    if (typeof text !== 'string' || !MARKERS.some((marker) => text.indexOf(marker) !== -1)) return response;
    // Les liens sont collectés avant que le texte des commentaires ne soit modifié.
    const id = typeof videoId === 'function' ? videoId() : videoId;
    if (id) {
        found[id] = found[id] || [];
        const before = found[id].length;
        const out = { added: 0 };
        collect(response, id, 0, out);
        if (out.added && !before && report) report(`${found[id].length} lien(s) YouTube dans les commentaires : sous le commentaire, ou réglages de la vidéo.`);
    }
    if (id) collectChapters(response, id, 0);
    visit(response, { seen: 0, added: 0 }, 0);
    return response;
}
