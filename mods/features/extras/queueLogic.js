// Logique pure de la file d'attente : identifiant, résumé et reconstruction des tuiles, déplacements.

const textOf = (node) => {
    if (!node) return '';
    if (typeof node === 'string') return node;
    if (node.simpleText) return node.simpleText;
    if (node.content) return node.content;
    return (node.runs || []).map((run) => run.text || '').join('');
};

export function videoIdOf(tile) {
    if (!tile) return null;
    return (tile.tileRenderer && tile.tileRenderer.contentId)
        || (tile.lockupViewModel && tile.lockupViewModel.contentId)
        || tile.contentId
        || null;
}

// Ce qu'il faut garder d'une tuile pour la retrouver plus tard : l'identifiant, le titre, la chaîne.
export function describeVideo(tile) {
    const id = videoIdOf(tile);
    if (!id) return null;
    if (tile.tileRenderer) {
        const meta = tile.tileRenderer.metadata && tile.tileRenderer.metadata.tileMetadataRenderer;
        const first = meta && meta.lines && meta.lines[0] && meta.lines[0].lineRenderer && meta.lines[0].lineRenderer.items && meta.lines[0].lineRenderer.items[0];
        return { id, title: textOf(meta && meta.title), channel: textOf(first && first.lineItemRenderer && first.lineItemRenderer.text) };
    }
    const meta = tile.lockupViewModel && tile.lockupViewModel.metadata && tile.lockupViewModel.metadata.lockupMetadataViewModel;
    const rows = meta && meta.metadata && meta.metadata.contentMetadataViewModel && meta.metadata.contentMetadataViewModel.metadataRows;
    const part = rows && rows[0] && rows[0].metadataParts && rows[0].metadataParts[0];
    return { id, title: textOf(meta && meta.title), channel: textOf(part && part.text) };
}

// Une tuile minimale, lisible par la file d'attente, à partir du résumé enregistré.
export function tileFor(video) {
    return {
        tileRenderer: {
            contentId: video.id,
            contentType: 'TILE_CONTENT_TYPE_VIDEO',
            metadata: {
                tileMetadataRenderer: {
                    title: { simpleText: video.title || video.id },
                    lines: [{ lineRenderer: { items: [{ lineItemRenderer: { text: { simpleText: video.channel || '' } } }] } }]
                }
            },
            header: { tileHeaderRenderer: { thumbnail: { thumbnails: [{ url: `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`, width: 480, height: 360 }] } } },
            onSelectCommand: { watchEndpoint: { videoId: video.id } },
            style: 'TILE_STYLE_YTLR_DEFAULT'
        }
    };
}

// Nouvelle liste avec l'élément déplacé de `delta` places (la liste d'origine n'est pas modifiée).
export function moveVideo(list, index, delta) {
    const target = index + delta;
    if (index < 0 || index >= list.length || target < 0 || target >= list.length || !delta) return list.slice();
    const copy = list.slice();
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    return copy;
}

export function removeVideo(list, index) {
    if (index < 0 || index >= list.length) return list.slice();
    const copy = list.slice();
    copy.splice(index, 1);
    return copy;
}

// Les résumés sans doublon, dans l'ordre.
export function uniqueVideos(videos) {
    const seen = {};
    return videos.filter((video) => video && video.id && !seen[video.id] && (seen[video.id] = true));
}
