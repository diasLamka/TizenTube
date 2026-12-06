// node --test loader/loader.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const source = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'loader.js'), 'utf8');
const SHA_OLD = 'a'.repeat(40);
const SHA_NEW = 'b'.repeat(40);
const payload = (name) => `window.__ran = (window.__ran || []).concat(${JSON.stringify(name)});\n` + '/* '.padEnd(1200, 'x') + ' */';

// routes : { fragment d'adresse: réponse | Error } ; la première clé contenue dans l'adresse gagne.
async function load({ routes, stored }) {
    const requested = [];
    const store = new Map(stored ? [['ttx_live_sha', stored]] : []);
    const window = {
        localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }
    };
    window.window = window;
    const context = vm.createContext({
        window, console: { warn() {}, error() {} }, setTimeout, clearTimeout, Promise, Date, AbortController,
        fetch: async (url) => {
            requested.push(url);
            const key = Object.keys(routes).find((fragment) => url.includes(fragment));
            const answer = key === undefined ? new Error('pas de route') : routes[key];
            if (answer instanceof Error) throw answer;
            return { ok: answer.status ? answer.status < 400 : true, status: answer.status || 200, text: async () => answer.body };
        }
    });
    vm.runInContext(source, context);
    await new Promise((done) => setTimeout(done, 50));
    return { ran: Array.from(window.__ran || []), requested, store };
}

const api = (sha) => ({ body: sha + '\n' });
const pinnedUrl = (sha) => `raw.githubusercontent.com/diasLamka/TizenTube/${sha}/tizentube.js`;

test('premier lancement : commit de live puis script a ce commit, commit memorise', async () => {
    const r = await load({ routes: { 'api.github.com': api(SHA_NEW), [pinnedUrl(SHA_NEW)]: { body: payload('nouveau') } } });
    assert.deepEqual(r.ran, ['nouveau']);
    assert.equal(r.store.get('ttx_live_sha'), SHA_NEW);
});

test('commit inchange : un seul telechargement du script', async () => {
    const r = await load({ stored: SHA_NEW, routes: { 'api.github.com': api(SHA_NEW), [pinnedUrl(SHA_NEW)]: { body: payload('nouveau') } } });
    assert.deepEqual(r.ran, ['nouveau']);
    assert.equal(r.requested.filter((u) => u.includes('tizentube.js')).length, 1);
});

test('nouvelle publication : le script du nouveau commit remplace l\'ancien, jamais les deux', async () => {
    const r = await load({ stored: SHA_OLD, routes: {
        'api.github.com': api(SHA_NEW),
        [pinnedUrl(SHA_OLD)]: { body: payload('ancien') },
        [pinnedUrl(SHA_NEW)]: { body: payload('nouveau') }
    } });
    assert.deepEqual(r.ran, ['nouveau']);
    assert.equal(r.store.get('ttx_live_sha'), SHA_NEW);
});

test('GitHub injoignable : dernier commit connu', async () => {
    const r = await load({ stored: SHA_OLD, routes: { 'api.github.com': { status: 403, body: 'limite' }, [pinnedUrl(SHA_OLD)]: { body: payload('ancien') } } });
    assert.deepEqual(r.ran, ['ancien']);
});

test('GitHub brut en panne : jsDelivr au meme commit', async () => {
    const r = await load({ routes: { 'api.github.com': api(SHA_NEW), 'raw.githubusercontent.com': new Error('hors ligne'), [`@${SHA_NEW}/tizentube.js`]: { body: payload('cdn') } } });
    assert.deepEqual(r.ran, ['cdn']);
});

test('rien de connu et GitHub injoignable : copie de la branche en dernier recours', async () => {
    const r = await load({ routes: { 'api.github.com': new Error('hors ligne'), '@live/tizentube.js': { body: payload('branche') } } });
    assert.deepEqual(r.ran, ['branche']);
});

test('une page HTML n\'est jamais executee', async () => {
    const r = await load({ routes: { 'api.github.com': api(SHA_NEW), 'tizentube.js': { body: '<html>'.padEnd(1500, ' ') } } });
    assert.deepEqual(r.ran, []);
});

test('un commit memorise invalide est ignore', async () => {
    const r = await load({ stored: 'pas-un-sha', routes: { 'api.github.com': api(SHA_NEW), [pinnedUrl(SHA_NEW)]: { body: payload('nouveau') } } });
    assert.deepEqual(r.ran, ['nouveau']);
});
