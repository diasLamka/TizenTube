// Barre de lecture : couleur, épaisseur, temps restant et heure de fin.
import { t } from 'i18next';
import { configRead, configChangeEmitter } from '../../config.js';
import { findBar } from './barGeometry.js';
import { currentVideo, formatDuration, onWatchPage, visibleTimeLabel } from './player.js';

export const BAR_COLORS = ['default', '#ff0033', '#ff9100', '#ffd600', '#2ba640', '#3ea6ff', '#b388ff', '#ff5fa2', 'gradient'];
export const BAR_SIZES = [0.5, 1, 2, 3];

const COLOR_NAMES = {
    'default': 'default', '#ff0033': 'red', '#ff9100': 'orange', '#ffd600': 'yellow',
    '#2ba640': 'green', '#3ea6ff': 'blue', '#b388ff': 'purple', '#ff5fa2': 'pink', 'gradient': 'gradient'
};
const SIZE_NAMES = { 0.5: 'thin', 1: 'normal', 2: 'thick', 3: 'thicker' };

export const SHADE_CHOICES = ['default', 'light', 'none'];
export const shadeLabel = (shade) => t(`extras.bar.shades.${SHADE_CHOICES.indexOf(shade) === -1 ? 'default' : shade}`);

const SHADES = { light: 'linear-gradient(rgba(0,0,0,0) 45%, rgba(0,0,0,0.6) 95%)', none: 'none' };

export const isHexColor = (color) => /^#[0-9a-f]{6}$/i.test(color);

export const barColorLabel = (color) => COLOR_NAMES[color] ? t(`extras.bar.colors.${COLOR_NAMES[color]}`)
    : isHexColor(color) ? color.toUpperCase() : t('extras.bar.colors.default');

// Une couleur unie, ou le dégradé qui suit la progression.
const isPaint = (color) => color === 'gradient' || isHexColor(color);
// Repères du dégradé : position sur la barre (0 à 1) et couleur.
const STOPS = [[0, [62, 166, 255]], [0.35, [179, 136, 255]], [0.65, [255, 95, 162]], [1, [255, 0, 51]]];

function colorAt(position) {
    const next = Math.max(1, STOPS.findIndex((stop) => stop[0] >= position));
    const from = STOPS[next - 1];
    const to = STOPS[next];
    const ratio = Math.min(1, Math.max(0, (position - from[0]) / (to[0] - from[0])));
    return `rgb(${from[1].map((value, i) => Math.round(value + (to[1][i] - value) * ratio)).join(', ')})`;
}

// Portion du dégradé comprise entre deux positions de la barre.
function slice(start, end) {
    const inner = STOPS.filter((stop) => stop[0] > start && stop[0] < end)
        .map((stop) => `${colorAt(stop[0])} ${Math.round((stop[0] - start) / (end - start) * 100)}%`);
    return `linear-gradient(90deg, ${[colorAt(start)].concat(inner, colorAt(end)).join(', ')})`;
}

// Cobalt ignore « background-attachment » : avec des chapitres, chaque élément reçoit sa propre tranche,
// pour que le dégradé reste continu du début à la fin de la barre.
const SLICE = 'data-ttx-slice';
let sliceCss = '';

function paintSlices(watch, elements) {
    const rects = Array.prototype.map.call(watch.querySelectorAll('[idomkey^="chapter-"]'), (e) => e.getBoundingClientRect());
    const left = Math.min.apply(null, rects.map((r) => r.left));
    const width = Math.max.apply(null, rects.map((r) => r.right)) - left;
    if (!(width > 0)) return;
    const css = elements.map((element, i) => {
        const rect = element.getBoundingClientRect();
        element.setAttribute(SLICE, String(i));
        return `[${FLAG}][${SLICE}="${i}"] { background-image: ${slice((rect.left - left) / width, (rect.right - left) / width)} !important; }`;
    }).join('\n');
    if (sliceCss !== css) {
        sliceCss = css;
        applyStyle();
    }
}

// Couleur essayée dans le sélecteur, avant d'être choisie.
let preview = null;
export function previewBarColor(color) {
    preview = color;
    applyStyle();
}
export const barSizeLabel = (size) => t(`extras.bar.sizes.${SIZE_NAMES[size] || 'normal'}`);

