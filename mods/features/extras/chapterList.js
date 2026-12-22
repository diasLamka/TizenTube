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
    // Douze secondes après le début : les premiers plans sont souvent noirs.
    const frame = frameAt(board, chapter.time / 1000 + 12);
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

// Rangée horizontale au-dessus de la barre de lecture : Haut depuis la barre l'ouvre, comme le propose
// YouTube, Gauche et Droite parcourent, OK lance le chapitre, Bas ou Retour referment.
const CARDS = 5;
let strip = null;
let provider = null;

export function setStripProvider(get) {
    provider = get;
}

const currentIndex = (chapters) => {
    const video = document.querySelector('video');
    const now = video ? video.currentTime * 1000 : 0;
    return Math.max(0, chapters.filter((chapter) => chapter.time <= now).length - 1);
};

function renderStrip() {
    const { root, chapters, board, selected } = strip;
    const width = Math.round(window.innerWidth * 0.165);
    const height = Math.round(width * 9 / 16);
    const first = Math.max(0, Math.min(chapters.length - CARDS, selected - 2));
    const playing = currentIndex(chapters);
    while (root.firstChild) root.removeChild(root.firstChild);
    chapters.slice(first, first + CARDS).forEach((chapter, i) => {
        const on = first + i === selected;
        const card = element(root, `width:${width}px;margin:0 0.3vw;padding:0.4vw;border-radius:0.7vw;background:${on ? '#fff' : '#212121'};color:${on ? '#000' : '#fff'};`);
        const picture = element(card, `width:${width}px;height:${height}px;border-radius:0.5vw;overflow:hidden;background-color:#000;`);
        fillPicture(picture, board, chapter, width, height);
        element(card, 'font-size:1.2vw;height:1.6vw;margin-top:0.3vw;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;', chapter.name);
        element(card, `font-size:1.1vw;opacity:0.7;${first + i === playing ? 'border-bottom:3px solid #ff0033;' : 'border-bottom:3px solid transparent;'}`, formatDuration(Math.floor(chapter.time / 1000)));
    });
}

function closeStrip() {
    const current = strip;
    if (!current || current.closing) return;
    current.closing = true;
    current.root.parentNode.removeChild(current.root);
    // Le relâchement de la touche doit encore être absorbé.
    setTimeout(() => { strip = null; }, 300);
}

// La barre de lecture a-t-elle la main ?
const barFocused = () => !!document.querySelector('ytlr-progress-bar.zylon-focus, ytlr-progress-bar .zylon-focus');

// Chapitre visé par le curseur : pendant qu'on avance, ce n'est pas encore celui qui est lu.
function aimedIndex(chapters) {
    const current = document.querySelector('ytlr-watch-default [idomkey="current-chapter"]');
    if (current) {
        const left = current.getBoundingClientRect().left;
        const segment = Array.prototype.find.call(document.querySelectorAll('ytlr-watch-default [idomkey^="chapter-"]'),
            (element) => Math.abs(element.getBoundingClientRect().left - left) < 2);
        const index = segment ? Number(segment.getAttribute('idomkey').slice('chapter-'.length)) : -1;
        if (index >= 0 && index < chapters.length) return index;
    }
    return currentIndex(chapters);
}

function openStrip(event) {
    if (event.type !== 'keydown' || event.keyCode !== KEYS.up || document.querySelector('.ttx-overlay') || !barFocused()) return;
    const data = provider && provider();
    if (!data) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const root = document.createElement('div');
    root.className = 'ttx-strip ttx-overlay';
    root.setAttribute('style', 'position:fixed;left:0;width:100%;top:30%;height:32%;display:flex;align-items:center;justify-content:center;background:#0f0f0f;z-index:99998;font-family:Roboto,sans-serif;');
    strip = { root, chapters: data.chapters, board: parseStoryboard(data.spec), selected: aimedIndex(data.chapters), closing: false };
    document.body.appendChild(root);
    renderStrip();
}

function onStripKey(event) {
    event.preventDefault();
    event.stopImmediatePropagation();
    if (strip.closing || event.type !== 'keydown') return;
    const key = event.keyCode;
    if (key === KEYS.down || key === KEYS.back) return closeStrip();
    if (key === KEYS.ok) {
        if (event.repeat) return;
        seekTo(strip.chapters[strip.selected].time / 1000);
        return closeStrip();
    }
    if (key === KEYS.left) strip.selected = Math.max(0, strip.selected - 1);
    else if (key === KEYS.right) strip.selected = Math.min(strip.chapters.length - 1, strip.selected + 1);
    else return;
    renderStrip();
}

function onKey(event) {
    if (!active) {
        if (strip) onStripKey(event);
        else openStrip(event);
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
