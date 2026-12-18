// Fonctions pures des listes : historique, recherches récentes, chapitres des commentaires, boîte de réception.

// Ajoute en tête, sans doublon (même clé), en gardant au plus `max` éléments.
export function pushRecent(list, entry, key, max) {
    const id = entry[key];
    return [entry].concat(list.filter((other) => other[key] !== id)).slice(0, max);
}

// « #/results?search_query=voiture » ou « #/search?query=voiture » -> « voiture ».
export function queryFromHash(hash) {
    const match = /\/(?:search|results)\?(?:[^#]*&)?(?:search_query|query|q)=([^&]+)/i.exec(String(hash || ''));
    if (!match) return null;
    try {
        const query = decodeURIComponent(match[1].replace(/\+/g, ' ')).trim();
        return query || null;
    } catch (error) {
        return null;
    }
}

const STAMP = /(?:^|\s|[(\[])((?:\d{1,2}:)?\d{1,2}:\d{2})(?:[)\]])?\s*[-–—:.)]?\s*(.{2,80})/;

function toSeconds(stamp) {
    return stamp.split(':').reduce((total, part) => total * 60 + Number(part), 0);
}

// Un commentaire qui contient au moins 3 horodatages croissants, un par ligne : ce sont des chapitres.
export function chaptersFromText(text) {
    if (typeof text !== 'string') return [];
    const chapters = [];
    for (const line of text.split(/\r?\n/)) {
        const match = STAMP.exec(line);
        if (!match) continue;
        const seconds = toSeconds(match[1]);
        const label = match[2].replace(/^\W+/, '').trim();
        if (!label) continue;
        if (chapters.length && seconds <= chapters[chapters.length - 1].seconds) continue;
        chapters.push({ seconds, label });
    }
    return chapters.length >= 3 ? chapters : [];
}

// Garde les vidéos non marquées « vues ».
export function unseenOnly(items, idOf, seen) {
    return items.filter((item) => {
        const id = idOf(item);
        return !id || !seen[id];
    });
}

// Marque des identifiants comme vus, en gardant les `max` plus récents.
export function markSeen(seen, ids, now, max) {
    const next = Object.assign({}, seen);
    ids.forEach((id) => { next[id] = now; });
    return Object.keys(next).sort((a, b) => next[b] - next[a]).slice(0, max).reduce((all, id) => { all[id] = next[id]; return all; }, {});
}
