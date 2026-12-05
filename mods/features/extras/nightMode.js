// Mode nuit : volume stable et renfort des voix de YouTube, plus un traitement sonore optionnel.
import { t } from 'i18next';
import { configRead, configWrite } from '../../config.js';
import { showToast } from '../../ui/ytUI.js';
import { getPlayer } from './player.js';

let previous = null;

function applyPlayerSettings(on) {
    const player = getPlayer();
    if (!player || !player.setDrcUserPreference) return;
    const hasVoice = !!player.setVoiceBoostUserPreference;
    if (on) {
        if (!previous) previous = { drc: player.getDrcUserPreference(), voice: hasVoice ? player.getVoiceBoostUserPreference() : null };
        // Valeurs du lecteur : 1 pour le volume stable, 2 pour le renfort des voix.
        if (player.getDrcUserPreference() !== 1) player.setDrcUserPreference(1);
        if (hasVoice && player.getVoiceBoostUserPreference() !== 2) player.setVoiceBoostUserPreference(2);
    } else if (previous) {
        player.setDrcUserPreference(previous.drc);
        if (hasVoice && previous.voice !== null) player.setVoiceBoostUserPreference(previous.voice);
        previous = null;
    }
}

let audio = null;
let hooking = false;

// Voix remontées, puis écart réduit entre passages faibles et forts.
function buildChain(context) {
    const voice = context.createBiquadFilter();
    voice.type = 'peaking';
    voice.frequency.value = 2200;
    voice.Q.value = 0.8;
    voice.gain.value = 5;
    const compressor = context.createDynamicsCompressor();
    compressor.threshold.value = -34;
    compressor.knee.value = 18;
    compressor.ratio.value = 8;
    compressor.attack.value = 0.005;
    compressor.release.value = 0.35;
    const gain = context.createGain();
    gain.gain.value = 1.5;
    voice.connect(compressor);
    compressor.connect(gain);
    return { input: voice, output: gain };
}

function route(on) {
    if (!audio || audio.on === on) return;
    audio.on = on;
    audio.source.disconnect();
    audio.chain.output.disconnect();
    if (on) {
        audio.source.connect(audio.chain.input);
        audio.chain.output.connect(audio.context.destination);
    } else audio.source.connect(audio.context.destination);
    audio.source.connect(audio.meter);
}

// Si rien n'arrive au traitement, l'appareil garde le son pour lui : on coupe l'option.
function checkSignal(video) {
    const samples = new Uint8Array(audio.meter.fftSize);
    let heard = false;
    let checks = 0;
    const timer = setInterval(() => {
        if (video.paused || video.muted || !video.volume) return;
        audio.meter.getByteTimeDomainData(samples);
        for (let i = 0; i < samples.length; i++) if (samples[i] !== 128) heard = true;
        if (!heard && ++checks < 12) return;
        clearInterval(timer);
        window.ttxNightSignal = heard;
        if (heard) return;
        configWrite('nightModeBoost', false);
        route(false);
        showToast(t('extras.night.title'), t('extras.night.unsupported'));
    }, 500);
}

function hook(video) {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context || hooking) return;
    hooking = true;
    const context = new Context();
    // Ne détourner le son qu'une fois le moteur audio démarré, sinon la vidéo devient muette.
    Promise.resolve(context.resume()).then(() => {
        if (context.state !== 'running') throw new Error(context.state);
        const source = context.createMediaElementSource(video);
        audio = { context, source, meter: context.createAnalyser(), chain: buildChain(context), on: null };
        route(true);
        checkSignal(video);
        hooking = false;
    }).catch((error) => {
        console.warn('TizenTube: audio processing unavailable:', error);
        hooking = false;
        if (context.close) context.close();
    });
}

export function applyNightMode() {
    const on = configRead('nightMode');
    applyPlayerSettings(on);
    const boost = on && configRead('nightModeBoost');
    const video = document.querySelector('video');
    if (audio) {
        if (audio.context.state === 'suspended') audio.context.resume();
        route(boost);
    } else if (boost && video && !video.paused) hook(video);
}

document.addEventListener('playing', () => {
    if (configRead('nightMode') || audio) applyNightMode();
}, true);
