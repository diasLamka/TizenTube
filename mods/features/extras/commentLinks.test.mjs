// node --test mods/features/extras/commentLinks.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findVideoLinks, linkComments } from './commentLinks.js';

const ID = 'dQw4w9WgXcQ';

test('reconnait les formes d\'adresses de videos', () => {
    const texts = [
        `https://www.youtube.com/watch?v=${ID}`, `https://youtu.be/${ID}`, `youtu.be/${ID}`, `https://m.youtube.com/shorts/${ID}`,
        `https://www.youtube.com/live/${ID}`, `https://www.youtube.com/embed/${ID}`, `https://www.youtube.com/watch?feature=share&v=${ID}`
    ];
    texts.forEach((text) => assert.equal(findVideoLinks(`regarde ${text} !`)[0]?.videoId, ID, text));
});

test('la ponctuation finale n\'est pas dans le lien, le temps de depart est lu', () => {
    const [link] = findVideoLinks(`voir (https://youtu.be/${ID}?t=1m30s).`);
    assert.equal(link.startTime, 90);
    const text = `voir (https://youtu.be/${ID}?t=1m30s).`;
    assert.equal(text.substr(link.start, link.length), `https://youtu.be/${ID}?t=1m30s`);
});

test('ignore ce qui n\'est pas une video', () => {
    ['https://www.youtube.com/@chaine', 'https://www.youtube.com/playlist?list=PLabc', 'https://exemple.com/watch?v=' + ID, 'youtu.be/court', 'x' + 'youtu.be/' + ID].forEach((text) =>
        assert.deepEqual(findVideoLinks(text), [], text));
});

test('forme runs : le texte est decoupe et le lien recoit un point d\'arrivee', () => {
    const response = { contentText: { runs: [{ text: `salut https://youtu.be/${ID}?t=10 merci` }] } };
    linkComments(response, '"commentRenderer"');
    const runs = response.contentText.runs;
    assert.deepEqual(runs.map((run) => run.text), ['salut ', `https://youtu.be/${ID}?t=10`, ' merci']);
    assert.equal(runs[1].navigationEndpoint.watchEndpoint.videoId, ID);
    assert.equal(runs[1].navigationEndpoint.watchEndpoint.startTimeSeconds, 10);
    assert.equal(runs[0].navigationEndpoint, undefined);
});

test('forme commandRuns : plage ajoutee, plages existantes conservees', () => {
    const text = `a https://youtu.be/${ID} b @quelquun`;
    const content = { content: text, commandRuns: [{ startIndex: text.indexOf('@'), length: 9, onTap: { innertubeCommand: { browseEndpoint: {} } } }] };
    const response = { frameworkUpdates: { entityBatchUpdate: { mutations: [{ payload: { commentEntityPayload: { properties: { content } } } }] } } };
    linkComments(response, 'commentEntityPayload');
    assert.equal(content.commandRuns.length, 2);
    assert.equal(content.commandRuns[0].startIndex, 2);
    assert.equal(content.commandRuns[0].onTap.innertubeCommand.watchEndpoint.videoId, ID);
    assert.ok(content.commandRuns[1].onTap.innertubeCommand.browseEndpoint);
});

test('une plage deja liee n\'est pas doublee', () => {
    const text = `https://youtu.be/${ID}`;
    const content = { content: text, commandRuns: [{ startIndex: 0, length: text.length, onTap: { innertubeCommand: { urlEndpoint: { url: 'x' } } } }] };
    linkComments({ commandEntityPayloadHolder: { commentEntityPayload: { properties: { content } } } }, 'commentEntityPayload');
    assert.equal(content.commandRuns.length, 1);
});

test('une reponse sans commentaires n\'est jamais parcourue ni modifiee', () => {
    const response = { contentText: { runs: [{ text: `https://youtu.be/${ID}` }] } };
    linkComments(response, '{"autre":"chose"}');
    assert.equal(response.contentText.runs[0].navigationEndpoint, undefined);
});
