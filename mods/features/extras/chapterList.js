// Rangée des chapitres : image, nom et horodatage, pilotée à la télécommande.
// Les images sont découpées dans les planches d'aperçus qui servent à l'avance rapide.
import { t } from 'i18next';
import { seekTo, formatDuration } from './player.js';
import { addStyle } from './playerBar.js';
import resolveCommand from '../../resolveCommand.js';

const KEYS = { ok: 13, back: 27, left: 37, up: 38, right: 39, down: 40 };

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

function element(parent, style, text) {
    const node = document.createElement('div');
    node.setAttribute('style', style);
    if (text !== undefined) node.textContent = text;
    parent.appendChild(node);
    return node;
}

// Vignette d'un chapitre pour les composants de YouTube, qui n'acceptent qu'une adresse : celle de la planche,
// suivie d'un repère que les règles ci-dessous traduisent en découpe.
export function pictureFor(spec, chapter) {
    const board = parseStoryboard(spec);
    if (!board) return null;
    const { columns, rows } = board;
    const tag = (column, row) => `ttx-f${column}-${row}-${columns}x${rows}`;
    const share = (index, count) => (count > 1 ? Math.round(index / (count - 1) * 10000) / 100 : 0);
    let css = '';
    for (let row = 0; row < rows; row++) {
        for (let column = 0; column < columns; column++) {
            css += `[style*="${tag(column, row)}"] { background-size: ${columns * 100}% ${rows * 100}% !important; background-position: ${share(column, columns)}% ${share(row, rows)}% !important; }`;
        }
    }
    addStyle(css);
    const frame = frameAt(board, chapter.time / 1000 + 12);
    return `${frame.url}#${tag(frame.column, frame.row)}`;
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

// Rangée horizontale au-dessus de la barre de lecture : Haut depuis la barre l'ouvre, comme le propose
// YouTube, Gauche et Droite parcourent, OK lance le chapitre, Bas ou Retour referment.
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

// Même présentation que la rangée de YouTube : le chapitre choisi au centre, grandes images, nom dessous,
// horodatage sous le seul chapitre choisi.
function renderStrip() {
    const { root, chapters, board, selected } = strip;
    const width = Math.round(window.innerWidth * 0.175);
    const height = Math.round(width * 9 / 16);
    const playing = currentIndex(chapters);
    while (root.firstChild) root.removeChild(root.firstChild);
    for (let index = selected - 3; index <= selected + 3; index++) {
        const chapter = chapters[index];
        const card = element(root, `width:${width}px;flex:none;margin:0 0.48vw;text-align:center;font-weight:bold;font-size:1.25vw;color:${index === selected ? '#fff' : '#aaa'};`);
        if (!chapter) continue;
        const picture = element(card, `width:${width}px;height:${height}px;border-radius:0.4vw;overflow:hidden;background-color:#000;`);
        fillPicture(picture, board, chapter, width, height);
        element(card, 'height:1.7vw;margin-top:1vw;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;', chapter.name);
        const time = index === selected ? formatDuration(Math.floor(chapter.time / 1000)) : '';
        element(card, `font-weight:normal;height:1.7vw;margin-top:0.2vw;color:${index === playing ? '#ff4e45' : '#fff'};`, time);
    }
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

function openStripNow() {
    if (strip || document.querySelector('.ttx-overlay')) return false;
    const data = provider && provider();
    if (!data) return false;
    const root = document.createElement('div');
    root.className = 'ttx-strip ttx-overlay';
    root.setAttribute('style', 'position:fixed;left:0;width:100%;top:30%;height:32%;display:flex;align-items:center;justify-content:center;background:#0f0f0f;z-index:99998;font-family:Roboto,sans-serif;');
    strip = { root, chapters: data.chapters, board: parseStoryboard(data.spec), selected: aimedIndex(data.chapters), closing: false };
    document.body.appendChild(root);
    renderStrip();
    return true;
}

function openStrip(event) {
    if (event.type !== 'keydown' || event.keyCode !== KEYS.up || !barFocused() || !openStripNow()) return;
    event.preventDefault();
    event.stopImmediatePropagation();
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
    if (strip) onStripKey(event);
    else openStrip(event);
}

['keydown', 'keypress', 'keyup'].forEach((type) => window.addEventListener(type, onKey, true));

// Après le choix d'un chapitre dans la liste de YouTube, son Retour quitte la vidéo (même sur les chapitres
// d'origine) : on ferme alors la liste et la description nous-mêmes.
const LIST_ITEM = 'ytlr-macro-markers-list-view-model ytlr-menu-item';
let picked = false;
let swallowBack = false;

function onListKey(event) {
    if (document.querySelector('.ttx-overlay')) return;
    if (event.type === 'keydown' && event.keyCode === KEYS.ok) {
        if (document.querySelector(`${LIST_ITEM}.zylon-focus, ${LIST_ITEM} .zylon-focus`)) picked = true;
        return;
    }
    if (event.keyCode !== KEYS.back) return;
    if (event.type === 'keydown') {
        swallowBack = picked && !!document.querySelector(LIST_ITEM);
        picked = false;
        if (swallowBack) {
            for (const targetId of ['engagement-panel-macro-markers-description-chapters', 'video-description-ep-identifier']) {
                resolveCommand({ changeEngagementPanelVisibilityAction: { targetId, visibility: 'ENGAGEMENT_PANEL_VISIBILITY_HIDDEN' } });
            }
        }
    }
    if (!swallowBack) return;
    event.preventDefault();
    event.stopImmediatePropagation();
}

for (const type of ['keydown', 'keypress', 'keyup']) window.addEventListener(type, onListKey, true);
