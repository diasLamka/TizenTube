import { configChangeEmitter, configRead } from '../config.js';

const SETTINGS = ['isClock12HourFormat', 'clockShowSeconds', 'clockHideWhenVideoPlaying', 'clockAdaptiveColor'];

let actualClock;
let timer;
let observer;

// Échantillonnage de la zone de la vidéo située derrière l'heure.
let canvas;
let canvasContext;
let samplingBroken = false;
let backdropIsLight = false;

configChangeEmitter.addEventListener('configChange', (e) => {
    if (e.detail.key === 'enableClock') {
        toggleClock(e.detail.value);
    } else if (actualClock && SETTINGS.indexOf(e.detail.key) !== -1) {
        updateTime();
        updateVisibility();
        updateColor();
    }
});

// La page de lecture reprend la main quand les commandes du lecteur sont cachées.
function updateVisibility() {
    const watch = document.querySelector('ytlr-watch-default');
    const hide = configRead('clockHideWhenVideoPlaying') && !!watch && watch.getAttribute('hybridnavfocusable') === 'true';
    const display = hide ? 'none' : 'block';
    if (actualClock.style.display !== display) actualClock.style.display = display;
}

// Luminance moyenne (0 à 1) de la vidéo derrière l'heure, ou null si elle ne peut pas être lue
// (vidéo protégée, canvas non supporté...).
function sampleBackdropLuminance(video) {
    if (samplingBroken || video.readyState < 2) return null;
    try {
        if (!canvas) {
            canvas = document.createElement('canvas');
            canvas.width = 16;
            canvas.height = 6;
            canvasContext = canvas.getContext('2d');
        }
        const w = video.videoWidth;
        const h = video.videoHeight;
        // Coin supérieur droit, là où se trouve l'heure.
        canvasContext.drawImage(video, w * 0.75, 0, w * 0.22, h * 0.1, 0, 0, 16, 6);
        const data = canvasContext.getImageData(0, 0, 16, 6).data;
        let total = 0;
        for (let i = 0; i < data.length; i += 4) {
            total += (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255;
        }
        return total / (data.length / 4);
    } catch (e) {
        samplingBroken = true;
        return null;
    }
}

// Pendant la lecture, l'heure passe en noir sur fond clair et en blanc sur fond sombre.
// Un fond semi-transparent assure la lisibilité même si la vidéo ne peut pas être analysée.
function updateColor() {
    const style = actualClock.style;
    const video = document.querySelector('video');
    const watching = configRead('clockAdaptiveColor') && !!document.querySelector('ytlr-watch-default') && !!video && video.videoWidth > 0;

    if (!watching) {
        style.color = '';
        style.background = '';
        style.textShadow = '';
        style.padding = '';
        style.borderRadius = '';
        return;
    }

    const luminance = sampleBackdropLuminance(video);
    if (luminance !== null) {
        // Deux seuils pour éviter que la couleur clignote quand la luminosité oscille.
        if (backdropIsLight && luminance < 0.45) backdropIsLight = false;
        else if (!backdropIsLight && luminance > 0.55) backdropIsLight = true;
    } else {
        backdropIsLight = false;
    }

    style.color = backdropIsLight ? '#000' : '#fff';
    style.background = backdropIsLight ? 'rgba(255, 255, 255, 0.45)' : 'rgba(0, 0, 0, 0.45)';
    style.textShadow = backdropIsLight ? '0 0 4px rgba(255, 255, 255, 0.8)' : '0 0 4px rgba(0, 0, 0, 0.8)';
    style.padding = '0.15em 0.5em';
    style.borderRadius = '0.4em';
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
    updateColor();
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
