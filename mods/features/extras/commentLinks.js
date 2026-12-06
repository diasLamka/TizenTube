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
    visit(response, { seen: 0, added: 0 }, 0);
    const id = typeof videoId === 'function' ? videoId() : videoId;
    if (id) {
        found[id] = found[id] || [];
        const before = found[id].length;
        const out = { added: 0 };
        collect(response, id, 0, out);
        if (out.added && !before && report) report(`${found[id].length} lien(s) YouTube dans les commentaires : réglages de la vidéo, « Liens des commentaires ».`);
    }
    return response;
}

// Réponses lues par fetch().json() : elles ne passent pas par JSON.parse. On les écoute aussi, pour les
// seules requêtes de l'API YouTube.
export function watchResponses(report, videoId) {
    if (typeof Response === 'undefined' || !Response.prototype || typeof Response.prototype.json !== 'function') return;
    const original = Response.prototype.json;
    Response.prototype.json = function () {
        const url = this.url || '';
        return original.apply(this, arguments).then((data) => {
            if (url.indexOf('/youtubei/') !== -1) {
                try { linkComments(data, JSON.stringify(data), report, videoId); } catch (error) { /* la réponse est rendue telle quelle */ }
            }
            return data;
        });
    };
}
