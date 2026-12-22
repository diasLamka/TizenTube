// Petit lanceur, publié sous le nom tizentube.js : c'est le fichier que le chargeur (figé dans l'APK) télécharge
// à chaque démarrage. Le vrai script (app.js) est gardé sur l'appareil et exécuté aussitôt, pour que les filtres
// soient en place avant l'affichage de l'accueil. Une nouvelle version est téléchargée en arrière-plan et
// s'applique au lancement suivant : deux versions ne sont jamais exécutées à la fois.
// Fichier en ES5 simple, sans compilation. __APP__ est remplacé à la publication par le commit qui contient app.js.
(function () {
    'use strict';
    if (window.__ttxLauncher) return;
    window.__ttxLauncher = true;

    var APP = '84c81b771b68070cd9b4a88e20db95fd35d9ed61';
    var URL = 'https://cdn.jsdelivr.net/gh/diasLamka/TizenTube@' + APP + '/app.js';
    var KEY = 'ttx_app_copy';

    function read() {
        try {
            var stored = window.localStorage.getItem(KEY);
            var cut = stored ? stored.indexOf('\n') : -1;
            return cut > 0 ? { version: stored.slice(0, cut), code: stored.slice(cut + 1) } : null;
        } catch (e) { return null; }
    }

    function forget() {
        try { window.localStorage.removeItem(KEY); } catch (e) { /* sans stockage, rien à oublier */ }
    }

    function store(code) {
        try {
            window.localStorage.setItem(KEY, APP + '\n' + code);
            console.warn('TizenTube lanceur : copie enregistrée.');
        } catch (e) {
            // Une ancienne copie restée en place serait relancée pour toujours.
            forget();
            console.warn('TizenTube lanceur : stockage refusé (' + e.message + ').');
        }
    }

    function download() {
        return fetch(URL, { cache: 'force-cache' }).then(function (response) {
            if (!response.ok) throw new Error('HTTP ' + response.status);
            return response.text();
        }).then(function (code) {
            var start = code.replace(/^\s+/, '').charAt(0);
            if (code.length < 1000 || start === '<' || start === '{') throw new Error('ce n\'est pas un script');
            return code;
        });
    }

    var policy = null;
    function trusted(text) {
        if (policy === null) {
            policy = false;
            try {
                if (window.trustedTypes && window.trustedTypes.createPolicy) {
                    policy = window.trustedTypes.createPolicy('tizentube-launcher', { createScript: function (value) { return value; } });
                }
            } catch (e) { console.warn('TizenTube lanceur : politique refusée (' + e.message + ')'); }
        }
        return policy ? policy.createScript(text) : text;
    }

    function execute(code) {
        (0, eval)(trusted(code));
    }

    // Le script manipule la page : on attend qu'elle ait un corps.
    function whenReady(action) {
        if (typeof document === 'undefined' || document.body) action();
        else document.addEventListener('DOMContentLoaded', action);
    }

    function fromNetwork() {
        download().then(function (code) {
            whenReady(function () {
                execute(code);
                store(code);
            });
        }).catch(function (error) {
            console.error('TizenTube lanceur : script introuvable (' + error.message + ').');
        });
    }

    var copy = read();
    if (!copy) {
        fromNetwork();
        return;
    }
    whenReady(function () {
        try {
            execute(copy.code);
            console.warn('TizenTube lanceur : copie lancée.');
        } catch (e) {
            console.warn('TizenTube lanceur : copie inutilisable (' + e.message + ').');
            forget();
            fromNetwork();
            return;
        }
        if (copy.version !== APP) {
            download().then(store).catch(function (error) {
                console.warn('TizenTube lanceur : mise à jour remise à plus tard (' + error.message + ').');
            });
        }
    });
})();
