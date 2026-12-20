// Coins arrondis du mini lecteur.
// Sur Android la vidéo est dessinée par le système, qui peut ignorer l'arrondi de la page :
// un cadre arrondi, posé par-dessus, recouvre donc aussi les coins.

// Rayon et épaisseur en centièmes de largeur d'écran. L'épaisseur doit dépasser
// 0,42 fois le rayon pour que les coins carrés restent entièrement cachés.
const RADIUS = 1.4;
const BORDER = 0.65;

let frame = null;
let reported = false;
let rounded = null;

function pipRect(video) {
    if (!video) return null;
    // Le mini lecteur place la vidéo en bas à droite (pictureInPicture.js) ; le drapeau isPipPlaying peut être remis à faux entre-temps.
    const placed = video.style.left === '68vw' && video.style.top === '68vh';
    if (!placed && !window.isPipPlaying) return null;
    const rect = video.getBoundingClientRect();
    // Pendant le passage en plein écran, la vidéo grandit avant que l'état ne change.
    return rect.width && rect.width < window.innerWidth / 2 ? rect : null;
}

let debugBadge = null;
function debug() {
    if (!debugBadge) {
        debugBadge = document.createElement('div');
        debugBadge.setAttribute('style', 'position:absolute;left:0;top:92%;z-index:99999;padding:4px 8px;background:rgba(200,0,0,0.9);color:#fff;font:24px monospace;pointer-events:none;max-width:1200px;');
        document.body.appendChild(debugBadge);
    }
    const videos = document.querySelectorAll('video');
    const v = videos[0];
    const b = v && v.getBoundingClientRect();
    let sha = '?'; try { sha = (localStorage.getItem('ttx_live_sha') || '-').slice(0, 7); } catch (e) { /* sans importance */ }
    debugBadge.textContent = `v${sha} PIP debug n=${videos.length} flag=${window.isPipPlaying} left=${v && v.style.left} top=${v && v.style.top} rect=${b ? [b.left, b.top, b.width, b.height].map(Math.round).join(',') : '-'} frame=${frame ? frame.style.display : 'none'} win=${window.innerWidth}`;
}

function update() {
    debug();
    const video = document.querySelector('video');
    const rect = pipRect(video);
    if (rect && !reported) {
        reported = true;
        const box = video && video.getBoundingClientRect();
        const note = document.createElement('div');
        note.setAttribute('style', 'position:fixed;left:1vw;top:1vw;z-index:99999;padding:0.6vw 1vw;background:#c00;color:#fff;font:2vw Roboto,sans-serif;');
        note.textContent = 'Mini lecteur - ' + `cadre actif / drapeau ${window.isPipPlaying} / video ${box ? Math.round(box.left) + ',' + Math.round(box.top) + ' ' + Math.round(box.width) + 'x' + Math.round(box.height) : '?'} / ecran ${window.innerWidth}x${window.innerHeight}`;
        document.body.appendChild(note);
        setTimeout(() => note.remove(), 60000);
    }
    if (!rect) reported = false;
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
    if (!frame) {
        frame = document.createElement('div');
        frame.id = 'ttx-pip-frame';
        document.body.appendChild(frame);
    }
    const border = BORDER * unit;
    const style = `position:fixed;display:block;box-sizing:border-box;pointer-events:none;z-index:9997;left:${rect.left - border}px;top:${rect.top - border}px;width:${rect.width + 2 * border}px;height:${rect.height + 2 * border}px;border:${border}px solid #272727;border-radius:${(RADIUS + BORDER) * unit}px;box-shadow:0 ${0.4 * unit}px ${1.6 * unit}px rgba(0,0,0,0.6);`;
    if (frame.ttxStyle !== style) {
        frame.ttxStyle = style;
        frame.setAttribute('style', style);
    } else frame.style.display = 'block';
}

function safeUpdate() {
    try { update(); } catch (error) {
        try { if (!debugBadge) debug(); } catch (inner) { /* rien de plus à tenter */ }
        if (debugBadge) debugBadge.textContent = 'PIP erreur : ' + (error && error.message);
    }
}
setInterval(safeUpdate, 200);
['playing', 'loadedmetadata', 'emptied'].forEach((type) => document.addEventListener(type, update, true));
window.addEventListener('hashchange', update);

// Diagnostic : prouve que ce module est chargé et que l'affichage au-dessus de la page fonctionne.
setTimeout(() => {
    try {
        const host = document.getElementById('tizentube-clock') || document.body;
        const mark = document.createElement('div');
        mark.setAttribute('style', 'position:absolute;left:0;top:60%;z-index:99999;background:#c00;color:#fff;font:28px monospace;padding:6px 12px;');
        mark.textContent = 'pipCorners charge ' + (window.localStorage.getItem('ttx_live_sha') || '?').slice(0, 7) + (host.id ? ' (horloge)' : ' (body)');
        host.appendChild(mark);
        setTimeout(() => mark.remove(), 120000);
    } catch (error) { /* diagnostic seulement */ }
}, 4000);
