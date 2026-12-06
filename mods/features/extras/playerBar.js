// Barre de lecture : couleur, épaisseur, temps restant et heure de fin.
import { t } from 'i18next';
import { configRead, configChangeEmitter } from '../../config.js';
import { currentVideo, formatDuration, onWatchPage, visibleTimeLabel } from './player.js';

export const BAR_COLORS = ['default', '#ff0033', '#ff9100', '#ffd600', '#2ba640', '#3ea6ff', '#b388ff', '#ff5fa2'];
export const BAR_SIZES = [0.5, 1, 2, 3];

const COLOR_NAMES = {
    'default': 'default', '#ff0033': 'red', '#ff9100': 'orange', '#ffd600': 'yellow',
    '#2ba640': 'green', '#3ea6ff': 'blue', '#b388ff': 'purple', '#ff5fa2': 'pink'
};
const SIZE_NAMES = { 0.5: 'thin', 1: 'normal', 2: 'thick', 3: 'thicker' };

export const SHADE_CHOICES = ['default', 'light', 'none'];
export const shadeLabel = (shade) => t(`extras.bar.shades.${SHADE_CHOICES.indexOf(shade) === -1 ? 'default' : shade}`);

const SHADES = { light: 'linear-gradient(rgba(0,0,0,0) 45%, rgba(0,0,0,0.6) 95%)', none: 'none' };

export const isHexColor = (color) => /^#[0-9a-f]{6}$/i.test(color);

export const barColorLabel = (color) => COLOR_NAMES[color] ? t(`extras.bar.colors.${COLOR_NAMES[color]}`)
    : isHexColor(color) ? color.toUpperCase() : t('extras.bar.colors.default');

// Couleur essayée dans le sélecteur, avant d'être choisie.
let preview = null;
export function previewBarColor(color) {
    preview = color;
    applyStyle();
}
export const barSizeLabel = (size) => t(`extras.bar.sizes.${SIZE_NAMES[size] || 'normal'}`);

// YouTube renomme ses classes à chaque version : on vise les repères « idomkey ».
function barStyle() {
    const color = preview || configRead('progressBarColor');
    const size = Number(configRead('progressBarSize'));
    let css = '';
    if (isHexColor(color)) {
        css += `ytlr-progress-bar [idomkey="slider"] > div:nth-child(2), ytlr-progress-bar [idomkey="playheadKnob"] > div { background: ${color} !important; background-image: none !important; }`;
    }
    if (size !== 1 && BAR_SIZES.indexOf(size) !== -1) {
        css += `ytlr-progress-bar [idomkey="slider"], .ttx-segments { transform: scaleY(${size}) !important; }`;
    }
    const shade = SHADES[configRead('controlsShade')];
    if (shade) css += `ytlr-watch-default [idomkey="shadow"] { background: ${shade} !important; }`;
    return css;
}

// YouTube peint la partie lue avec un dégradé ou un rouge que les noms de classes ne désignent pas de façon
// fiable (ils changent à chaque version). On repère donc les éléments de la barre à leur apparence réelle.
const FLAG = 'data-ttx-bar';

function looksPlayed(element) {
    const computed = window.getComputedStyle(element);
    if (/gradient/.test(computed.backgroundImage || '')) return true;
    const rgb = /^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)$/.exec(computed.backgroundColor || '');
    return !!rgb && Number(rgb[1]) > 180 && Number(rgb[2]) < 120 && Number(rgb[3]) < 140 && (rgb[4] === undefined || Number(rgb[4]) > 0.5);
}

let reported = false;

function describeBar(bar) {
    const lines = [];
    bar.querySelectorAll('*').forEach((element, i) => {
        if (i > 40) return;
        const computed = window.getComputedStyle(element);
        lines.push(`${element.tagName.toLowerCase()}[${element.getAttribute('idomkey') || ''}].${String(element.className || '').slice(0, 60)} bg=${computed.backgroundColor} img=${(computed.backgroundImage || '').slice(0, 40)} flag=${element.hasAttribute(FLAG)}`);
    });
    return lines.join(' | ');
}

function recolorBar() {
    const bar = document.querySelector('ytlr-progress-bar');
    if (!bar) return;
    const color = preview || configRead('progressBarColor');
    const wanted = isHexColor(color) ? color : null;
    let painted = 0;
    bar.querySelectorAll('*').forEach((element) => {
        if (element.closest('.ttx-segments')) return;
        if (!wanted) {
            if (element.hasAttribute(FLAG)) { element.style.removeProperty('background'); element.removeAttribute(FLAG); }
            return;
        }
        if (element.hasAttribute(FLAG) || looksPlayed(element)) {
            element.style.setProperty('background', wanted, 'important');
            element.setAttribute(FLAG, wanted);
            painted++;
        }
    });
    // Une seule fois par lancement : ce que la barre contient, pour comprendre un échec éventuel.
    if (!reported && wanted) {
        reported = true;
        console.info(`TizenTube barre : ${painted} élément(s) recolorié(s). ${describeBar(bar)}`);
    }
}

let style = null;

function applyStyle() {
    if (!style) {
        style = document.createElement('style');
        style.id = 'ttx-bar';
        (document.head || document.body).appendChild(style);
    }
    style.textContent = barStyle();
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
    const text = endTimeText();
    const label = text && visibleTimeLabel();
    if (!label) {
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
// Réaction immédiate à l'apparition des commandes, puis suivi régulier du temps qui passe.
new MutationObserver(() => {
    updateEndTime();
    window.requestAnimationFrame(updateEndTime);
}).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['hybridnavfocusable'] });
setInterval(() => { updateEndTime(); recolorBar(); }, 250);
