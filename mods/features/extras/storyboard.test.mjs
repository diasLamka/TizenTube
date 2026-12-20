import assert from 'node:assert';
import test from 'node:test';
import { frameAt, parseStoryboard, pickLevel, sheetUrl } from './storyboard.js';

const SPEC = 'https://i.ytimg.com/sb/ID/storyboard3_L$L/$N.jpg?sqp=abc|48#27#100#10#10#0#default#rs$A|80#45#100#10#10#0#M$M#rs$B|160#90#100#5#5#10000#M$M#rs$C';

test('lit les niveaux de qualité', () => {
    const levels = parseStoryboard(SPEC, 1000);
    assert.strictEqual(levels.length, 3);
    assert.strictEqual(levels[0].interval, 10);
    assert.ok(levels[2].url.indexOf('storyboard3_L2/M$M.jpg') !== -1);
    assert.ok(levels[2].url.endsWith('&sigh=rs%24C'));
});

test('choisit la plus petite qualité lisible', () => {
    assert.strictEqual(pickLevel(parseStoryboard(SPEC, 1000)).width, 160);
    assert.strictEqual(pickLevel(parseStoryboard(SPEC, 1000), 500).width, 160);
    assert.strictEqual(pickLevel([]), null);
});

test('retrouve la vignette d\'un instant', () => {
    const level = parseStoryboard(SPEC, 1000)[2];
    assert.deepStrictEqual(frameAt(level, 0), { sheet: 0, column: 0, row: 0 });
    assert.deepStrictEqual(frameAt(level, 80), { sheet: 0, column: 3, row: 1 });
    assert.deepStrictEqual(frameAt(level, 260), { sheet: 1, column: 1, row: 0 });
    assert.deepStrictEqual(frameAt(level, 99999), { sheet: 3, column: 4, row: 4 });
    assert.ok(sheetUrl(level, 2).indexOf('/M2.jpg') !== -1);
});

test('ignore une chaîne vide ou abîmée', () => {
    assert.deepStrictEqual(parseStoryboard('', 100), []);
    assert.deepStrictEqual(parseStoryboard('base|0#0#0#0#0#0#x#y', 100), []);
});