// YouTube réécrit le style en ligne de la barre à chaque image : une couleur posée en ligne clignote.
// On marque donc les éléments par un attribut (que YouTube ne touche pas) et le style est une règle CSS.
const FLAG = 'data-ttx-bar';
const SIZE_FLAG = 'data-ttx-size';

function barStyle() {
    const color = preview || configRead('progressBarColor');
    const size = Number(configRead('progressBarSize'));
    let css = '';
    if (isHexColor(color)) css += `[${FLAG}] { background: ${color} !important; background-image: none !important; }`;
    if (isPaint(color)) css += `[${IDLE}] { background: rgba(255, 255, 255, 0.3) !important; }`;
    if (color === 'gradient') css += `[${FLAG}] { background-image: ${slice(0, 1)} !important; }`;
    if (size !== 1 && BAR_SIZES.indexOf(size) !== -1) css += `[${SIZE_FLAG}] { transform: scaleY(${size}) !important; }`;
    const shade = SHADES[configRead('controlsShade')];
    if (shade) css += `ytlr-watch-default [idomkey="shadow"] { background: ${shade} !important; }`;
    return css;
}

// La barre est repérée à l'écran (voir barGeometry.js), pas par les noms de classes de YouTube.
function unmark(attribute, keep) {
    Array.prototype.forEach.call(document.querySelectorAll('[' + attribute + ']'), (element) => {
        if (keep.indexOf(element) === -1) element.removeAttribute(attribute);
    });
}

let bar = null;

// Pendant qu'on avance ou recule, YouTube dessine la position visée dans un autre affichage, avec une barre rouge :
// ses éléments rouges reçoivent la couleur choisie. Le balayage ne tourne que peu après une touche.
const extra = new Set();
let lastKeyAt = 0;
window.addEventListener('keydown', () => { lastKeyAt = Date.now(); }, true);

