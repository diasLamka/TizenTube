// Touches de la télécommande assignées à une action au choix.
import { t } from 'i18next';
import { configRead, configWrite } from '../../config.js';
import { showToast } from '../../ui/ytUI.js';
import { onWatchPage, videoAlone } from './player.js';
import { pipActive } from './pipState.js';

const OK = 13;
const BACK = 27;
const ARROWS = [37, 38, 39, 40];
const NAMES = {
    37: 'left', 38: 'up', 39: 'right', 40: 'down', 179: 'playPause', 227: 'rewind', 412: 'rewind',
    228: 'forward', 417: 'forward', 403: 'red', 404: 'green', 172: 'green', 405: 'yellow', 170: 'yellow',
    406: 'blue', 191: 'blue'
};

export function keyName(code) {
    if (code >= 48 && code <= 57) return t('extras.keys.digit', { digit: code - 48 });
    return NAMES[code] ? t(`extras.keys.names.${NAMES[code]}`) : t('extras.keys.other', { code });
}

export function setKeyAction(code, action) {
    const all = configRead('keyActions');
    if (action) all[code] = action;
    else delete all[code];
    configWrite('keyActions', all);
}

let run = null;
export function onKeyAction(callback) {
    run = callback;
}

let learning = null;

export function learnKey(onKey) {
    if (learning) return;
    const root = document.createElement('div');
    root.className = 'ttx-learn ttx-overlay';
    root.setAttribute('style', 'position:fixed;left:0;top:0;width:100%;height:100%;z-index:100000;background:rgba(0,0,0,0.94);color:#fff;font:2.6vw Roboto,sans-serif;text-align:center;padding-top:22%;box-sizing:border-box;');
    root.textContent = t('extras.keys.press');
    document.body.appendChild(root);
    learning = { root, onKey, closing: false, since: Date.now() };
    learning.timer = setTimeout(() => finish(null), 15000);
}

function finish(code) {
    const current = learning;
    if (!current || current.closing) return;
    current.closing = true;
    clearTimeout(current.timer);
    current.root.parentNode.removeChild(current.root);
    // Le relâchement de la touche doit encore être absorbé.
    setTimeout(() => {
        learning = null;
        if (code !== null) current.onKey(code);
    }, 300);
}

const held = {};

function onEvent(event) {
    const code = event.keyCode;
    if (learning) {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (event.type !== 'keydown' || learning.closing || Date.now() - learning.since < 400) return;
        if (code === BACK) return finish(null);
        if (code === OK) return showToast(t('extras.keys.title'), t('extras.keys.reserved'));
        return finish(code);
    }
    if (event.type === 'keydown') {
        const action = configRead('keyActions')[code];
        // Les flèches gardent leur rôle de navigation dès que quelque chose est affiché.
        held[code] = !!action && code !== OK && code !== BACK && !document.querySelector('.ttx-overlay')
            && (action === 'TTX_MENU' || (action.indexOf('TTX_PIP') === 0 && pipActive()) || onWatchPage())
            && (ARROWS.indexOf(code) === -1 || videoAlone());
        if (held[code] && !event.repeat && run) run(action);
    }
    if (!held[code]) return;
    if (event.type === 'keyup') held[code] = false;
    event.preventDefault();
    event.stopImmediatePropagation();
}

['keydown', 'keypress', 'keyup'].forEach((type) => window.addEventListener(type, onEvent, true));
