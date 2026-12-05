// Informations sur la vidéo en cours, communes aux ajouts.

export function getPlayer() {
    return document.querySelector('.html5-video-player');
}

export function onWatchPage() {
    return location.hash.indexOf('/watch') !== -1;
}

// Sur l'interface TV, le lecteur donne l'identifiant de la chaîne mais pas son nom :
// il vient des informations affichées sous la vidéo.
const channelNames = {};
// Le titre manque souvent au lecteur, pour la même raison.
const videoTitles = {};

const textOf = (node) => !node ? '' : node.simpleText || (node.runs || []).map((run) => run.text).join('');

export function rememberChannel(response) {
    const results = response && response.contents && response.contents.singleColumnWatchNextResults;
    const sections = results && results.results && results.results.results && results.results.results.contents;
    for (const section of sections || []) {
        for (const entry of (section.itemSectionRenderer && section.itemSectionRenderer.contents) || []) {
            const metadata = entry.videoMetadataRenderer;
            if (metadata && metadata.videoId) videoTitles[metadata.videoId] = textOf(metadata.title);
            const owner = metadata && metadata.owner && metadata.owner.videoOwnerRenderer;
            const endpoint = owner && owner.navigationEndpoint && owner.navigationEndpoint.browseEndpoint;
            if (!endpoint || !owner.title) continue;
            const name = textOf(owner.title);
            if (name) channelNames[endpoint.browseId] = name;
        }
    }
}

export function currentVideo() {
    const player = getPlayer();
    const data = player && player.getVideoData ? player.getVideoData() : null;
    const response = player && player.getPlayerResponse ? player.getPlayerResponse() : null;
    const details = response && response.videoDetails;
    const id = (data && data.video_id) || (details && details.videoId) || null;
    // Pendant un changement de vidéo, la réponse du lecteur peut encore décrire la précédente.
    const fresh = !!details && details.videoId === id;

    return {
        id,
        channelId: fresh ? details.channelId : null,
        channelName: (fresh && (channelNames[details.channelId] || details.author)) || (data && data.author) || '',
        title: videoTitles[id] || (data && data.title) || (fresh && details.title) || '',
        isLive: !!((data && data.isLive) || (fresh && details.isLive))
    };
}

export function seekTo(seconds) {
    const player = getPlayer();
    if (player && player.seekTo) player.seekTo(seconds, true);
    else {
        const video = document.querySelector('video');
        if (video) video.currentTime = seconds;
    }
}

export function formatDuration(seconds) {
    const total = Math.round(seconds);
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor(total / 60) % 60;
    const rest = ('0' + (total % 60)).slice(-2);
    return hours ? `${hours}:${('0' + minutes).slice(-2)}:${rest}` : `${minutes}:${rest}`;
}

// Le repère du temps écoulé, seulement quand les commandes sont réellement à l'écran.
export function visibleTimeLabel() {
    const watch = document.querySelector('ytlr-watch-default');
    if (!watch || watch.getAttribute('hybridnavfocusable') === 'true') return null;
    const label = document.querySelector('ytlr-progress-bar [idomkey="elapsedTime"]');
    if (!label) return null;
    const rect = label.getBoundingClientRect();
    if (!rect.height || rect.top < 0 || rect.bottom > window.innerHeight) return null;
    for (let node = label; node && node.nodeType === 1; node = node.parentNode) {
        const computed = window.getComputedStyle(node);
        if (computed.display === 'none' || computed.visibility === 'hidden' || Number(computed.opacity) < 0.1) return null;
    }
    return label;
}

export const controlsVisible = () => !!visibleTimeLabel();

// La vidéo est seule à l'écran : ni commandes, ni menu, ni panneau des ajouts.
export function videoAlone() {
    if (!onWatchPage() || document.querySelector('.ttx-overlay')) return false;
    const watch = document.querySelector('ytlr-watch-default');
    return !!watch && watch.getAttribute('hybridnavfocusable') === 'true';
}
