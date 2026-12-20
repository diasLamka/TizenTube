// Commandes du mini lecteur : coin, taille, couleur du cadre, retour en plein écran, fermeture.
// La touche bleue ouvre ce menu quand le mini lecteur est affiché ; Retour peut aussi y mettre la vidéo.
import { t } from 'i18next';
import { configRead, configWrite } from '../../config.js';
import { showToast } from '../../ui/ytUI.js';
import { button, checkState, show } from './menuKit.js';
import { applyPipLayout, closePip, enablePip, pipToFullscreen } from '../pictureInPicture.js';
import { PIP_CORNERS, PIP_COLORS, PIP_SIZES, nextOf, pipActive, isDodging, setDodge } from './pipState.js';
import { videoAlone } from './player.js';

const BLUE = [406, 191];
const BACK = [27, 461, 10009];

const cornerLabel = (corner) => t(`extras.pip.corners.${corner}`);
const sizeLabel = (size) => t(`extras.pip.sizes.${size}`);
const colorLabel = (color) => t(`extras.pip.colors.${color}`);

function pipMenu(update, selected) {
    const active = pipActive();
    if (active && !isDodging()) {
        setDodge(true);
        applyPipLayout();
    }
    const item = (title, action, subtitle, options) => button(title, action, undefined, Object.assign({ subtitle, icon: 'TV' }, options));
    const items = [];
    if (active) items.push(item(t('extras.pip.fullscreen'), 'TTX_PIP_FULL', undefined, { close: true }));
    items.push(
        item(t('extras.pip.corner'), 'TTX_PIP_CORNER', cornerLabel(configRead('pipCorner'))),
        item(t('extras.pip.size'), 'TTX_PIP_SIZE', sizeLabel(configRead('pipSize'))),
        item(t('extras.pip.color'), 'TTX_PIP_COLOR', colorLabel(configRead('pipColor'))),
        item(t('extras.pip.onBack'), 'TTX_PIP_BACK', t('extras.pip.onBackHint'), { icon: 'SETTINGS', state: checkState(configRead('pipOnBack')) })
    );
    if (active) items.push(item(t('extras.pip.close'), 'TTX_PIP_CLOSE', undefined, { close: true, icon: 'REMOVE' }));
    show(t('extras.pip.title'), '', items, 'ttx-pip', update, selected);
}

function cycle(key, list, shown, announce) {
    configWrite(key, nextOf(list, configRead(key)));
    if (pipActive()) applyPipLayout();
    if (announce) showToast(t('extras.pip.title'), shown(configRead(key)));
}

const entryIndex = () => (pipActive() ? 1 : 0);

export const pipActions = {
    TTX_PIP_MENU: () => pipMenu(false),
    TTX_PIP_CORNER: () => { cycle('pipCorner', PIP_CORNERS, cornerLabel); pipMenu(true, entryIndex()); },
    TTX_PIP_SIZE: () => { cycle('pipSize', PIP_SIZES, sizeLabel); pipMenu(true, entryIndex() + 1); },
    TTX_PIP_COLOR: () => { configWrite('pipColor', nextOf(Object.keys(PIP_COLORS), configRead('pipColor'))); pipMenu(true, entryIndex() + 2); },
    TTX_PIP_BACK: () => { configWrite('pipOnBack', !configRead('pipOnBack')); pipMenu(true, entryIndex() + 3); },
    // Pour une touche assignée : aucun menu n'est ouvert.
    TTX_PIP_CORNER_NEXT: () => cycle('pipCorner', PIP_CORNERS, cornerLabel, true),
    TTX_PIP_SIZE_NEXT: () => cycle('pipSize', PIP_SIZES, sizeLabel, true),
    TTX_PIP_FULL: () => {
        setDodge(false);
        const player = document.querySelector('ytlr-player');
        if (player) player.style.setProperty('background-color', 'rgb(0, 0, 0)');
        pipToFullscreen();
    },
    TTX_PIP_CLOSE: () => {
        setDodge(false);
        if (!pipActive()) return;
        closePip();
        showToast(t('extras.pip.title'), t('extras.pip.closed'));
    }
};

let swallowed = {};

function swallow(event) {
    event.preventDefault();
    event.stopImmediatePropagation();
}

function onKey(event) {
    const code = event.keyCode;
    const mine = BLUE.indexOf(code) !== -1 || BACK.indexOf(code) !== -1;
    if (code === 27 && event.type === 'keydown' && isDodging()) {
        // Retour referme le menu : la vidéo reprend sa place.
        setTimeout(() => { setDodge(false); if (pipActive()) applyPipLayout(); }, 250);
    }
    if (!mine) return;
    if (event.type !== 'keydown') {
        if (swallowed[code]) {
            swallow(event);
            if (event.type === 'keyup') swallowed[code] = false;
        }
        return;
    }
    if (document.querySelector('.ttx-overlay')) return;
    if (BLUE.indexOf(code) !== -1) {
        if (configRead('keyActions')[code] || !pipActive()) return;
        swallowed[code] = true;
        swallow(event);
        if (!event.repeat) pipMenu(false);
        return;
    }
    // Retour pendant une vidéo plein écran, commandes cachées : elle passe en mini lecteur au lieu de quitter.
    const video = document.querySelector('video');
    if (!configRead('pipOnBack') || pipActive() || !videoAlone() || !video || video.paused || !isFinite(video.duration)) return;
    swallowed[code] = true;
    swallow(event);
    if (!event.repeat) enablePip();
}

['keydown', 'keypress', 'keyup'].forEach((type) => window.addEventListener(type, onKey, true));
