"use strict";

// Chooses where the TV gets the mods script (userScript.js) from.
//
// The built script lives on the `live` branch of the repository. Asking a CDN
// for "the file on branch live" is what went wrong before: jsDelivr keeps the
// branch -> commit lookup cached for hours, so after a publish the fallback kept
// serving the previous build.
//
// So we first resolve the commit that `live` points to *right now* (straight from
// GitHub, no CDN in between), then download the file at that exact commit. A URL
// that names a commit can only ever return that commit's file, so both the main
// address and the CDN fallback return the same, current build.
//
// Order:
//   1. resolve the live commit: GitHub API, then git's own ref listing
//   2. with a commit: raw.githubusercontent.com@commit, then jsDelivr@commit
//   3. without one: raw.githubusercontent.com@live (cache-busted), then the last
//      build this service already loaded, and only then jsDelivr@live, which may
//      be out of date (logged as such)

const fetch = require('node-fetch');

const REPOSITORY = 'diasLamka/TizenTube';
const BRANCH = 'live';
const FILE = 'userScript.js';
const TIMEOUT = 8000;
// Several requests arrive together when the app starts; reuse one result briefly.
const REUSE_FOR = 30 * 1000;

const SHA_PATTERN = /^[0-9a-f]{40}$/;

let lastGood = null; // { sha, text, source, loadedAt }
let pending = null;

function get(targetUrl, headers) {
    return fetch(targetUrl, {
        headers: Object.assign({ 'User-Agent': 'TizenTube', 'Cache-Control': 'no-cache' }, headers || {}),
        timeout: TIMEOUT
    }).then(res => {
        if (!res.ok) throw new Error(`${targetUrl} -> HTTP ${res.status}`);
        return res.text();
    });
}

function fromGitHubApi() {
    return get(`https://api.github.com/repos/${REPOSITORY}/commits/${BRANCH}?t=${Date.now()}`, {
        Accept: 'application/vnd.github.sha'
    }).then(text => text.trim());
}

// Not subject to the API's hourly limit: the same listing `git fetch` reads.
function fromGitRefs() {
    return get(`https://github.com/${REPOSITORY}.git/info/refs?service=git-upload-pack`).then(text => {
        const line = text.split('\n').find(l => l.indexOf(`refs/heads/${BRANCH}`) !== -1);
        const match = line && line.match(/([0-9a-f]{40}) refs\/heads\//);
        if (!match) throw new Error(`refs/heads/${BRANCH} not found`);
        return match[1];
    });
}

function resolveLiveSha() {
    return fromGitHubApi()
        .then(sha => { if (!SHA_PATTERN.test(sha)) throw new Error('bad sha from API'); return sha; })
        .catch(e => {
            console.warn('[TizenTube] live commit via API failed:', e.message);
            return fromGitRefs();
        })
        .then(sha => { if (!SHA_PATTERN.test(sha)) throw new Error('bad sha'); return sha; });
}

function looksLikeScript(text) {
    const start = text.trimStart ? text.trimStart() : text.replace(/^\s+/, '');
    return text.length > 1000 && start.charAt(0) !== '<' && start.charAt(0) !== '{';
}

function tryInOrder(candidates) {
    let chain = Promise.reject(new Error('no source'));
    candidates.forEach(candidate => {
        chain = chain.catch(() => get(candidate.url).then(text => {
            if (!looksLikeScript(text)) throw new Error(`${candidate.url} did not return a script`);
            return { text, source: candidate.name, url: candidate.url };
        }).catch(e => {
            console.warn('[TizenTube] script source failed:', e.message);
            throw e;
        }));
    });
    return chain;
}

function pinnedSources(sha) {
    return [
        { name: 'github', url: `https://raw.githubusercontent.com/${REPOSITORY}/${sha}/${FILE}` },
        { name: 'jsdelivr', url: `https://cdn.jsdelivr.net/gh/${REPOSITORY}@${sha}/${FILE}` }
    ];
}

function load() {
    return resolveLiveSha().then(sha => {
        if (lastGood && lastGood.sha === sha) return lastGood;
        return tryInOrder(pinnedSources(sha)).then(result => Object.assign(result, { sha }), err => {
            if (lastGood) return Object.assign({}, lastGood, { source: 'previous' });
            throw err;
        });
    }, e => {
        console.warn('[TizenTube] could not resolve live commit:', e.message);
        return tryInOrder([
            { name: 'github-branch', url: `https://raw.githubusercontent.com/${REPOSITORY}/${BRANCH}/${FILE}?t=${Date.now()}` }
        ]).then(result => Object.assign(result, { sha: null }), err => {
            if (lastGood) return Object.assign({}, lastGood, { source: 'previous' });
            return tryInOrder([
                { name: 'jsdelivr-branch', url: `https://cdn.jsdelivr.net/gh/${REPOSITORY}@${BRANCH}/${FILE}` }
            ]).then(result => {
                console.warn('[TizenTube] using jsDelivr branch copy, it may be out of date');
                return Object.assign(result, { sha: null, maybeStale: true });
            });
        });
    }).then(result => {
        result.loadedAt = Date.now();
        if (result.source !== 'previous') lastGood = result;
        console.info(`[TizenTube] userScript from ${result.source}${result.sha ? ` @ ${result.sha.slice(0, 7)}` : ''}`);
        return result;
    });
}

// Resolves to { text, sha, source, ... }. Rejects only if every source failed.
function getUserScript() {
    if (lastGood && Date.now() - lastGood.loadedAt < REUSE_FOR) return Promise.resolve(lastGood);
    if (!pending) {
        pending = load().then(r => { pending = null; return r; }, e => { pending = null; throw e; });
    }
    return pending;
}

const SCRIPT_PATH = '/tizentube/userScript.js';

// Same-origin tag: served by whichever local server is handing out the page.
function scriptTag() {
    return `<script src="${SCRIPT_PATH}?ver=${Date.now()}"></script>`;
}

function sendUserScript(res) {
    return getUserScript().then(result => {
        res.writeHead(200, {
            'Content-Type': 'application/javascript; charset=utf-8',
            'Cache-Control': 'no-store',
            'Access-Control-Allow-Origin': '*',
            'X-TizenTube-Source': result.source,
            'X-TizenTube-Commit': result.sha || 'unknown'
        });
        res.end(`/* TizenTube ${result.sha || BRANCH} via ${result.source} */\n${result.text}`);
    }).catch(e => {
        res.writeHead(502, { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(`console.error(${JSON.stringify(`TizenTube: could not load userScript.js (${e.message})`)});`);
    });
}

module.exports = {
    REPOSITORY,
    BRANCH,
    SCRIPT_PATH,
    getUserScript,
    resolveLiveSha,
    scriptTag,
    sendUserScript
};