// La barre visée est un dégradé (image de fond) rouge, pas une couleur de fond unie : on regarde les deux.
function isRed(style) {
    const found = ((style.backgroundColor || '') + ' ' + (style.backgroundImage || '')).match(/rgba?\(\s*\d+\s*,\s*\d+\s*,\s*\d+/g) || [];
    return found.some((color) => {
        const channels = color.match(/\d+/g);
        return Number(channels[0]) >= 170 && Number(channels[1]) <= 90 && Number(channels[2]) <= 110;
    });
}

function scanScrub() {
    const watch = document.querySelector('ytlr-watch-default');
    const video = document.querySelector('video');
    const wantColor = isPaint(preview || configRead('progressBarColor'));
    if (!wantColor || !watch || !video || !video.duration || !isFinite(video.duration) || Date.now() - lastKeyAt > 4000) {
        extra.clear();
        return;
    }
    const found = findBar(watch, video, { width: window.innerWidth, height: window.innerHeight });
    if (!found) return;
    const track = found.track.getBoundingClientRect();
    Array.prototype.forEach.call(watch.querySelectorAll('div'), (element) => {
        if (element === found.track || element.hasAttribute(FLAG) || element.closest('.ttx-segments') || /chapter/.test(element.getAttribute('idomkey') || '')) return;
        const rect = element.getBoundingClientRect();
        if (Math.abs(rect.left - track.left) > 3 || Math.abs(rect.top - track.top) > 40 || rect.height < 2 || rect.height > 40 || rect.width < 1 || rect.width > track.width + 3) return;
        if (!isRed(window.getComputedStyle(element))) return;
        element.setAttribute(FLAG, '1');
        extra.add(element);
    });
}

// La barre déjà trouvée est-elle toujours la bonne ? Deux mesures, au lieu de parcourir toute la page.
function stillRight(video) {
    if (!bar || !bar.track.isConnected || !bar.played || !bar.played.isConnected) return false;
    const width = bar.track.getBoundingClientRect().width;
    return Math.abs(bar.played.getBoundingClientRect().width - width * (video.currentTime / video.duration)) <= Math.max(8, width * 0.03);
}

// Avec des chapitres, la barre est faite d'un élément par chapitre. La couleur va jusqu'au curseur et pas
// plus loin : les chapitres finis avant lui, puis la partie lue du chapitre en cours. Les autres sont remis en
// gris, sinon YouTube y laisse du blanc ou du rouge quand on avance ou recule.
const IDLE = 'data-ttx-idle';

function chapterFills(watch) {
    const current = watch.querySelector('[idomkey="current-chapter"]');
    const segments = Array.prototype.slice.call(watch.querySelectorAll('[idomkey^="chapter-"]'));
    if (!current || !segments.length) return [];
    const limit = current.getBoundingClientRect().left;
    const played = segments.filter((element) => {
        element.removeAttribute(SLICE);
        const done = element.getBoundingClientRect().right <= limit + 1;
        if (done) element.removeAttribute(IDLE);
        else {
            element.removeAttribute(FLAG);
            element.setAttribute(IDLE, '1');
        }
        return done;
    });
    return played.concat(current);
}

// Au changement de chapitre, YouTube repeint en rouge : on recolore aussitôt, avant l'affichage,
// sans attendre la prochaine vérification.
let observed = null;
let observer = null;

function paintChapters(watch) {
    const color = preview || configRead('progressBarColor');
    if (!isPaint(color)) return;
    const fills = chapterFills(watch);
    fills.forEach((element) => element.setAttribute(FLAG, '1'));
    if (fills.length && color === 'gradient') paintSlices(watch, fills);
}

function watchChapters(watch) {
    if (watch === observed || typeof MutationObserver !== 'function') return;
    if (observer) observer.disconnect();
    observed = watch;
    observer = new MutationObserver((mutations) => {
        const concerned = mutations.some((mutation) => mutation.type === 'childList'
            || /chapter/.test(mutation.target.getAttribute('idomkey') || ''));
        if (concerned) paintChapters(watch);
    });
    observer.observe(watch, { subtree: true, childList: true, attributes: true, attributeFilter: ['style', 'class'] });
}

function recolorBar() {
    const video = document.querySelector('video');
    const watch = document.querySelector('ytlr-watch-default');
    const size = Number(configRead('progressBarSize'));
    const wantColor = isPaint(preview || configRead('progressBarColor'));
    const wantSize = size !== 1 && BAR_SIZES.indexOf(size) !== -1;
    const playing = (wantColor || wantSize) && watch && video && isFinite(video.duration) && video.duration;
    // Commandes cachées : la barre n'est pas à l'écran, rien à faire pendant que la vidéo joue.
    if (playing && watch.getAttribute('hybridnavfocusable') === 'true') return;
    if (!playing) bar = null;
    else if (!stillRight(video)) bar = findBar(watch, video, { width: window.innerWidth, height: window.innerHeight });
    // Les segments de SponsorBlock suivent la barre : même agrandissement, sinon ils restent fins.
    const sized = bar && wantSize ? [bar.track].concat(Array.prototype.slice.call(document.querySelectorAll('.ttx-segments'))) : [];
    if (watch) watchChapters(watch);
    const chapterBar = wantColor && playing ? chapterFills(watch) : [];
    const colored = chapterBar.length ? chapterBar : bar && wantColor && bar.played ? [bar.played] : [];
    // Remis à normal : tout ce qui a été marqué et ne l'est plus perd son marquage, rien d'autre à défaire.
    unmark(FLAG, colored.concat(Array.from(extra).filter((element) => element.isConnected)));
    unmark(SIZE_FLAG, sized);
    if (!chapterBar.length) unmark(IDLE, []);
    colored.forEach((element) => element.setAttribute(FLAG, '1'));
    if (chapterBar.length && (preview || configRead('progressBarColor')) === 'gradient') paintSlices(watch, chapterBar);
    sized.forEach((element) => element.setAttribute(SIZE_FLAG, '1'));
}

// La page interdit les balises <style> sans autorisation (« Refused to apply inline style ») : une règle posée
// ainsi est ignorée. Une feuille de style construite par script n'est pas concernée ; à défaut, une balise
// <style> portant l'autorisation d'une balise existante.
let sheet = null;
let style = null;

// Règles d'autres modules, ajoutées à la même feuille : la seule que la TV relit de façon sûre.
let otherCss = '';

export function addStyle(css) {
    if (otherCss.indexOf(css) !== -1) return;
    otherCss += css;
    applyStyle();
}

function applyStyle() {
    const gradient = (preview || configRead('progressBarColor')) === 'gradient';
    const css = barStyle() + (gradient ? sliceCss : '') + otherCss;
    if (sheet === null) {
        sheet = false;
        try {
            if (typeof CSSStyleSheet === 'function' && 'adoptedStyleSheets' in document) {
                const created = new CSSStyleSheet();
                document.adoptedStyleSheets = Array.prototype.slice.call(document.adoptedStyleSheets).concat(created);
                sheet = created;
            }
        } catch (error) { sheet = false; }
    }
    if (sheet) sheet.replaceSync(css);
    else {
        if (!style) {
            style = document.createElement('style');
            style.id = 'ttx-bar';
            const existing = document.querySelector('style[nonce]');
            if (existing && existing.nonce) style.setAttribute('nonce', existing.nonce);
            (document.head || document.body).appendChild(style);
        }
        style.textContent = css;
    }
    recolorBar();
}

function formatTime(date) {
    const twelve = configRead('isClock12HourFormat');
    const hours = twelve ? date.getHours() % 12 || 12 : date.getHours();
    const suffix = twelve ? (date.getHours() >= 12 ? ' PM' : ' AM') : '';
    return `${('0' + hours).slice(-2)}:${('0' + date.getMinutes()).slice(-2)}${suffix}`;
}

let info = null;

// Durée restante occupée par les passages que SponsorBlock sautera tout seul.
export function skippedAhead(handler, videoId, from, duration) {
    if (!handler || handler.videoID !== videoId || !handler.segments) return 0;
    const spans = handler.segments
        .filter((s) => s.category !== 'poi_highlight'
            && handler.skippableCategories.indexOf(s.category) !== -1
            && handler.manualSkippableCategories.indexOf(s.category) === -1)
        .map((s) => [Math.max(from, s.segment[0]), Math.min(duration, s.segment[1])])
        .filter((span) => span[1] > span[0])
        .sort((a, b) => a[0] - b[0]);
    let total = 0;
    let reached = from;
    for (const span of spans) {
        total += Math.max(0, span[1] - Math.max(reached, span[0]));
        reached = Math.max(reached, span[1]);
    }
    return total;
}

function endTimeText() {
    if (!configRead('showEndTime') || !onWatchPage()) return null;
    const video = document.querySelector('video');
    const current = currentVideo();
    if (!video || !isFinite(video.duration) || !video.duration || current.isLive) return null;
    const rate = video.playbackRate || 1;
    const skipped = skippedAhead(window.sponsorblock, current.id, video.currentTime, video.duration);
    // Temps réel restant : à 1,5x, la vidéo finit plus tôt.
    const remaining = Math.max(0, video.duration - video.currentTime - skipped) / rate;
    const text = t('extras.bar.endTime', { remaining: formatDuration(remaining), end: formatTime(new Date(Date.now() + remaining * 1000)) });
    return skipped >= 1 ? text + t('extras.bar.skipped', { time: formatDuration(skipped / rate) }) : text;
}

function updateEndTime() {
    // D'abord la question la moins coûteuse : les commandes sont-elles à l'écran ?
    const label = visibleTimeLabel();
    const text = label && endTimeText();
    if (!text) {
        if (info) info.style.display = 'none';
        return;
    }
    if (!info) {
        info = document.createElement('div');
        info.id = 'ttx-end-time';
        document.body.appendChild(info);
    }
    const rect = label.getBoundingClientRect();
    const computed = window.getComputedStyle(label);
    info.setAttribute('style', `position:fixed;left:0;width:100%;text-align:center;pointer-events:none;z-index:9998;color:#fff;font-family:Roboto,sans-serif;text-shadow:0 0 4px #000;top:${rect.top}px;height:${rect.height}px;line-height:${rect.height}px;font-size:${computed.fontSize};`);
    info.textContent = text;
}

configChangeEmitter.addEventListener('configChange', (event) => {
    if (['progressBarColor', 'progressBarSize', 'controlsShade'].indexOf(event.detail.key) !== -1) applyStyle();
    if (event.detail.key === 'showEndTime') updateEndTime();
});

applyStyle();
// Réaction immédiate à l'apparition des commandes (une seule fois par image), puis suivi du temps qui passe.
let scheduled = false;
new MutationObserver(() => {
    if (scheduled) return;
    scheduled = true;
    window.requestAnimationFrame(() => {
        scheduled = false;
        updateEndTime();
        recolorBar();
    });
}).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['hybridnavfocusable'] });
setInterval(updateEndTime, 500);
setInterval(recolorBar, 500);
setInterval(scanScrub, 150);
