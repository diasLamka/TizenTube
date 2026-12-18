// node --test mods/features/extras/barGeometry.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findBar } from './barGeometry.js';

const SCREEN = { width: 1920, height: 1080 };
const node = (name, left, top, width, height, extra = {}) => ({
    name, closest: () => null, getBoundingClientRect: () => ({ left, top, width, height, right: left + width, bottom: top + height }), ...extra
});
const root = (nodes) => ({ querySelectorAll: () => nodes });
const video = (time, duration) => ({ currentTime: time, duration });

// Mesures prises sur le stick : barre de 96 a 1824 px (1728 de large), 10 px de haut, a y=709 ; lue jusqu'a 76 %.
function page() {
    const track = node('track', 96, 709, 1728, 10);
    const buffered = node('buffered', 96, 709, 1323 + 55, 10);
    const played = node('played', 96, 709, 1728 * 0.76, 10);
    return { track, buffered, played, nodes: [node('page', 0, 0, 1920, 1080), node('controles', 96, 660, 1728, 190), node('titre', 96, 100, 1200, 160), track, buffered, played, node('bouton', 912, 741, 96, 96)] };
}

test('trouve la bande et la partie lue', () => {
    const p = page();
    const bar = findBar(root(p.nodes), video(11 * 60 + 19, 14 * 60 + 47), SCREEN);
    assert.equal(bar.track, p.track);
    assert.equal(bar.played, p.played);
});

test('la zone tampon plus large que la partie lue n\'est pas prise pour elle', () => {
    const p = page();
    const bar = findBar(root(p.nodes), video(11 * 60 + 19, 14 * 60 + 47), SCREEN);
    assert.notEqual(bar.played, p.buffered);
});

test('debut de video : la bande est trouvee, pas de partie lue ambigue', () => {
    const p = page();
    const bar = findBar(root(p.nodes), video(0, 600), SCREEN);
    assert.equal(bar.track, p.track);
    assert.equal(bar.played, null);
});

test('la bande du haut de l\'ecran ou trop epaisse est ignoree', () => {
    const bar = findBar(root([node('entete', 96, 20, 1728, 10), node('grosse', 96, 700, 1728, 120)]), video(10, 100), SCREEN);
    assert.equal(bar, null);
});

test('les segments SponsorBlock ne sont jamais pris pour la bande ni la partie lue', () => {
    const p = page();
    const seg = node('segments', 96, 709, 1728, 10, { closest: () => ({}) });
    const bar = findBar(root([seg, ...p.nodes]), video(11 * 60 + 19, 14 * 60 + 47), SCREEN);
    assert.notEqual(bar.track, seg);
    assert.notEqual(bar.played, seg);
});
