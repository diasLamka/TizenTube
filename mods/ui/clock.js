import { configChangeEmitter, configRead } from '../config.js';

const SETTINGS = ['isClock12HourFormat', 'clockShowSeconds', 'clockHideWhenVideoPlaying'];

let actualClock;
let timer;
let observer;

configChangeEmitter.addEventListener('configChange', (e) => {
    if (e.detail.key === 'enableClock') {
        toggleClock(e.detail.value);
    } else if (actualClock && SETTINGS.indexOf(e.detail.key) !== -1) {
        updateTime();
        updateVisibility();
    }
});

// La page de lecture reprend la main quand les commandes du lecteur sont cachées.
function updateVisibility() {
    const watch = document.querySelector('ytlr-watch-default');
    const hide = configRead('clockHideWhenVideoPlaying') && !!watch && watch.getAttribute('hybridnavfocusable') === 'true';
    const display = hide ? 'none' : 'block';
    if (actualClock.style.display !== display) actualClock.style.display = display;
}

function updateTime() {
    const now = new Date();
    const is12HourFormat = configRead('isClock12HourFormat');
    const secondsEnabled = configRead('clockShowSeconds');

    let hours = now.getHours();
    if (is12HourFormat) {
        hours = hours % 12 || 12;
    }

    hours = hours.toString().padStart(2, '0');
    const minutes = now.getMinutes().toString().padStart(2, '0');
    const seconds = now.getSeconds().toString().padStart(2, '0');
    actualClock.textContent = `${hours}:${minutes}${secondsEnabled ? `:${seconds}` : ''}${is12HourFormat ? (now.getHours() >= 12 ? ' PM' : ' AM') : ''}`;
}

// Calé sur le début de chaque seconde, pour que l'heure ne change pas en retard.
function tick() {
    updateTime();
    updateVisibility();
    timer = setTimeout(tick, 1000 - new Date().getMilliseconds());
}

function toggleClock(value) {
    const existingClock = document.getElementById('tizentube-clock');
    if (!value) {
        if (!existingClock) return;
        clearTimeout(timer);
        observer.disconnect();
        existingClock.remove();
        actualClock = null;
        return;
    }
    if (existingClock) return;

    const clock = document.createElement('div');

    clock.id = 'tizentube-clock';
    clock.style.height = '45rem';
    clock.style.width = '80rem';
    clock.style.position = 'absolute';
    clock.style.top = '50%';
    clock.style.left = '50%';
    clock.style.marginTop = '-22.5rem';
    clock.style.marginLeft = '-40rem';

    actualClock = document.createElement('div');

    actualClock.style.position = 'absolute';
    actualClock.style.zIndex = '9999';
    actualClock.style.right = '5%';
    actualClock.style.top = '2%';
    actualClock.style.fontSize = '1.5em';
    clock.appendChild(actualClock);
    document.body.appendChild(clock);

    // L'affichage suit les commandes du lecteur dès qu'elles changent, sans attendre la seconde suivante.
    observer = new MutationObserver(updateVisibility);
    observer.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['hybridnavfocusable'] });
    tick();
}

toggleClock(configRead('enableClock'));
