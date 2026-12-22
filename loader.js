// Chargeur de TizenTube Cobalt : c'est lui que l'APK modifiée télécharge sur
// https://cdn.jsdelivr.net/gh/diasLamka/TizenTube@live/userScript.js
//
// Pourquoi un chargeur : jsDelivr garde l'adresse « branche live » en cache jusqu'à 12 h
// et la purge ne suffit pas (constaté). Ce fichier-ci ne change presque jamais, son cache
// n'a donc aucune importance. Il demande à GitHub le commit actuel de `live`, puis charge
// le vrai script (tizentube.js) à ce commit précis : une adresse qui nomme un commit ne peut
// pas renvoyer une ancienne copie.
//
// Pour ne pas retarder le démarrage, le téléchargement commence tout de suite avec le dernier
// commit connu (mémorisé) ; il n'est refait que si GitHub annonce un commit plus récent.
// Fichier volontairement en ES5 simple, sans compilation.
(function () {
    'use strict';
    if (window.__ttxLoader) return;
    window.__ttxLoader = true;

    var REPOSITORY = 'diasLamka/TizenTube';
    var BRANCH = 'live';
    var FILE = 'tizentube.js';
    var KEY = 'ttx_live_sha';
    var TIMEOUT = 10000;
    var SHA = /^[0-9a-f]{40}$/;

    function get(url, headers) {
        var controller = typeof AbortController === 'function' ? new AbortController() : null;
        var timer = controller ? setTimeout(function () { controller.abort(); }, TIMEOUT) : null;
        return fetch(url, { headers: headers || {}, cache: 'no-store', signal: controller ? controller.signal : undefined })
            .then(function (response) {
                if (timer) clearTimeout(timer);
                if (!response.ok) throw new Error(url + ' : HTTP ' + response.status);
                return response.text();
            }, function (error) {
                if (timer) clearTimeout(timer);
                throw error;
            });
    }

    function remembered() {
        try { return window.localStorage.getItem(KEY); } catch (e) { return null; }
    }

    function remember(sha) {
        try { window.localStorage.setItem(KEY, sha); } catch (e) { /* stockage plein ou refusé : sans gravité */ }
    }

    function liveSha() {
        return get('https://api.github.com/repos/' + REPOSITORY + '/commits/' + BRANCH + '?t=' + Date.now(),
            { Accept: 'application/vnd.github.sha' }).then(function (text) {
            var sha = text.trim();
            if (!SHA.test(sha)) throw new Error('commit illisible');
            return sha;
        });
    }

    function looksLikeScript(text) {
        var start = text.replace(/^\s+/, '').charAt(0);
        return text.length > 1000 && start !== '<' && start !== '{';
    }

    function script(url) {
        return get(url).then(function (text) {
            if (!looksLikeScript(text)) throw new Error(url + ' : ce n\'est pas un script');
            return text;
        });
    }

    // À un commit donné, via jsDelivr (hôte autorisé par la page) puis GitHub brut. Les deux sont figés par le commit.
    function pinned(sha) {
        return script('https://cdn.jsdelivr.net/gh/' + REPOSITORY + '@' + sha + '/' + FILE).catch(function (error) {
            console.warn('TizenTube :', error.message);
            return script('https://raw.githubusercontent.com/' + REPOSITORY + '/' + sha + '/' + FILE);
        });
    }

    // La page YouTube impose les Trusted Types (require-trusted-types-for 'script') : une chaîne brute
    // ne peut pas être exécutée. Sans liste de noms imposée, on peut créer notre propre politique.
    var policy = null;
    function trusted(text) {
        if (policy === null) {
            policy = false;
            try {
                if (window.trustedTypes && window.trustedTypes.createPolicy) {
                    policy = window.trustedTypes.createPolicy('tizentube-loader', { createScript: function (value) { return value; } });
                }
            } catch (e) { console.warn('TizenTube : politique Trusted Types refusée (' + e.message + ')'); }
        }
        return policy ? policy.createScript(text) : text;
    }

    // Deux façons d'exécuter le script, de la plus simple à la plus tolérante.
    function execute(text, name) {
        var code = text + '\n//# sourceURL=' + name;
        var attempts = [
            function () { (0, eval)(trusted(code)); },
            function () {
                var element = document.createElement('script');
                var withNonce = document.querySelector('script[nonce]');
                if (withNonce && withNonce.nonce) element.setAttribute('nonce', withNonce.nonce);
                element.text = trusted(code);
                (document.head || document.documentElement).appendChild(element);
            }
        ];
        var lastError = null;
        for (var i = 0; i < attempts.length; i++) {
            try {
                attempts[i]();
                console.info('TizenTube : script exécuté (méthode ' + (i + 1) + ').');
                return;
            } catch (error) {
                lastError = error;
                console.warn('TizenTube : méthode ' + (i + 1) + ' refusée (' + error.message + ').');
            }
        }
        throw lastError;
    }

    function run(text, sha) {
        execute(text, 'tizentube-' + sha.slice(0, 7) + '.js');
        if (SHA.test(sha)) remember(sha);
    }

    var known = remembered();
    if (known && !SHA.test(known)) known = null;
    var early = known ? pinned(known) : null;
    if (early) early.catch(function () { /* traité plus bas */ });

    liveSha().then(function (sha) {
        if (sha === known && early) return early.then(function (text) { run(text, sha); });
        return pinned(sha).then(function (text) { run(text, sha); });
    }).catch(function (error) {
        console.warn('TizenTube : commit de live introuvable (' + error.message + '), repli.');
        // GitHub injoignable ou limite atteinte : dernier commit connu, sinon copie de la branche (peut dater).
        var branchCopy = function () { return script('https://cdn.jsdelivr.net/gh/' + REPOSITORY + '@' + BRANCH + '/' + FILE); };
        var fallback = early ? early.catch(branchCopy) : branchCopy();
        return fallback.then(function (text) { run(text, known || BRANCH + '-cache'); });
    }).catch(function (error) {
        console.error('TizenTube : impossible de charger le script (' + error.message + ').');
    });
})();
