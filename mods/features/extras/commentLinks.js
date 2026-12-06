// Liens de vidéos YouTube cliquables dans les commentaires (comme dans la description).
//
// Les réponses de commentaires contiennent le texte brut ; la description, elle, vient avec des
// « runs » qui portent un point d'arrivée. On ajoute ce point d'arrivée (lecture de la vidéo dans
// l'app) aux adresses youtube.com/watch, youtu.be, shorts, live et embed.
// Deux formes de réponse sont gérées :
//   - contentText.runs                                        (commentRenderer)
//   - commentEntityPayload.properties.content.commandRuns     (commentViewModel)

const VIDEO_URL = /(?<![\w/.@-])(?:https?:\/\/)?(?:www\.|m\.|music\.)?(?:youtube\.com\/(?:watch\?[^\s<>"]*?\bv=|shorts\/|live\/|embed\/)|youtu\.be\/)([\w-]{11})(?![\w-])[^\s<>"]*/gi;
const TRAILING = /[.,;:!?)\]}»"'’”]+$/;

// « 90 », « 90s », « 1m30s », « 1h2m3s » -> secondes.
function seconds(value) {
    if (!value) return 0;
    if (/^\d+$/.test(value)) return Number(value);
    const parts = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/i.exec(value);
    return parts ? (Number(parts[1] || 0) * 3600 + Number(parts[2] || 0) * 60 + Number(parts[3] || 0)) : 0;
}

// Les adresses de vidéos d'un texte : { start, length, videoId, startTime }.
export function findVideoLinks(text) {
    const links = [];
    if (typeof text !== 'string') return links;
    VIDEO_URL.lastIndex = 0;
    let match;
    while ((match = VIDEO_URL.exec(text)) !== null) {
        const raw = match[0].replace(TRAILING, '');
        const time = /[?&#](?:t|start)=([0-9hms]+)/i.exec(raw);
        links.push({ start: match.index, length: raw.length, videoId: match[1], startTime: seconds(time && time[1]) });
    }
    return links;
}

function endpoint(link) {
    const watchEndpoint = { videoId: link.videoId, nofollow: true };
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
        const links = run && !run.navigationEndpoint ? findVideoLinks(run.text) : [];
        if (!links.length) return result.push(run);
        let cursor = 0;
        links.forEach((link) => {
            if (link.start > cursor) result.push(Object.assign({}, run, { text: run.text.slice(cursor, link.start) }));
            result.push(Object.assign({}, run, { text: run.text.substr(link.start, link.length), navigationEndpoint: endpoint(link) }));
            cursor = link.start + link.length;
            added++;
        });
        if (cursor < run.text.length) result.push(Object.assign({}, run, { text: run.text.slice(cursor) }));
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

function visit(node, stats, depth) {
    if (!node || typeof node !== 'object' || depth > 40) return;
    if (Array.isArray(node)) {
        node.forEach((child) => visit(child, stats, depth + 1));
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

const MARKERS = ['commentEntityPayload', '"commentRenderer"', '"commentThreadRenderer"'];

// Appelée sur chaque réponse analysée : ne fait rien tant que ce n'est pas une réponse de commentaires.
export function linkComments(response, text) {
    if (typeof text !== 'string' || !MARKERS.some((marker) => text.indexOf(marker) !== -1)) return response;
    const stats = { seen: 0, added: 0 };
    visit(response, stats, 0);
    if (stats.added) console.info(`TizenTube : ${stats.added} lien(s) de vidéo ajouté(s) dans ${stats.seen} commentaire(s).`);
    else if (!stats.seen) console.warn('TizenTube : réponse de commentaires dans une forme inconnue, aucun lien ajouté.');
    return response;
}
