// Au démarrage à froid, YouTube charge l'accueil avant que le script soit téléchargé : cette première
// réponse n'est pas filtrée (pubs, classement, file d'attente). Si le script n'a vu aucune page, on
// recharge l'accueil une fois, ce qui le fait repasser par les filtres.
import resolveCommand from '../../resolveCommand.js';
import { isHomePage } from './homeShelf.js';

const CHECK_AFTER_MS = 2500;
const RETRY_AFTER_MS = 6000;

let seen = false;
let reloaded = false;

// Appelé à chaque réponse de page vue par le filtre.
export function markPageSeen() {
    seen = true;
}

function check(retry) {
    if (seen || reloaded) return;
    if (isHomePage()) {
        reloaded = true;
        resolveCommand({ signalAction: { signal: 'SOFT_RELOAD_PAGE' } });
    } else if (retry) {
        setTimeout(() => check(false), RETRY_AFTER_MS);
    }
}

setTimeout(() => check(true), CHECK_AFTER_MS);
