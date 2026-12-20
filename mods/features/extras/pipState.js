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

// Cette vidéo est-elle celle du mini lecteur ? Sa position a été posée par applyPipLayout (pictureInPicture.js).
export function isPipVideo(video, flag) {
    if (!video) return false;
    // Après un relancement de l'app, la vidéo garde sa place sans que la page l'ait posée : left et top suffisent à la reconnaître.
    const placed = !!video.style.left && !!video.style.top;
    if (!placed && !flag) return false;
    const rect = video.getBoundingClientRect();
    // Pendant le passage en plein écran, la vidéo grandit avant que l'état ne change.
    return !!rect.width && rect.width < window.innerWidth / 2;
}

export function pipActive() {
    return isPipVideo(document.querySelector('video'), window.isPipPlaying);
}

// Le menu du mini lecteur occupe le côté droit : pendant qu'il est ouvert, la vidéo se range à gauche.
let dodging = false;
export const setDodge = (value) => { dodging = value; };
export const isDodging = () => dodging;
export const visibleCorner = (corner) => dodging ? (corner.indexOf('top') === 0 ? 'topLeft' : 'bottomLeft') : corner;
