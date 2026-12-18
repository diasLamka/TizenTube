// Publie le script construit sur la branche `live`.
//
//   node scripts/publish-live.mjs                      construit et publie
//   node scripts/publish-live.mjs --dry-run            construit seulement (rien n'est publie)
//   node scripts/publish-live.mjs --purge-only         purge et verifie sans rien publier
//
// Fichiers de la branche live :
//   tizentube.js  le vrai script (construit depuis mods/)
//   loader.js     le chargeur (loader/loader.js)
//   userScript.js copie du script complet, pour les anciennes APK qui chargent jsDelivr@live (cache jusqu'a 12 h)
// Les APK actuelles chargent loader.js fige a un commit (adresse jsDelivr @commit, jamais en cache perime) ;
// le chargeur resout le dernier commit de live puis charge tizentube.js a ce commit exact.
// jsDelivr garde l'adresse @live en cache jusqu'a 12 h (la purge ne suffit pas, constate) : la
// verification se fait donc sur l'adresse epinglee au commit, qui est la seule fiable.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = new Set(process.argv.slice(2));
const dryRun = args.has('--dry-run');
const purgeOnly = args.has('--purge-only');
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';

function run(command, commandArgs, cwd = root) {
    // npm.cmd exige un shell sous Windows ; les arguments sont fixes, aucune saisie utilisateur.
    return execFileSync(command, commandArgs, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], shell: command === npm && process.platform === 'win32' }).trim();
}
const git = (...gitArgs) => run('git', gitArgs);
const sha256 = (data) => createHash('sha256').update(data).digest('hex');
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

// « owner/repo » d'apres le remote origin (https ou ssh).
const remote = git('remote', 'get-url', 'origin');
const match = remote.match(/github\.com[:/]([^/]+\/[^/.]+?)(?:\.git)?$/);
if (!match) throw new Error(`Le remote origin n'est pas un depot GitHub : ${remote}`);
const repository = match[1];

// Purge au mieux : utile quand jsDelivr la prend en compte, sans effet garanti sur @live.
async function purge(files) {
    for (const file of files) {
        try {
            const response = await fetch(`https://purge.jsdelivr.net/gh/${repository}@live/${file}`);
            console.log(`Purge jsDelivr ${file} : ${response.ok ? 'envoyee' : `HTTP ${response.status}`}`);
        } catch (error) {
            console.warn(`Purge jsDelivr ${file} impossible : ${error.message}`);
        }
    }
}

// Le fichier au commit donne, tel que jsDelivr le sert (nouveau commit : quelques secondes de delai).
async function verifyPinned(commit, expected) {
    const url = `https://cdn.jsdelivr.net/gh/${repository}@${commit}/tizentube.js`;
    for (let attempt = 1; attempt <= 8; attempt++) {
        try {
            const response = await fetch(url, { cache: 'no-store' });
            if (response.ok && sha256(Buffer.from(await response.arrayBuffer())) === expected) {
                console.log(`Verifie : jsDelivr sert tizentube.js au commit ${commit.slice(0, 7)}.`);
                return true;
            }
        } catch { /* nouvel essai */ }
        await sleep(5000);
    }
    console.warn(`Attention : jsDelivr ne sert pas encore tizentube.js au commit ${commit.slice(0, 7)} (la TV passera par GitHub brut).`);
    return false;
}

if (purgeOnly) {
    git('fetch', 'origin', 'live');
    const commit = git('rev-parse', 'FETCH_HEAD');
    const current = execFileSync('git', ['show', 'FETCH_HEAD:tizentube.js'], { cwd: root, maxBuffer: 64 * 1024 * 1024 });
    await purge(['userScript.js', 'loader.js', 'tizentube.js']);
    process.exit((await verifyPinned(commit, sha256(current))) ? 0 : 1);
}

const source = git('rev-parse', '--short', 'HEAD');
if (git('status', '--porcelain', '--untracked-files=no') && !dryRun) {
    throw new Error('Des modifications ne sont pas validees : fais un commit avant de publier, pour que « live » corresponde a un commit de la branche.');
}

const mods = join(root, 'mods');
if (!existsSync(join(mods, 'node_modules'))) run(npm, ['ci', '--no-audit', '--no-fund'], mods);
run(npm, ['run', 'build'], mods);
const built = join(root, 'dist', 'userScript.js');
const loader = join(root, 'loader', 'loader.js');
const hash = sha256(readFileSync(built));
console.log(`Script construit (${source}) : ${readFileSync(built).length} octets, sha256 ${hash.slice(0, 12)}...`);

if (dryRun) {
    console.log('--dry-run : rien n\'a ete publie.');
    process.exit(0);
}

const work = mkdtempSync(join(tmpdir(), 'tizentube-live-'));
let commit;
try {
    git('fetch', 'origin', 'live');
    git('worktree', 'add', '--detach', work, 'origin/live');
    copyFileSync(built, join(work, 'tizentube.js'));
    copyFileSync(loader, join(work, 'loader.js'));
    copyFileSync(built, join(work, 'userScript.js'));
    for (const asset of ['queue-manage.svg', 'queue-clear.svg', 'queue-manage-sq.svg', 'queue-clear-sq.svg', 'queue-bar.svg']) copyFileSync(join(root, 'assets', asset), join(work, asset));
    run('git', ['add', 'tizentube.js', 'loader.js', 'userScript.js', 'queue-manage.svg', 'queue-clear.svg', 'queue-manage-sq.svg', 'queue-clear-sq.svg', 'queue-bar.svg'], work);
    if (!run('git', ['status', '--porcelain'], work)) {
        console.log('Rien de change par rapport a live : rien a publier.');
    } else {
        run('git', ['commit', '-m', `build: script de la version ${source}`], work);
        run('git', ['push', 'origin', 'HEAD:live'], work);
        console.log(`Publie sur live : ${run('git', ['rev-parse', '--short', 'HEAD'], work)}`);
    }
    commit = run('git', ['rev-parse', 'HEAD'], work);
} finally {
    try { git('worktree', 'remove', '--force', work); } catch { /* deja retire */ }
    rmSync(work, { recursive: true, force: true });
    try { git('worktree', 'prune'); } catch { /* sans importance */ }
}

await purge(['userScript.js', 'loader.js', 'tizentube.js']);
process.exit((await verifyPinned(commit, hash)) ? 0 : 1);
