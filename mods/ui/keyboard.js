// Clavier à l'écran pilotable à la télécommande : l'interface TV n'offre pas de saisie libre.
import { t } from 'i18next';

const COLUMNS = 10;
const CHARACTERS = 'abcdefghijklmnopqrstuvwxyz0123456789éèàç';
const KEYS = { backspace: 8, ok: 13, back: 27, left: 37, up: 38, right: 39, down: 40 };
const MAX_LENGTH = 40;

let active = null;

function element(style, text) {
    const node = document.createElement('div');
    node.setAttribute('style', style);
    if (text !== undefined) node.textContent = text;
    return node;
}

function build(title, characters) {
    const root = element('position:fixed;left:0;top:0;width:100%;height:100%;z-index:100000;background:rgba(0,0,0,0.94);color:#fff;font-family:Roboto,sans-serif;text-align:center;font-size:2.2vw;');
    root.className = 'ttx-keyboard ttx-overlay';
    root.appendChild(element('margin-top:7%;font-size:2.8vw;', title));
    const field = element('margin:2% auto;width:60%;height:1.4em;padding:0.4em;border-bottom:3px solid #fff;white-space:pre;overflow:hidden;');
    root.appendChild(field);
    const grid = element('width:62%;margin:0 auto;display:flex;flex-wrap:wrap;justify-content:center;');
    root.appendChild(grid);

    const keys = characters.split('').map((c) => ({ label: c, type: 'char', value: c }));
    keys.push(
        { label: t('extras.keyboard.space'), type: 'char', value: ' ', wide: true },
        { label: t('extras.keyboard.erase'), type: 'erase', wide: true },
        { label: t('extras.keyboard.done'), type: 'done', wide: true },
        { label: t('extras.keyboard.cancel'), type: 'cancel', wide: true }
    );
    keys.forEach((key) => {
        const width = key.wide ? 24 : 100 / COLUMNS - 0.6;
        key.node = element(`box-sizing:border-box;margin:0.3%;padding:0.5em 0;border-radius:8px;width:${width}%;`, key.label);
        grid.appendChild(key.node);
    });
    return { root, field, keys, count: characters.length };
}

function highlight() {
    active.keys.forEach((key, i) => {
        key.node.style.background = i === active.index ? '#fff' : '#333';
        key.node.style.color = i === active.index ? '#000' : '#fff';
    });
    active.field.textContent = active.text;
}

function move(code) {
    const first = active.count; // première des grandes touches
    const wide = active.keys.length - first;
    const index = active.index;
    let next = index;
    if (code === KEYS.left) next--;
    else if (code === KEYS.right) next++;
    else if (code === KEYS.up) {
        next = index < first ? index - COLUMNS : first - COLUMNS + Math.floor((index - first + 0.5) * COLUMNS / wide);
    } else if (index + COLUMNS < first) next = index + COLUMNS;
    else if (index < first) next = first + Math.floor((index % COLUMNS) * wide / COLUMNS);
    if (next >= 0 && next < active.keys.length) active.index = next;
}

function close(result) {
    const done = active.onDone;
    active.root.parentNode.removeChild(active.root);
    // Le relâchement de la touche doit encore être absorbé, sinon YouTube le reçoit.
    active.closing = true;
    setTimeout(() => {
        active = null;
        if (result !== null) done(result);
    }, 300);
}

function append(text) {
    if (active.text.length < MAX_LENGTH) active.text += text;
}

function press() {
    const key = active.keys[active.index];
    if (key.type === 'done') return close(active.text);
    if (key.type === 'cancel') return close(null);
    if (key.type === 'char') append(key.value);
    else active.text = active.text.slice(0, -1);
    highlight();
}

function onKey(event) {
    if (!active) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (active.closing || event.type !== 'keydown') return;
    const code = event.keyCode;
    if (code === KEYS.back) return close(null);
    if (code === KEYS.ok) return press();
    if (code >= KEYS.left && code <= KEYS.down) move(code);
    else if (code === KEYS.backspace) active.text = active.text.slice(0, -1);
    else if (event.key && event.key.length === 1) append(event.key);
    highlight();
}

['keydown', 'keypress', 'keyup'].forEach((type) => window.addEventListener(type, onKey, true));

export function openKeyboard(title, onDone, characters = CHARACTERS) {
    if (active) return;
    const view = build(title, characters);
    active = { root: view.root, field: view.field, keys: view.keys, count: view.count, index: 0, text: '', onDone, closing: false };
    document.body.appendChild(view.root);
    highlight();
}
