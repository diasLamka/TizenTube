import assert from 'node:assert';
import test from 'node:test';
import { nextOf, pipLayout, PIP_CORNERS, setPanelOpen, visibleCorner, isWatchPage } from './pipState.js';

test('la taille moyenne reprend la position d\'origine du mini lecteur', () => {
    const layout = pipLayout('bottomRight', 'medium', 1920, 1080);
    assert.ok(Math.abs(layout.left - 0.68 * 1920) < 2);
    assert.ok(Math.abs(layout.top - 0.68 * 1080) < 2);
    assert.ok(Math.abs(layout.width - 1920 / 3.5) < 0.01);
});

test('chaque coin garde la même marge avec le bord', () => {
    PIP_CORNERS.forEach((corner) => ['small', 'medium', 'large'].forEach((size) => {
        const l = pipLayout(corner, size, 1920, 1080);
        assert.ok(l.left >= 65 - 0.01 && l.left + l.width <= 1920 - 65 + 0.01, `${corner} ${size} horizontal`);
        assert.ok(l.top >= 36 && l.top + l.height <= 1080 - 36 + 0.01, `${corner} ${size} vertical`);
        assert.ok(l.width < 960, 'moins de la moitie de l\'ecran');
    }));
});

test('les coins se suivent en boucle', () => {
    assert.strictEqual(nextOf(PIP_CORNERS, 'bottomLeft'), 'bottomRight');
    assert.strictEqual(nextOf(PIP_CORNERS, 'bottomRight'), 'topRight');
});

import { matchesPipLayout } from './pipState.js';

test('reconnaît un emplacement du mini lecteur, pas un Short ni un aperçu', () => {
    const l = pipLayout('topLeft', 'small', 1920, 1080);
    assert.ok(matchesPipLayout(l, 1920, 1080));
    assert.ok(!matchesPipLayout({ left: 700, top: 100, width: 400, height: 710 }, 1920, 1080));
    assert.ok(!matchesPipLayout({ left: 160, top: 240, width: 720, height: 405 }, 1920, 1080));
});

test('un panneau latéral ouvert range la vidéo à gauche, sans changer de hauteur', () => {
    assert.equal(setPanelOpen(true), true);
    assert.equal(setPanelOpen(true), false);
    assert.equal(visibleCorner('topRight'), 'topLeft');
    assert.equal(visibleCorner('bottomRight'), 'bottomLeft');
    setPanelOpen(false);
    assert.equal(visibleCorner('bottomRight'), 'bottomRight');
});

test('seule la page de lecture fait quitter le mini lecteur', () => {
    assert.equal(isWatchPage('#/watch?v=abc'), true);
    assert.equal(isWatchPage('#/'), false);
    assert.equal(isWatchPage('#/browse?c=FEsubscriptions'), false);
});
