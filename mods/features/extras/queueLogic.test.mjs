// node --test mods/features/extras/queueLogic.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { videoIdOf, describeVideo, tileFor, moveVideo, removeVideo, uniqueVideos } from './queueLogic.js';

const tile = (id, title, channel) => ({ tileRenderer: { contentId: id, metadata: { tileMetadataRenderer: { title: { simpleText: title }, lines: [{ lineRenderer: { items: [{ lineItemRenderer: { text: { runs: [{ text: channel }] } } }] } }] } } } });
const lockup = (id, title, channel) => ({ lockupViewModel: { contentId: id, metadata: { lockupMetadataViewModel: { title: { content: title }, metadata: { contentMetadataViewModel: { metadataRows: [{ metadataParts: [{ text: { content: channel } }] }] } } } } } });

test("l'identifiant se lit sur les deux formes de tuile", () => {
    assert.equal(videoIdOf(tile('abc', 'T', 'C')), 'abc');
    assert.equal(videoIdOf(lockup('def', 'T', 'C')), 'def');
    assert.equal(videoIdOf({ contentId: 'ghi' }), 'ghi');
    assert.equal(videoIdOf(null), null);
});

test('le resume garde identifiant, titre et chaine', () => {
    assert.deepEqual(describeVideo(tile('abc', 'Titre', 'Chaine')), { id: 'abc', title: 'Titre', channel: 'Chaine' });
    assert.deepEqual(describeVideo(lockup('def', 'Autre', 'Chaine 2')), { id: 'def', title: 'Autre', channel: 'Chaine 2' });
    assert.equal(describeVideo({}), null);
});

test("une tuile reconstruite se lit comme l'originale", () => {
    const rebuilt = tileFor({ id: 'abc', title: 'Titre', channel: 'Chaine' });
    assert.equal(videoIdOf(rebuilt), 'abc');
    assert.deepEqual(describeVideo(rebuilt), { id: 'abc', title: 'Titre', channel: 'Chaine' });
    assert.deepEqual(rebuilt.tileRenderer.onSelectCommand, { watchEndpoint: { videoId: 'abc' } });
});

test('deplacer une video ne modifie pas la liste d origine', () => {
    const list = ['a', 'b', 'c', 'd'];
    assert.deepEqual(moveVideo(list, 1, -1), ['b', 'a', 'c', 'd']);
    assert.deepEqual(moveVideo(list, 1, 2), ['a', 'c', 'd', 'b']);
    assert.deepEqual(list, ['a', 'b', 'c', 'd']);
});

test('un deplacement hors de la liste ne change rien', () => {
    const list = ['a', 'b', 'c'];
    assert.deepEqual(moveVideo(list, 0, -1), list);
    assert.deepEqual(moveVideo(list, 2, 1), list);
    assert.deepEqual(moveVideo(list, 5, 1), list);
});

test('retirer une video', () => {
    assert.deepEqual(removeVideo(['a', 'b', 'c'], 1), ['a', 'c']);
    assert.deepEqual(removeVideo(['a', 'b'], 9), ['a', 'b']);
});

test('les doublons sont ecartes', () => {
    const videos = [{ id: 'a' }, { id: 'b' }, { id: 'a' }, null, { id: '' }];
    assert.deepEqual(uniqueVideos(videos), [{ id: 'a' }, { id: 'b' }]);
});
