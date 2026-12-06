// Repère la barre de lecture à ce qu'on en voit à l'écran : les noms de classes et de balises de YouTube
// changent à chaque version. La barre est la plus large des bandes fines du bas de l'écran ; la partie lue
// est l'élément collé à son bord gauche dont la largeur correspond au temps écoulé.
// Renvoie { track, played } (played vaut null si introuvable) ou null.
export function findBar(root, video, screen) {
    const fraction = video.currentTime / video.duration;
    let track = null;
    const divs = Array.prototype.slice.call(root.querySelectorAll('div'));
    divs.forEach((element) => {
        if (element.closest('.ttx-segments')) return;
        const rect = element.getBoundingClientRect();
        const slim = rect.height >= 2 && rect.height <= 40;
        const wide = rect.width >= screen.width * 0.5;
        const low = rect.top > screen.height * 0.4 && rect.bottom < screen.height * 0.92;
        if (!slim || !wide || !low) return;
        if (!track || rect.width > track.rect.width || (rect.width === track.rect.width && rect.height < track.rect.height)) track = { element, rect };
    });
    if (!track) return null;
    let played = null;
    if (fraction > 0.005 && fraction < 0.995) {
        const expected = track.rect.width * fraction;
        const tolerance = Math.max(6, track.rect.width * 0.02);
        divs.forEach((element) => {
            if (element === track.element || element.closest('.ttx-segments')) return;
            const rect = element.getBoundingClientRect();
            if (Math.abs(rect.left - track.rect.left) > 3 || rect.height < 2 || rect.height > 40) return;
            const error = Math.abs(rect.width - expected);
            if (error <= tolerance && (!played || error < played.error)) played = { element, error };
        });
    }
    return { track: track.element, played: played && played.element };
}
