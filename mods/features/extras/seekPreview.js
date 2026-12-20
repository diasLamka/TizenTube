// Aperçu de l'image visée quand on avance ou recule sur la barre de lecture.
import { configRead } from '../../config.js';
import { getPlayer } from './player.js';
import { getScrub } from './playerBar.js';
import { overlayHost } from './pipCorners.js';
import { frameAt, parseStoryboard, pickLevel, sheetUrl } from './storyboard.js';

const WIDTH = 0.16; // part de la largeur de l'écran
let cache = { id: null, level: null };
let box = null;

function levelFor(video) {
    const player = getPlayer();
    const response = player && player.getPlayerResponse ? player.getPlayerResponse() : null;
    const data = player && player.getVideoData ? player.getVideoData() : null;
    const id = data && data.video_id;
    if (cache.id !== id || (!cache.level && response && response.storyboards)) {
        const spec = response && response.storyboards && response.storyboards.playerStoryboardSpecRenderer
            && response.storyboards.playerStoryboardSpecRenderer.spec;
        cache = { id, level: pickLevel(parseStoryboard(spec, video.duration)) };
    }
    return cache.level;
}

function hide() {
    if (box) box.style.display = 'none';
}

function update() {
    const video = document.querySelector('video');
    const scrub = configRead('seekPreview') && video && video.duration ? getScrub() : null;
    const level = scrub && levelFor(video);
    if (!scrub || !level) return hide();
    const parent = overlayHost();
    const origin = parent.getBoundingClientRect();
    if (!box || box.parentNode !== parent) {
        box = document.createElement('div');
        box.id = 'ttx-seek-preview';
        parent.appendChild(box);
    }
    const frame = frameAt(level, scrub.fraction * video.duration);
    const width = window.innerWidth * WIDTH;
    const scale = width / level.width;
    const height = level.height * scale;
    const unit = window.innerWidth / 100;
    const centre = scrub.track.left + scrub.fraction * scrub.track.width;
    const left = Math.max(unit, Math.min(window.innerWidth - width - unit, centre - width / 2));
    box.style.cssText = `position:absolute;display:block;pointer-events:none;z-index:9996;box-sizing:content-box;`
        + `left:${left - origin.left}px;top:${scrub.track.top - origin.top - height - 2.2 * unit}px;width:${width}px;height:${height}px;`
        + `border:${0.2 * unit}px solid #fff;border-radius:${0.5 * unit}px;background-color:#000;`
        + `background-image:url("${sheetUrl(level, frame.sheet)}");background-repeat:no-repeat;`
        + `background-size:${level.columns * level.width * scale}px ${level.rows * level.height * scale}px;`
        + `background-position:-${frame.column * level.width * scale}px -${frame.row * level.height * scale}px;`;
}

setInterval(() => {
    try { update(); } catch (error) { hide(); }
}, 150);
