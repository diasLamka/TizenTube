import test from 'node:test';
import assert from 'node:assert/strict';
import { pushRecent, queryFromHash, chaptersFromText, unseenOnly, markSeen } from './lists.js';

test('pushRecent deduplicates and caps', () => {
    let list = [];
    for (const q of ['a', 'b', 'c', 'a']) list = pushRecent(list, { q }, 'q', 3);
    assert.deepEqual(list.map((x) => x.q), ['a', 'c', 'b']);
    list = pushRecent(list, { q: 'd' }, 'q', 3);
    assert.deepEqual(list.map((x) => x.q), ['d', 'a', 'c']);
});

test('queryFromHash reads search queries', () => {
    assert.equal(queryFromHash('#/results?search_query=moteur+1.5%20dci'), 'moteur 1.5 dci');
    assert.equal(queryFromHash('#/search?foo=1&query=voiture'), 'voiture');
    assert.equal(queryFromHash('#/watch?v=abc'), null);
    assert.equal(queryFromHash(''), null);
});

test('chaptersFromText needs 3 increasing timestamps', () => {
    const text = '0:00 Intro\n1:30 - Le moteur\n12:05 Conclusion\nmerci';
    assert.deepEqual(chaptersFromText(text), [
        { seconds: 0, label: 'Intro' }, { seconds: 90, label: 'Le moteur' }, { seconds: 725, label: 'Conclusion' }
    ]);
    assert.deepEqual(chaptersFromText('1:00 a\n2:00 b'), []);
    assert.deepEqual(chaptersFromText('5:00 a\n3:00 b\n1:00 c'), []);
    assert.equal(chaptersFromText('1:02:03 Fin\n0:10 x\n0:20 y\n0:30 z').length, 0 + 0);
});

test('unseenOnly and markSeen', () => {
    const items = [{ id: 'a' }, { id: 'b' }, { id: null }];
    assert.deepEqual(unseenOnly(items, (i) => i.id, { a: 1 }).map((i) => i.id), ['b', null]);
    const seen = markSeen({ x: 1, y: 2 }, ['a', 'b'], 10, 3);
    assert.deepEqual(Object.keys(seen).sort(), ['a', 'b', 'y']);
});
