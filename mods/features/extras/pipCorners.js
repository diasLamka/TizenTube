// Coins arrondis du mini lecteur.
// Sur Android la vidéo est dessinée par le système, qui peut ignorer l'arrondi de la page :
// un cadre arrondi, posé par-dessus, recouvre donc aussi les coins.
//
// Constaté sur le stick : un élément en position fixe, ajouté directement à la page, n'est pas affiché.
// Seuls s'affichent ceux qui sont placés dans un conteneur en position absolue, comme celui de l'horloge.
// Le cadre est donc rangé dans ce conteneur, avec des coordonnées relatives à lui.

// Rayon et épaisseur en centièmes de largeur d'écran. L'épaisseur doit dépasser
// 0,42 fois le rayon pour que les coins carrés restent entièrement cachés.
const RADIUS = 1.4;
const BORDER = 0.65;

let host = null;
let frame = null;
let rounded = null;

function overlayHost() {
    const clock = document.getElementById('tizentube-clock');
    if (clock) {
        // L'interface de YouTube recouvre les éléments sans z-index : le conteneur passe au premier plan.
        clock.style.zIndex = '2147483646';
        clock.style.pointerEvents = 'none';
        return clock;
    }
    if (host && host.isConnected) return host;
    host = document.createElement('div');
    host.id = 'ttx-overlay-host';
    host.style.cssText = 'position:absolute;height:45rem;width:80rem;top:50%;left:50%;margin-top:-22.5rem;margin-left:-40rem;pointer-events:none;z-index:2147483646;';
    document.body.appendChild(host);
    return host;
}

function pipRect(video) {
    if (!video) return null;
    // Le mini lecteur place la vidéo en bas à droite (pictureInPicture.js) ; le drapeau isPipPlaying peut être remis à faux entre-temps.
    const placed = video.style.left === '68vw' && video.style.top === '68vh';
    if (!placed && !window.isPipPlaying) return null;
    const rect = video.getBoundingClientRect();
    // Pendant le passage en plein écran, la vidéo grandit avant que l'état ne change.
    return rect.width && rect.width < window.innerWidth / 2 ? rect : null;
}

let note = null;
function debug(parent) {
    if (!note) {
        note = document.createElement('div');
        note.style.cssText = 'position:absolute;left:300px;top:0;z-index:9999;background:#c00;color:#fff;font:20px monospace;padding:4px 8px;max-width:1400px;';
    }
    if (note.parentNode !== parent) parent.appendChild(note);
    const v = document.querySelector('video');
    const c = v && getComputedStyle(v);
    const p1 = v && v.parentElement;
    const pc = p1 && getComputedStyle(p1);
    const pr = p1 && p1.getBoundingClientRect();
    note.textContent = v ? `style=[${v.style.cssText}] tf=${c.transform} fit=${c.objectFit} pad=${c.padding} bdr=${c.borderWidth} zoom=${c.zoom} | parent=${p1.tagName} ${[pr.left, pr.top, pr.width, pr.height].map(Math.round)} tf=${pc.transform} ov=${pc.overflow} rad=${pc.borderRadius}` : 'no video';
}

function update() {
    const video = document.querySelector('video');
    const rect = pipRect(video);
    const unit = window.innerWidth / 100;

    if (rounded && (!rect || rounded !== video)) {
        rounded.style.removeProperty('border-radius');
        rounded = null;
    }
    if (!rect) {
        if (frame) frame.style.display = 'none';
        return;
    }
    if (!rounded) {
        rounded = video;
        video.style.setProperty('border-radius', `${RADIUS * unit}px`, 'important');
    }
    const parent = overlayHost();
    debug(parent);
    if (!frame) {
        frame = document.createElement('div');
        frame.id = 'ttx-pip-frame';
    }
    if (frame.parentNode !== parent) parent.appendChild(frame);
    const origin = parent.getBoundingClientRect();
    const border = BORDER * unit;
    const style = `position:absolute;display:block;box-sizing:border-box;pointer-events:none;z-index:9997;left:${rect.left - origin.left - border}px;top:${rect.top - origin.top - border}px;width:${rect.width + 2 * border}px;height:${rect.height + 2 * border}px;border:${border}px solid #272727;border-radius:${(RADIUS + BORDER) * unit}px;box-shadow:0 ${0.4 * unit}px ${1.6 * unit}px rgba(0,0,0,0.6);`;
    if (frame.ttxStyle !== style) {
        frame.ttxStyle = style;
        frame.style.cssText = style;
    } else frame.style.display = 'block';
}

function safeUpdate() {
    try { update(); } catch (error) { /* un échec ne doit pas gêner la lecture */ }
}

setInterval(safeUpdate, 200);
['playing', 'loadedmetadata', 'emptied'].forEach((type) => document.addEventListener(type, safeUpdate, true));
window.addEventListener('hashchange', safeUpdate);
