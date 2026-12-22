// node --test loader/launcher.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const source = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'launcher.js'), 'utf8').replace("'__APP__'", "'new'");
const payload = (name) => `window.__ran = (window.__ran || []).concat(${JSON.stringify(name)});\n` + '/* '.padEnd(1200, 'x') + ' */';

async function launch({ stored, answer, full }) {
    const requested = [];
    const store = new Map(stored ? [['ttx_app_copy', stored]] : []);
    const window = {
        localStorage: {
            getItem: (k) => store.get(k) ?? null,
            setItem: (k, v) => { if (full) throw new Error('quota'); store.set(k, v); },
            removeItem: (k) => store.delete(k)
        }
    };
    window.window = window;
    const context = vm.createContext({
        window, console: { warn() {}, error() {} },
        fetch: async (url) => {
            requested.push(url);
            return { ok: true, status: 200, text: async () => answer };
        }
    });
    vm.runInContext(source, context);
    await new Promise((done) => setTimeout(done, 30));
    return { ran: Array.from(window.__ran || []), requested, copy: store.get('ttx_app_copy') };
}

test('premier lancement : téléchargé, exécuté, gardé', async () => {
    const r = await launch({ answer: payload('reseau') });
    assert.deepEqual(r.ran, ['reseau']);
    assert.ok(r.copy.startsWith('new\n'));
});

test('copie à jour : lancée sans rien télécharger', async () => {
    const r = await launch({ stored: `new\n${payload('copie')}`, answer: payload('reseau') });
    assert.deepEqual(r.ran, ['copie']);
    assert.equal(r.requested.length, 0);
});

test('copie ancienne : lancée, la nouvelle est gardée pour la prochaine fois', async () => {
    const r = await launch({ stored: `old\n${payload('copie')}`, answer: payload('reseau') });
    assert.deepEqual(r.ran, ['copie']);
    assert.equal(r.copy, `new\n${payload('reseau')}`);
});

test('copie abîmée : oubliée, on repart du réseau', async () => {
    const r = await launch({ stored: 'new\nceci n\'est pas du code (', answer: payload('reseau') });
    assert.deepEqual(r.ran, ['reseau']);
});

test('stockage plein : le script tourne et aucune vieille copie ne reste', async () => {
    const r = await launch({ stored: `old\n${payload('copie')}`, answer: payload('reseau'), full: true });
    assert.deepEqual(r.ran, ['copie']);
    assert.equal(r.copy, undefined);
});

test('page d\'erreur à la place du script : jamais gardée', async () => {
    const r = await launch({ answer: '<html>'.padEnd(1500, ' ') });
    assert.deepEqual(r.ran, []);
    assert.equal(r.copy, undefined);
});
