// node --test mods/features/extras/commentLinks.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findVideoLinks, linkComments, commentLinksOf } from './commentLinks.js';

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
    ['https://www.youtube.com/@chaine', 'https://exemple.com/watch?v=' + ID, 'youtu.be/court', 'x' + 'youtu.be/' + ID].forEach((text) =>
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

test('playlist : lien ouvrant la playlist, ponctuation exclue', () => {
    const text = 'TOUS LES FILMS dispo ici https://www.youtube.com/playlist?list=PLk280nmxFVb4CQJ6vT9B0N92Y_Eug4gTL CONCOURS https://www.instant-gaming.com/fr/giveaway/x';
    const links = findVideoLinks(text);
    assert.equal(links.length, 1);
    assert.equal(links[0].playlistId, 'PLk280nmxFVb4CQJ6vT9B0N92Y_Eug4gTL');
    assert.equal(text.substr(links[0].start, links[0].length), 'https://www.youtube.com/playlist?list=PLk280nmxFVb4CQJ6vT9B0N92Y_Eug4gTL');
    const content = { content: text };
    linkComments({ commentEntityPayload: { properties: { content } } }, 'commentEntityPayload');
    assert.equal(content.commandRuns[0].onTap.innertubeCommand.browseEndpoint.browseId, 'VLPLk280nmxFVb4CQJ6vT9B0N92Y_Eug4gTL');
});

test('video dans une playlist : la liste est conservee dans le point d arrivee', () => {
    const [link] = findVideoLinks(`https://www.youtube.com/watch?v=${ID}&list=PLk280nmxFVb4CQJ6vT9B0N92Y_Eug4gTL`);
    assert.equal(link.videoId, ID);
    assert.equal(link.playlistId, 'PLk280nmxFVb4CQJ6vT9B0N92Y_Eug4gTL');
});

test('un run lie a une simple adresse (redirection) recoit la lecture de la playlist', () => {
    const url = 'https://www.youtube.com/playlist?list=PLk280nmxFVb4CQJ6vT9B0N92Y_Eug4gTL';
    const response = { contentText: { runs: [
        { text: 'TOUS LES FILMS ' },
        { text: url, navigationEndpoint: { urlEndpoint: { url: 'https://www.youtube.com/redirect?q=x' } } },
        { text: 'CONCOURS', navigationEndpoint: { urlEndpoint: { url: 'https://exemple.com' } } }
    ] } };
    linkComments(response, '"commentRenderer"');
    const runs = response.contentText.runs;
    assert.equal(runs[1].navigationEndpoint.browseEndpoint.browseId, 'VLPLk280nmxFVb4CQJ6vT9B0N92Y_Eug4gTL');
    assert.equal(runs[1].navigationEndpoint.urlEndpoint, undefined);
    assert.ok(runs[2].navigationEndpoint.urlEndpoint);
});

test('les liens des commentaires sont retenus par video, sans doublon, avec un message une fois', () => {
    const said = [];
    const url = 'https://www.youtube.com/playlist?list=PLk280nmxFVb4CQJ6vT9B0N92Y_Eug4gTL';
    const make = () => ({ commentThreadRenderer: { texte: `film ${url} et https://youtu.be/${ID}?t=30` } });
    linkComments(make(), '"commentThreadRenderer"', (message) => said.push(message), 'video-A');
    linkComments(make(), '"commentThreadRenderer"', (message) => said.push(message), 'video-A');
    assert.equal(commentLinksOf('video-A').length, 2);
    assert.equal(commentLinksOf('video-B').length, 0);
    assert.equal(said.length, 1);
    const video = commentLinksOf('video-A').find((link) => link.videoId);
    assert.equal(video.startTime, 30);
});

test('une carte par lien est inseree sous le commentaire qui le contient, jamais sous un autre', () => {
    const url = 'https://www.youtube.com/playlist?list=PLk280nmxFVb4CQJ6vT9B0N92Y_Eug4gTL';
    const response = { continuationContents: { itemSectionContinuation: { contents: [
        { commentThreadRenderer: { texte: 'TOUS LES FILMS ' + url } },
        { commentThreadRenderer: { texte: 'bonjour' } },
        { commentThreadRenderer: { texte: 'a ' + 'https://youtu.be/' + ID + ' b' } }
    ] } } };
    linkComments(response, '"commentThreadRenderer"');
    const contents = response.continuationContents.itemSectionContinuation.contents;
    assert.equal(contents.length, 5);
    assert.ok(contents[1].compactLinkRenderer);
    assert.equal(contents[1].compactLinkRenderer.serviceEndpoint.commandExecutorCommand.commands[0].customAction.parameters.playlistId, 'PLk280nmxFVb4CQJ6vT9B0N92Y_Eug4gTL');
    assert.ok(contents[2].commentThreadRenderer);
    assert.ok(contents[3].commentThreadRenderer);
    assert.ok(contents[4].compactLinkRenderer);
    assert.equal(contents[0].commentThreadRenderer.texte, 'TOUS LES FILMS ▶ Playlist YouTube');
    assert.equal(contents[3].commentThreadRenderer.texte, 'a ▶ Vidéo YouTube b');
    assert.equal(contents[2].commentThreadRenderer.texte, 'bonjour');
    linkComments(response, '"commentThreadRenderer"');
    assert.equal(response.continuationContents.itemSectionContinuation.contents.length, 5);
});
