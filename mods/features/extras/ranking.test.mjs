// node --test mods/features/extras/ranking.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bonusFor, rankItems } from './ranking.js';

test('sans statistiques, l ordre ne change pas', () => {
    const items = ['a', 'b', 'c', 'd', 'e', 'f'];
    assert.deepEqual(rankItems(items, () => 0), items);
});

test('une chaine tres regardee remonte', () => {
    const items = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    const seconds = (item) => item === 'h' ? 36000 : 0;
    const ranked = rankItems(items, seconds);
    assert.ok(ranked.indexOf('h') < 3, `h devrait etre en tete, il est en ${ranked.indexOf('h')}`);
    assert.equal(ranked.length, items.length);
});

test('le gain est borne', () => {
    assert.equal(bonusFor(10 ** 9), 10);
    assert.equal(bonusFor(0), 0);
    assert.equal(bonusFor(-5), 0);
    assert.ok(bonusFor(600) > 1.9 && bonusFor(600) < 2.1);
});

test('les listes trop courtes ne sont pas touchees', () => {
    const items = ['a', 'b', 'c'];
    assert.equal(rankItems(items, () => 99999), items);
});

test('l ordre relatif des autres est conserve, la liste d origine aussi', () => {
    const items = ['a', 'b', 'c', 'd', 'e', 'f'];
    const ranked = rankItems(items, (item) => item === 'f' ? 6000 : 0);
    assert.deepEqual(ranked.filter((item) => item !== 'f'), ['a', 'b', 'c', 'd', 'e']);
    assert.deepEqual(items, ['a', 'b', 'c', 'd', 'e', 'f']);
});
