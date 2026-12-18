// Classement de l'accueil d'après le temps regardé par chaîne. Logique pure.

const MAX_BONUS = 10;

// Nombre de places gagnées : 10 min regardées ≈ 2 places, 1 h ≈ 5, 10 h et plus = le maximum.
export function bonusFor(seconds, strength = 2) {
    if (!(seconds > 0)) return 0;
    return Math.min(MAX_BONUS, Math.log2(1 + seconds / 600) * strength);
}

// Les vidéos des chaînes les plus regardées remontent ; les autres gardent leur ordre relatif.
export function rankItems(items, secondsOf, strength = 2) {
    if (!Array.isArray(items) || items.length < 4) return items;
    return items
        .map((item, index) => ({ item, index, key: index - bonusFor(secondsOf(item), strength) }))
        .sort((a, b) => a.key - b.key || a.index - b.index)
        .map((entry) => entry.item);
}
