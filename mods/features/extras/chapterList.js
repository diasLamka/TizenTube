// Liste verticale des chapitres : image, nom et horodatage, pilotée à la télécommande.
// Les images sont découpées dans les planches d'aperçus qui servent à l'avance rapide.
import { t } from 'i18next';
import { seekTo, formatDuration } from './player.js';

const KEYS = { ok: 13, back: 27, left: 37, up: 38, right: 39, down: 40 };
const VISIBLE = 5;

// « base|l#h#nombre#colonnes#lignes#intervalle#nom#signature|… » : un bloc par définition.
export function parseStoryboard(spec) {
    const parts = String(spec || '').split('|');
    const levels = parts.slice(1).map((part, level) => {
        const [width, height, count, columns, rows, interval, name, signature] = part.split('#');
        return { level, width: +width, height: +height, count: +count, columns: +columns, rows: +rows, interval: +interval, name, signature };
    }).filter((l) => l.interval > 0 && l.columns > 0 && l.rows > 0);
    const chosen = levels.find((l) => l.width >= 120) || levels[levels.length - 1];
    return chosen ? Object.assign({ base: parts[0] }, chosen) : null;
}

export function frameAt(board, seconds) {
    const index = Math.max(0, Math.min(board.count - 1, Math.floor(seconds * 1000 / board.interval)));
    const perSheet = board.columns * board.rows;
    const sheet = board.name.replace('$M', String(Math.floor(index / perSheet)));
    const url = board.base.replace('$L', String(board.level)).replace('$N', sheet);
    return {
        url: `${url}${url.indexOf('?') === -1 ? '?' : '&'}sigh=${board.signature}`,
        column: index % board.columns,
        row: Math.floor((index % perSheet) / board.columns)
    };
}

let active = null;

function element(parent, style, text) {
    const node = document.createElement('div');
    node.setAttribute('style', style);
    if (text !== undefined) node.textContent = text;
    parent.appendChild(node);
    return node;
}

// Image du chapitre : la case voulue de la planche d'aperçus.
function fillPicture(picture, board, chapter, width, height) {
    if (!board) return;
    // Cinq secondes après le début : le tout premier plan est souvent noir.
    const frame = frameAt(board, chapter.time / 1000 + 5);
    picture.style.backgroundImage = `url("${frame.url}")`;
    picture.style.backgroundRepeat = 'no-repeat';
    picture.style.backgroundSize = `${width * board.columns}px ${height * board.rows}px`;
    picture.style.backgroundPosition = `${-width * frame.column}px ${-height * frame.row}px`;
}

function render() {
    const { list, chapters, board, selected } = active;
    const first = Math.max(0, Math.min(chapters.length - VISIBLE, selected - 2));
    const width = Math.round(window.innerWidth * 0.13);
    const height = Math.round(width * 9 / 16);
    while (list.firstChild) list.removeChild(list.firstChild);
    chapters.slice(first, first + VISIBLE).forEach((chapter, i) => {
        const focused = first + i === selected;
        const row = element(list, `display:flex;align-items:center;padding:0.5vw;margin-bottom:0.4vw;border-radius:0.8vw;background:${focused ? '#fff' : '#272727'};color:${focused ? '#000' : '#fff'};`);
        const picture = element(row, `width:${width}px;height:${height}px;flex:none;margin-right:1vw;border-radius:0.5vw;overflow:hidden;background-color:#000;`);
        fillPicture(picture, board, chapter, width, height);
        const text = element(row, 'flex:1;');
        element(text, 'font-size:1.4vw;margin-bottom:0.4vw;', chapter.name);
        element(text, 'font-size:1.2vw;opacity:0.7;', formatDuration(Math.floor(chapter.time / 1000)));
    });
}

function close() {
    const current = active;
    if (!current || current.closing) return;
    current.closing = true;
    current.root.parentNode.removeChild(current.root);
    // Le relâchement de la touche doit encore être absorbé.
    setTimeout(() => { active = null; }, 300);
}

// Rangée horizontale affichée avec le panneau « Description », sous l'aperçu de la vidéo.
// Gauche la prend en main ; Haut ou Retour rendent la main au panneau.
const CARDS = 4;
let strip = null;

const currentIndex = (chapters) => {
    const video = document.querySelector('video');
    const now = video ? video.currentTime * 1000 : 0;
    return Math.max(0, chapters.filter((chapter) => chapter.time <= now).length - 1);
};

