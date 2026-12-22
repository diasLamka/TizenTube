// Réglages et géométrie du mini lecteur : coin, taille et couleur du cadre.
// Ce module ne dépend de rien d'autre, pour rester simple à tester.

export const PIP_CORNERS = ['bottomRight', 'topRight', 'topLeft', 'bottomLeft'];
export const PIP_SIZES = ['small', 'medium', 'large'];
export const PIP_COLORS = { white: '#e8e8e8', red: '#ff3b30', blue: '#3ea6ff', green: '#34c759', gray: '#272727' };

// Diviseur de la largeur de l'écran : « medium » est la taille d'origine du mini lecteur.
const DIVISORS = { small: 4.6, medium: 3.5, large: 2.7 };
// Marge autour du mini lecteur, en part de l'écran (celle d'origine : 3,4 %).
const MARGIN = 0.034;

export function nextOf(list, current) {
    const index = list.indexOf(current);
    return list[(index + 1) % list.length];
}

// Position et taille en pixels. Les coins du bas sont ceux d'origine.
export function pipLayout(corner, size, width, height) {
    const divisor = DIVISORS[size] || DIVISORS.medium;
    const w = width / divisor;
    const h = height / divisor;
    const marginX = width * MARGIN;
    const marginY = height * MARGIN;
    const right = corner === 'bottomRight' || corner === 'topRight';
    const bottom = corner === 'bottomRight' || corner === 'bottomLeft';
    return {
        width: w,
        height: h,
        left: right ? width - marginX - w : marginX,
        top: bottom ? height - marginY - h : marginY
    };
}

// Le rectangle est-il l'un des emplacements possibles du mini lecteur (4 coins, 3 tailles) ?
// Une vidéo d'accueil en aperçu ou un Short ont d'autres dimensions et ne sont jamais pris pour lui.
export function matchesPipLayout(rect, width, height) {
    return PIP_CORNERS.some((corner) => PIP_SIZES.some((size) => {
        const layout = pipLayout(corner, size, width, height);
        return Math.abs(rect.left - layout.left) <= 3 && Math.abs(rect.top - layout.top) <= 3
            && Math.abs(rect.width - layout.width) <= 3 && Math.abs(rect.height - layout.height) <= 3;
    }));
}

// Cette vidéo est-elle celle du mini lecteur ? La page l'a posée (applyPipLayout), ou, après un relancement de l'app,
// elle garde sa place : on la reconnaît alors à son emplacement exact.
export function isPipVideo(video, flag) {
    if (!video || !video.style.left || !video.style.top) return false;
    const rect = video.getBoundingClientRect();
    if (!rect.width || rect.width >= window.innerWidth / 2) return false;
    return matchesPipLayout(rect, window.innerWidth, window.innerHeight);
}

// Une page de lecture est ouverte : la vidéo doit être en grand, plus dans le mini lecteur.
export const isWatchPage = (hash) => /^#\/watch\b/.test(hash);

export function pipActive() {
    return isPipVideo(document.querySelector('video'), window.isPipPlaying);
}

// Les menus latéraux (celui du mini lecteur, ceux de YouTube) occupent le côté droit : pendant qu'ils sont ouverts,
// la vidéo se range à gauche.
let dodging = false;
let panelOpen = false;
// Rend vrai quand l'état change : la vidéo doit alors être replacée.
export const setPanelOpen = (value) => {
    const changed = panelOpen !== value;
    panelOpen = value;
    return changed;
};
export const setDodge = (value) => { dodging = value; };
export const isDodging = () => dodging;
export const visibleCorner = (corner) => dodging || panelOpen ? (corner.indexOf('top') === 0 ? 'topLeft' : 'bottomLeft') : corner;
