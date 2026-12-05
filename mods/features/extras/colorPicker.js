// Sélecteur de couleur : carré et curseurs pilotés à la télécommande ou au doigt, code hexadécimal.
import { t } from 'i18next';
import { openKeyboard } from '../../ui/keyboard.js';
import { showToast } from '../../ui/ytUI.js';

const KEYS = { ok: 13, back: 27, left: 37, up: 38, right: 39, down: 40 };
// Rangées : teinte, saturation, luminosité, code, boutons.
const HUE = 0, SATURATION = 1, VALUE = 2, CODE = 3, BUTTONS = 4;
const STEPS = [5, 4, 4];
const MAXIMA = [359, 100, 100];

export function hsvToHex(h, s, v) {
    const channel = (n) => {
        const k = (n + h / 60) % 6;
        const value = v / 100 * (1 - s / 100 * Math.max(0, Math.min(k, 4 - k, 1)));
        return ('0' + Math.round(value * 255).toString(16)).slice(-2);
    };
    return `#${channel(5)}${channel(3)}${channel(1)}`;
}

export function hexToHsv(hex) {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    const max = Math.max(r, g, b);
    const delta = max - Math.min(r, g, b);
    let h = 0;
    if (delta) {
        if (max === r) h = ((g - b) / delta + 6) % 6;
        else if (max === g) h = (b - r) / delta + 2;
        else h = (r - g) / delta + 4;
    }
    return [Math.round(h * 60) % 360, Math.round(max ? delta / max * 100 : 0), Math.round(max * 100)];
}

