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

export function rememberChannel(response) {
    const results = response && response.contents && response.contents.singleColumnWatchNextResults;
    const sections = results && results.results && results.results.results && results.results.results.contents;
    for (const section of sections || []) {
        for (const entry of (section.itemSectionRenderer && section.itemSectionRenderer.contents) || []) {
            const metadata = entry.videoMetadataRenderer;
            const owner = metadata && metadata.owner && metadata.owner.videoOwnerRenderer;
            const endpoint = owner && owner.navigationEndpoint && owner.navigationEndpoint.browseEndpoint;
            if (!endpoint || !owner.title) continue;
            const name = owner.title.simpleText || (owner.title.runs || []).map((run) => run.text).join('');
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
        isLive: !!((data && data.isLive) || (fresh && details.isLive))
    };
}