function renderStrip() {
    const { root, chapters, board, selected, focused } = strip;
    const width = Math.round(window.innerWidth * 0.14);
    const height = Math.round(width * 9 / 16);
    const first = Math.max(0, Math.min(chapters.length - CARDS, selected - 1));
    while (root.firstChild) root.removeChild(root.firstChild);
    chapters.slice(first, first + CARDS).forEach((chapter, i) => {
        const on = focused && first + i === selected;
        const card = element(root, `width:${width}px;margin-right:0.6vw;padding:0.3vw;border-radius:0.6vw;background:${on ? '#fff' : 'transparent'};color:${on ? '#000' : '#fff'};`);
        const picture = element(card, `width:${width}px;height:${height}px;border-radius:0.4vw;overflow:hidden;background-color:#000;border-bottom:${first + i === currentIndex(chapters) ? '3px solid #ff0033' : '3px solid transparent'};`);
        fillPicture(picture, board, chapter, width, height);
        element(card, 'font-size:1.1vw;height:1.4vw;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;', chapter.name);
        element(card, 'font-size:1vw;opacity:0.7;', formatDuration(Math.floor(chapter.time / 1000)));
    });
}

export function hideChapterStrip() {
    if (!strip) return;
    strip.root.parentNode.removeChild(strip.root);
    strip = null;
}

export function showChapterStrip(videoId, chapters, spec) {
    if (strip && strip.videoId === videoId) {
        if (!strip.focused && strip.selected !== currentIndex(chapters)) {
            strip.selected = currentIndex(chapters);
            renderStrip();
        }
        return;
    }
    hideChapterStrip();
    const root = document.createElement('div');
    root.className = 'ttx-strip';
    root.setAttribute('style', 'position:fixed;left:2.6vw;bottom:0.4vw;display:flex;z-index:99998;font-family:Roboto,sans-serif;');
    strip = { videoId, root, chapters, board: parseStoryboard(spec), selected: currentIndex(chapters), focused: false };
    document.body.appendChild(root);
    renderStrip();
}

function onStripKey(event) {
    const key = event.keyCode;
    if (!strip.focused && key !== KEYS.left) return;
    if (!strip.focused && event.type !== 'keydown') return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.type !== 'keydown') return;
    if (!strip.focused) strip.focused = true;
    else if (key === KEYS.left) strip.selected = Math.max(0, strip.selected - 1);
    else if (key === KEYS.right) strip.selected = Math.min(strip.chapters.length - 1, strip.selected + 1);
    else if (key === KEYS.up || key === KEYS.back) strip.focused = false;
    else if (key === KEYS.ok) seekTo(strip.chapters[strip.selected].time / 1000);
    else return;
    renderStrip();
}

function onKey(event) {
    if (!active) {
        if (strip) onStripKey(event);
        return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    if (active.closing || event.type !== 'keydown') return;
    const key = event.keyCode;
    if (key === KEYS.back) return close();
    if (key === KEYS.ok) {
        if (event.repeat) return;
        seekTo(active.chapters[active.selected].time / 1000);
        return close();
    }
    if (key === KEYS.up) active.selected = Math.max(0, active.selected - 1);
    else if (key === KEYS.down) active.selected = Math.min(active.chapters.length - 1, active.selected + 1);
    else return;
    render();
}

['keydown', 'keypress', 'keyup'].forEach((type) => window.addEventListener(type, onKey, true));

export function openChapterList(chapters, spec) {
    if (active || !chapters.length) return;
    const root = document.createElement('div');
    root.className = 'ttx-chapters ttx-overlay';
    root.setAttribute('style', 'position:fixed;right:0;top:0;width:36%;height:100%;z-index:99999;background:#0f0f0f;color:#fff;font-family:Roboto,sans-serif;padding:1.5vw;box-sizing:border-box;');
    element(root, 'font-size:2vw;margin-bottom:1vw;', t('player.chapters.title'));
    const list = element(root, '');
    const video = document.querySelector('video');
    const now = video ? video.currentTime * 1000 : 0;
    const selected = Math.max(0, chapters.filter((chapter) => chapter.time <= now).length - 1);
    active = { root, list, chapters, board: parseStoryboard(spec), selected, closing: false };
    document.body.appendChild(root);
    render();
}
