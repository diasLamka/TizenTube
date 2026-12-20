// Images d'aperçu (« storyboard ») d'une vidéo : des planches de vignettes décrites par une chaîne du lecteur.
// Format : « base|largeur#hauteur#nombre#colonnes#lignes#intervalle#nom#signature|… », un niveau de qualité par segment.

export function parseStoryboard(spec, duration) {
    if (typeof spec !== 'string' || !spec) return [];
    const parts = spec.split('|');
    const base = parts.shift();
    return parts.map((part, level) => {
        const [width, height, count, columns, rows, interval, name, signature] = part.split('#');
        const frames = Number(count);
        const perSheet = Number(columns) * Number(rows);
        const ms = Number(interval);
        if (!(Number(width) > 0) || !(Number(height) > 0) || !(frames > 0) || !(perSheet > 0)) return null;
        return {
            width: Number(width), height: Number(height), frames, columns: Number(columns), rows: Number(rows),
            // Intervalle à 0 : les vignettes se partagent toute la durée.
            interval: ms > 0 ? ms / 1000 : duration / frames,
            url: base.replace('$L', String(level)).replace('$N', name || '') + (signature ? `&sigh=${encodeURIComponent(signature)}` : '')
        };
    }).filter(Boolean);
}

// La plus petite qualité assez large pour être lisible une fois affichée en grand.
export function pickLevel(levels, minWidth = 160) {
    const sorted = levels.slice().sort((a, b) => a.width - b.width);
    return sorted.filter((level) => level.width >= minWidth)[0] || sorted[sorted.length - 1] || null;
}

// Planche, colonne et ligne de la vignette qui correspond à un instant.
export function frameAt(level, seconds) {
    const index = Math.max(0, Math.min(level.frames - 1, Math.floor(seconds / level.interval)));
    const perSheet = level.columns * level.rows;
    const inSheet = index % perSheet;
    return { sheet: Math.floor(index / perSheet), column: inSheet % level.columns, row: Math.floor(inSheet / level.columns) };
}

export const sheetUrl = (level, sheet) => level.url.replace('$M', String(sheet));
