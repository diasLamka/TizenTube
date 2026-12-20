// Vérifie la détection du rouge de YouTube dans un style calculé (copie de la logique de playerBar.js).
import assert from 'node:assert';
import test from 'node:test';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('./playerBar.js', import.meta.url), 'utf8');
const body = source.slice(source.indexOf('function isRed(style) {'), source.indexOf('function scanScrub()'));
const isRed = new Function(`${body}; return isRed;`)();

test('reconnaît un dégradé rouge', () => {
    assert.ok(isRed({ backgroundColor: 'rgba(0, 0, 0, 0)', backgroundImage: 'linear-gradient(to right, rgb(255, 0, 51), rgb(255, 0, 51))' }));
});
test('reconnaît un fond rouge uni', () => {
    assert.ok(isRed({ backgroundColor: 'rgb(255, 0, 51)', backgroundImage: 'none' }));
});
test('ignore le violet, le gris et le transparent', () => {
    assert.ok(!isRed({ backgroundColor: 'rgb(179, 136, 255)', backgroundImage: 'none' }));
    assert.ok(!isRed({ backgroundColor: 'rgba(255, 255, 255, 0.3)', backgroundImage: 'none' }));
    assert.ok(!isRed({ backgroundColor: 'rgba(0, 0, 0, 0)', backgroundImage: 'linear-gradient(to right, rgba(0, 0, 0, 0), rgba(0, 0, 0, 0.6))' }));
});
