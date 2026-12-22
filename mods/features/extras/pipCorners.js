// Coins arrondis du mini lecteur.
// Sur Android la vidéo est dessinée par le système, qui peut ignorer l'arrondi de la page :
// un cadre arrondi, posé par-dessus, recouvre donc aussi les coins.
// La vidéo elle-même n'est pas arrondie : avec un border-radius, Cobalt réduit la zone vidéo à un rectangle
// plus petit (constaté : 6 à 10 px de moins de chaque côté), et le cadre n'épouse plus le bord.
//
// Constaté sur le stick : un élément en position fixe, ajouté directement à la page, n'est pas affiché.
// Seuls s'affichent ceux qui sont placés dans un conteneur en position absolue, comme celui de l'horloge.
// Le cadre est donc rangé dans ce conteneur, avec des coordonnées relatives à lui.

import { configRead } from '../../config.js';
import { PIP_COLORS, isPipVideo, setPanelOpen, isWatchPage, setDodge } from './pipState.js';
import { applyPipLayout, leavePip } from '../pictureInPicture.js';

// Rayon et épaisseur en centièmes de largeur d'écran. L'épaisseur doit dépasser
// 0,42 fois le rayon pour que les coins carrés restent entièrement cachés.
const RADIUS = 1.4;
const BORDER = 0.65;

let host = null;

function overlayHost() {
    const clock = document.getElementById('tizentube-clock');
    if (clock) {
        // L'interface de YouTube recouvre les éléments sans z-index : le conteneur passe au premier plan.
        clock.style.zIndex = '2147483646';
        clock.ttxRaised = true;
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
    // Le mini lecteur pose lui-même la vidéo (applyPipLayout) ; le drapeau isPipPlaying peut être remis à faux entre-temps.
    return isPipVideo(video, window.isPipPlaying) ? video.getBoundingClientRect() : null;
}

function piece(id, parent) {
    let node = document.getElementById(id);
    if (!node) {
        node = document.createElement('div');
        node.id = id;
    }
    if (node.parentNode !== parent) parent.appendChild(node);
    return node;
}

function setStyle(node, style) {
    if (node.ttxStyle !== style) {
        node.ttxStyle = style;
        node.style.cssText = style;
    }
}

function hideAll() {
    // Le conteneur ne reste pas au premier plan quand il n'y a rien à montrer : il ne doit gêner aucun bouton.
    const clock = document.getElementById('tizentube-clock');
    if (clock && clock.ttxRaised) {
        clock.style.zIndex = '';
        clock.ttxRaised = false;
    }
    ['ttx-pip-frame', 'ttx-pip-title', 'ttx-pip-bar'].forEach((id) => {
        const node = document.getElementById(id);
        if (node) {
            node.style.display = 'none';
            // Le style mémorisé n'est plus celui de l'écran : il sera réappliqué au prochain affichage.
            node.ttxStyle = null;
        }
    });
}

// Panneau latéral de YouTube affiché à droite (menu d'une vidéo par appui long, par exemple).
function sidePanelOpen() {
    const panel = document.querySelector('ytlr-overlay-panel-renderer');
    if (!panel) return false;
    const rect = panel.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 && rect.left < window.innerWidth && rect.right > window.innerWidth / 2;
}

function update() {
    const video = document.querySelector('video');
    // Sans cela, une vidéo ouverte pendant que le mini lecteur tourne serait remise dans son coin.
    if (window.isPipPlaying && isWatchPage(window.location.hash)) {
        setDodge(false);
        setPanelOpen(false);
        leavePip(video);
    }
    if (video && window.isPipPlaying && video === window.ttxPipElement && setPanelOpen(sidePanelOpen())) applyPipLayout(video);
    // Le mini lecteur est actif mais YouTube a remis sa propre taille (vidéo lancée puis Retour aussitôt) : on la reprend.
    if (video && window.isPipPlaying && video === window.ttxPipElement && !isPipVideo(video, false)) applyPipLayout(video);
    const rect = pipRect(video);
    const unit = window.innerWidth / 100;

    if (!rect) return hideAll();
    const parent = overlayHost();
    const origin = parent.getBoundingClientRect();
    const border = BORDER * unit;
    const left = rect.left - origin.left;
    const top = rect.top - origin.top;
    const color = PIP_COLORS[configRead('pipColor')] || PIP_COLORS.white;
    // Le cadre recouvre 3 px de plus vers l'intérieur : la zone vidéo peut commencer un peu plus loin à cause des décimales.
    const frame = piece('ttx-pip-frame', parent);
    setStyle(frame, `position:absolute;display:block;box-sizing:border-box;pointer-events:none;z-index:9997;left:${left - border}px;top:${top - border}px;width:${rect.width + 2 * border}px;height:${rect.height + 2 * border}px;border:${border}px solid ${color};border-radius:${(RADIUS + BORDER) * unit}px;box-shadow:inset 0 0 0 3px ${color},0 ${0.4 * unit}px ${1.6 * unit}px rgba(0,0,0,0.6);`);

    // Barre de progression fine, au bas de la vidéo.
    const inset = RADIUS * unit;
    const bar = piece('ttx-pip-bar', parent);
    const ratio = video.duration && isFinite(video.duration) ? Math.min(1, video.currentTime / video.duration) : 0;
    const barHeight = Math.max(3, 0.3 * unit);
    setStyle(bar, `position:absolute;display:block;pointer-events:none;z-index:9998;left:${left + inset}px;top:${top + rect.height - barHeight - 0.5 * unit}px;width:${rect.width - 2 * inset}px;height:${barHeight}px;background:rgba(255,255,255,0.3);border-radius:${barHeight}px;overflow:hidden;`);
    let fill = bar.firstChild;
    if (!fill) {
        fill = document.createElement('div');
        bar.appendChild(fill);
    }
    setStyle(fill, `height:100%;width:${Math.round(ratio * 1000) / 10}%;background:${color === PIP_COLORS.gray ? '#ff3b30' : color};`);

    // Le titre s'affiche quelques secondes à chaque changement de place, de taille ou de vidéo.
    const title = piece('ttx-pip-title', parent);
    const shown = window.ttxPipTitle && Date.now() - window.ttxPipStartedAt < 6000;
    title.textContent = window.ttxPipTitle || '';
    setStyle(title, `position:absolute;display:${shown ? 'block' : 'none'};pointer-events:none;z-index:9998;left:${left + inset * 0.5}px;top:${top + 0.8 * unit}px;width:${rect.width - inset}px;padding:${0.3 * unit}px ${0.6 * unit}px;box-sizing:border-box;background:rgba(0,0,0,0.65);color:#fff;font:${1.15 * unit}px Roboto,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;border-radius:${0.5 * unit}px;`);
}

function safeUpdate() {
    try { update(); } catch (error) { /* un échec ne doit pas gêner la lecture */ }
}

setInterval(safeUpdate, 200);
['playing', 'loadedmetadata', 'emptied'].forEach((type) => document.addEventListener(type, safeUpdate, true));
window.addEventListener('hashchange', safeUpdate);
