// Publie le script construit sur la branche `live`, puis purge le cache de jsDelivr.
//
//   node scripts/publish-live.mjs               construit, publie sur live, purge, vérifie
//   node scripts/publish-live.mjs --dry-run     construit seulement (rien n'est publié ni purgé)
//   node scripts/publish-live.mjs --purge-only  purge et vérifie sans rien publier
//
// L'APK de TizenTube Cobalt charge https://cdn.jsdelivr.net/gh/<dépôt>@live/userScript.js.
// jsDelivr garde la branche en cache jusqu'à 12 h : sans purge, la TV garde l'ancien script.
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
    // npm.cmd demande un shell sous Windows ; les arguments sont fixes, aucune saisie utilisateur.
    return execFileSync(command, commandArgs, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], shell: command === npm && process.platform === 'win32' }).trim();
}
const git = (...gitArgs) => run('git', gitArgs);
const sha256 = (data) => createHash('sha256').update(data).digest('hex');
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

// « owner/repo » d'après le remote origin (https ou ssh).
const remote = git('remote', 'get-url', 'origin');
const match = remote.match(/github\.com[:/]([^/]+\/[^/.]+?)(?:\.git)?$/);
if (!match) throw new Error(`Le remote origin n'est pas un dépôt GitHub : ${remote}`);
const repository = match[1];
const path = `gh/${repository}@live/userScript.js`;

async function purgeAndVerify(expected) {
    const purge = await fetch(`https://purge.jsdelivr.net/${path}`);
    const result = await purge.json().catch(() => ({}));
    if (!purge.ok || result.status === 'failed') throw new Error(`Purge refusée par jsDelivr (HTTP ${purge.status}).`);
    console.log(`Purge jsDelivr : ${result.status || 'envoyée'}${result.paths && Object.values(result.paths)[0]?.throttled ? ' (limitée par jsDelivr)' : ''}`);
    // La purge se propage en quelques secondes : on relit jusqu'à retrouver le bon contenu.
    for (let attempt = 1; attempt <= 8; attempt++) {
        const response = await fetch(`https://cdn.jsdelivr.net/${path}`, { cache: 'no-store' });
        if (response.ok && sha256(Buffer.from(await response.arrayBuffer())) === expected) {
            console.log('Vérifié : jsDelivr sert bien la dernière version.');
            return true;
        }
        await sleep(5000);
    }
    console.warn('Attention : jsDelivr sert encore une ancienne copie. Relance : node scripts/publish-live.mjs --purge-only');
    return false;
}

if (purgeOnly) {
    git('fetch', 'origin', 'live');
    const current = execFileSync('git', ['show', 'origin/live:userScript.js'], { cwd: root, maxBuffer: 64 * 1024 * 1024 });
    process.exit((await purgeAndVerify(sha256(current))) ? 0 : 1);
}

const source = git('rev-parse', '--short', 'HEAD');
if (git('status', '--porcelain', '--untracked-files=no') && !dryRun) {
    throw new Error('Des modifications ne sont pas validées : fais un commit avant de publier, pour que « live » corresponde à un commit de main.');
}

const mods = join(root, 'mods');
if (!existsSync(join(mods, 'node_modules'))) run(npm, ['ci', '--no-audit', '--no-fund'], mods);
run(npm, ['run', 'build'], mods);
const built = join(root, 'dist', 'userScript.js');
const hash = sha256(readFileSync(built));
console.log(`Script construit (${source}) : ${readFileSync(built).length} octets, sha256 ${hash.slice(0, 12)}…`);

if (dryRun) {
    console.log('--dry-run : rien n\'a été publié ni purgé.');
    process.exit(0);
}

const work = mkdtempSync(join(tmpdir(), 'tizentube-live-'));
try {
    git('fetch', 'origin', 'live');
    git('worktree', 'add', '--detach', work, 'origin/live');
    copyFileSync(built, join(work, 'userScript.js'));
    run('git', ['add', 'userScript.js'], work);
    if (!run('git', ['status', '--porcelain'], work)) {
        console.log('Le script est identique à celui de live : rien à publier.');
    } else {
        run('git', ['commit', '-m', `build: script de la version ${source}`], work);
        run('git', ['push', 'origin', 'HEAD:live'], work);
        console.log(`Publié sur live : ${run('git', ['rev-parse', '--short', 'HEAD'], work)}`);
    }
} finally {
    try { git('worktree', 'remove', '--force', work); } catch { /* déjà retiré */ }
    rmSync(work, { recursive: true, force: true });
    try { git('worktree', 'prune'); } catch { /* sans importance */ }
}

process.exit((await purgeAndVerify(hash)) ? 0 : 1);
