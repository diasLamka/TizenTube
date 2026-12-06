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
// YouTube écrit « = » en = et « / » en \/ dans ses réponses : on ne cherche que le début des adresses.
const URL_HINTS = ['youtube.com/playlist', 'youtube.com/watch', 'youtu.be/', 'youtube.com/shorts', 'youtube.com\\/playlist', 'youtube.com\\/watch', 'youtu.be\\/', 'youtube.com\\/shorts'];

// Chemin du premier texte qui contient une adresse YouTube (pour comprendre une forme de réponse inconnue).
function locate(node, path, depth) {
    if (depth > 40 || node === null || typeof node !== 'object') return null;
    const keys = Object.keys(node);
    for (let i = 0; i < keys.length; i++) {
        const value = node[keys[i]];
        const here = Array.isArray(node) ? `${path}[]` : `${path}.${keys[i]}`;
        if (typeof value === 'string' && findVideoLinks(value).length) return { path: here, siblings: Array.isArray(node) ? [] : keys };
        const found = locate(value, here, depth + 1);
        if (found) return found;
    }
    return null;
}

// Chemin du texte le plus long de la réponse : à défaut de lien, c'est là que se trouve un commentaire.
function longestText(node, path, depth, best) {
    if (depth > 40 || node === null || typeof node !== 'object') return best;
    const keys = Object.keys(node);
    keys.forEach((key) => {
        const value = node[key];
        const here = Array.isArray(node) ? `${path}[]` : `${path}.${key}`;
        if (typeof value === 'string' && value.length > 20 && value.length < 2000 && !/^https?:/.test(value) && (!best.path || value.length > best.length)) {
            best.path = here; best.length = value.length; best.siblings = Array.isArray(node) ? [] : keys;
        }
        longestText(value, here, depth + 1, best);
    });
    return best;
}

const reportedShapes = [];

// Appelée sur chaque réponse analysée : ne fait rien tant qu'il n'y a ni commentaires ni adresse YouTube dans du texte.
let toolbarReported = false;

// Premier objet qui porte le texte d'un commentaire (contentText) : sa position et toutes ses clés
// (les boutons du commentaire s'y trouvent aussi).
function locateKey(node, path, depth) {
    if (depth > 40 || node === null || typeof node !== 'object') return null;
    const keys = Object.keys(node);
    if (!Array.isArray(node) && node.contentText) return { path, siblings: keys };
    for (let i = 0; i < keys.length; i++) {
        const found = locateKey(node[keys[i]], Array.isArray(node) ? `${path}[]` : `${path}.${keys[i]}`, depth + 1);
        if (found) return found;
    }
    return null;
}

export function linkComments(response, text, report) {
    if (typeof text !== 'string') return response;
    const commented = MARKERS.some((marker) => text.indexOf(marker) !== -1);
    const hinted = URL_HINTS.some((hint) => text.indexOf(hint) !== -1);
    if (!commented && !hinted) return response;
    const stats = { seen: 0, added: 0 };
    if (commented) visit(response, stats, 0);
    if (commented && report && !toolbarReported) {
        // Où se trouve la rangée de boutons d'un commentaire (j'aime, je n'aime pas, signaler) : pour y ajouter « Lire le lien ».
        const bar = locateKey(response, '', 0);
        if (bar) { toolbarReported = true; report(`commentaire : ...${bar.path.slice(-60)} | ${bar.siblings.join(',')}`.slice(0, 300)); }
    }
    if (stats.added) console.info(`TizenTube : ${stats.added} lien(s) de vidéo ajouté(s) dans ${stats.seen} commentaire(s).`);
    else if (report && reportedShapes.length < 4) {
        // Rien n'a été lié : on dit à l'écran où se trouve le texte, pour adapter le code à la vraie forme.
        const where = locate(response, '', 0) || (commented ? (() => { const best = longestText(response, '', 0, { path: '', length: 0, siblings: [] }); return { path: `(sans lien) ${best.path}`, siblings: best.siblings }; })() : null);
        if (where && reportedShapes.indexOf(where.path) === -1) {
            reportedShapes.push(where.path);
            report(`${commented ? 'commentaire' : 'autre'} : ${where.path} | ${where.siblings.join(',')}`.slice(0, 300));
        }
    }
    return response;
}

// Réponses lues par fetch().json() : elles ne passent pas par JSON.parse. On les écoute aussi, pour les
// seules requêtes de l'API YouTube, et on dit une fois à l'écran que cette voie est utilisée.
let announced = false;

export function watchResponses(report) {
    if (typeof Response === 'undefined' || !Response.prototype || typeof Response.prototype.json !== 'function') return;
    const original = Response.prototype.json;
    Response.prototype.json = function () {
        const url = this.url || '';
        return original.apply(this, arguments).then((data) => {
            if (url.indexOf('/youtubei/') !== -1) {
                try {
                    if (!announced && report) { announced = true; report('réponses lues par json()'); }
                    linkComments(data, JSON.stringify(data), report);
                } catch (error) { /* sans gravité : la réponse est rendue telle quelle */ }
            }
            return data;
        });
    };
}