// « #f90 », « ff9900 » ou « #FF9900 ».
export function parseHex(text) {
    let value = String(text || '').replace(/[#\s]/g, '').toLowerCase();
    if (/^[0-9a-f]{3}$/.test(value)) value = value.replace(/./g, '$&$&');
    return /^[0-9a-f]{6}$/.test(value) ? `#${value}` : null;
}

let active = null;

function element(parent, style, text) {
    const node = document.createElement('div');
    node.setAttribute('style', style);
    if (text !== undefined) node.textContent = text;
    parent.appendChild(node);
    return node;
}

const KNOB = 'position:absolute;width:1.6vw;height:1.6vw;margin:-0.8vw 0 0 -0.8vw;border-radius:50%;border:3px solid #fff;box-shadow:0 0 5px #000;box-sizing:border-box;pointer-events:none;';

// Clic, toucher ou glisser : position de 0 à 1 dans l'élément.
function draggable(node, onPoint) {
    const point = (event) => {
        const source = (event.touches && event.touches[0]) || event;
        const rect = node.getBoundingClientRect();
        const clamp = (n) => Math.max(0, Math.min(1, n));
        onPoint(clamp((source.clientX - rect.left) / rect.width), clamp((source.clientY - rect.top) / rect.height));
        if (event.cancelable) event.preventDefault();
    };
    let down = false;
    const stop = () => { down = false; };
    node.addEventListener('mousedown', (event) => { down = true; point(event); });
    node.addEventListener('mousemove', (event) => { if (down) point(event); });
    node.addEventListener('mouseup', stop);
    node.addEventListener('mouseleave', stop);
    node.addEventListener('touchstart', point, { passive: false });
    node.addEventListener('touchmove', point, { passive: false });
}

function build(title) {
    const root = document.createElement('div');
    root.className = 'ttx-picker ttx-overlay';
    root.setAttribute('style', 'position:fixed;left:0;top:0;width:100%;height:100%;z-index:99999;background:rgba(0,0,0,0.72);color:#fff;font:1.7vw Roboto,sans-serif;');
    const panel = element(root, 'position:absolute;left:12%;top:5%;width:76%;padding:1.5vw 2vw;box-sizing:border-box;background:#141414;border-radius:1vw;');
    element(panel, 'font-size:2.2vw;margin-bottom:1vw;', title);
    const body = element(panel, 'display:flex;');
    const square = element(body, 'position:relative;width:20vw;height:15vw;flex:none;margin-right:2.5vw;border-radius:0.4vw;cursor:crosshair;');
    const squareKnob = element(square, KNOB);
    const side = element(body, 'flex:1;');
    const rows = [HUE, SATURATION, VALUE].map((index) => {
        const row = element(side, 'padding:0.4vw 0.8vw 0.8vw;border-radius:0.6vw;margin-bottom:0.4vw;');
        element(row, 'margin-bottom:0.5vw;', t(`extras.picker.sliders.${index}`));
        const track = element(row, 'position:relative;height:1.1vw;border-radius:1vw;cursor:pointer;');
        const knob = element(track, KNOB + 'top:50%;');
        return { row, track, knob };
    });
    const codeRow = element(side, 'display:flex;align-items:center;padding:0.6vw 0.8vw;border-radius:0.6vw;cursor:pointer;');
    const swatch = element(codeRow, 'width:3vw;height:2vw;border-radius:0.4vw;margin-right:1vw;');
    const code = element(codeRow, 'font:2vw monospace;margin-right:1.5vw;');
    element(codeRow, 'opacity:0.7;', t('extras.picker.typeCode'));
    const sample = element(panel, 'position:relative;height:0.6vw;margin:1.6vw 0 1.4vw;border-radius:1vw;background:#555;');
    const played = element(sample, 'width:62%;height:100%;border-radius:1vw;');
    const dot = element(sample, 'position:absolute;left:62%;top:50%;width:1.4vw;height:1.4vw;margin:-0.7vw 0 0 -0.7vw;border-radius:50%;');
    const footer = element(panel, 'display:flex;justify-content:flex-end;');
    const buttons = ['done', 'cancel'].map((name) => element(footer, 'padding:0.6vw 2vw;margin-left:1vw;border-radius:2vw;cursor:pointer;', t(`extras.keyboard.${name}`)));
    element(panel, 'opacity:0.6;font-size:1.3vw;margin-top:0.8vw;', t('extras.picker.hint'));
    return { root, square, squareKnob, rows, codeRow, swatch, code, played, dot, buttons };
}

function render() {
    const { view, hsv, row, button } = active;
    const [h, s, v] = hsv;
    const hex = active.hex;
    view.square.style.background = `linear-gradient(rgba(0,0,0,0), #000), linear-gradient(90deg, #fff, ${hsvToHex(h, 100, 100)})`;
    view.squareKnob.style.left = `${s}%`;
    view.squareKnob.style.top = `${100 - v}%`;
    view.squareKnob.style.background = hex;
    const gradients = [
        'linear-gradient(90deg,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)',
        `linear-gradient(90deg,${hsvToHex(h, 0, v)},${hsvToHex(h, 100, v)})`,
        `linear-gradient(90deg,#000,${hsvToHex(h, s, 100)})`
    ];
    view.rows.forEach((slider, i) => {
        slider.track.style.background = gradients[i];
        slider.knob.style.left = `${hsv[i] / MAXIMA[i] * 100}%`;
        slider.knob.style.background = hex;
        slider.row.style.background = row === i ? '#333' : 'transparent';
    });
    view.codeRow.style.background = row === CODE ? '#333' : 'transparent';
    view.swatch.style.background = hex;
    view.code.textContent = hex.toUpperCase();
    view.played.style.background = hex;
    view.dot.style.background = hex;
    view.buttons.forEach((node, i) => {
        const focused = row === BUTTONS && button === i;
        node.style.background = focused ? '#fff' : '#333';
        node.style.color = focused ? '#000' : '#fff';
    });
}

function update(hex) {
    active.hex = hex || hsvToHex(active.hsv[0], active.hsv[1], active.hsv[2]);
    if (active.onPreview) active.onPreview(active.hex);
    render();
}

function close(result) {
    const current = active;
    if (!current || current.closing) return;
    current.closing = true;
    current.view.root.parentNode.removeChild(current.view.root);
    if (current.onPreview) current.onPreview(null);
    // Le relâchement de la touche doit encore être absorbé.
    setTimeout(() => {
        active = null;
        current.onDone(result);
    }, 300);
}

function typeCode() {
    openKeyboard(t('extras.picker.typeCode'), (text) => {
        if (!active) return;
        const hex = parseHex(text);
        if (!hex) return showToast(t('extras.picker.typeCode'), t('extras.picker.invalid'));
        active.hsv = hexToHsv(hex);
        // Le code saisi est gardé tel quel, sans les arrondis des curseurs.
        update(hex);
    }, '0123456789abcdef');
}

function press() {
    if (active.row === CODE) return typeCode();
    close(active.row === BUTTONS && active.button === 1 ? null : active.hex);
}

function onKey(event) {
    if (!active || document.querySelector('.ttx-keyboard')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (active.closing || event.type !== 'keydown') return;
    const key = event.keyCode;
    if (key === KEYS.back) return close(null);
    if (key === KEYS.ok) return event.repeat ? undefined : press();
    if (key === KEYS.up) active.row = Math.max(0, active.row - 1);
    else if (key === KEYS.down) active.row = Math.min(BUTTONS, active.row + 1);
    else if (key === KEYS.left || key === KEYS.right) {
        const direction = key === KEYS.right ? 1 : -1;
        if (active.row === BUTTONS) active.button = direction > 0 ? 1 : 0;
        else if (active.row < CODE) {
            const next = active.hsv[active.row] + direction * STEPS[active.row];
            // La teinte fait le tour, les deux autres s'arrêtent aux bords.
            active.hsv[active.row] = active.row === HUE ? (next + 360) % 360 : Math.max(0, Math.min(MAXIMA[active.row], next));
            return update();
        }
    } else return;
    render();
}

['keydown', 'keypress', 'keyup'].forEach((type) => window.addEventListener(type, onKey, true));

export function openColorPicker(title, initial, onPreview, onDone) {
    if (active) return;
    const hex = parseHex(initial) || '#ff0033';
    const view = build(title);
    active = { view, hex, hsv: hexToHsv(hex), row: HUE, button: 0, onPreview, onDone, closing: false };
    document.body.appendChild(view.root);
    draggable(view.square, (x, y) => {
        active.hsv = [active.hsv[0], Math.round(x * 100), Math.round(100 - y * 100)];
        update();
    });
    view.rows.forEach((slider, i) => draggable(slider.track, (x) => {
        active.row = i;
        active.hsv[i] = Math.round(x * MAXIMA[i]);
        update();
    }));
    view.codeRow.addEventListener('click', typeCode);
    view.buttons[0].addEventListener('click', () => close(active.hex));
    view.buttons[1].addEventListener('click', () => close(null));
    update(hex);
}
