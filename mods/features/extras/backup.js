// Sauvegarde des réglages par QR codes, restauration depuis un fichier du dépôt.
import { configRead, configWrite, defaultConfig } from '../../config.js';

export const BACKUP_REPOSITORY = 'diasLamka/TizenTube';
export const BACKUP_BRANCH = 'live';
export const BACKUP_FILE = 'settings.json';

// La bibliothèque de QR codes s'arrête à la version 10, soit 271 octets.
const PART_LIMIT = 260;
const SKIPPED = ['captionRawKeyBackups', 'captionStyleSettings', 'dontCheckUpdateUntil', 'lastAnnouncementCheck', 'enableUpdater', 'unfinished', 'watchStats', 'queueState', 'watchHistory', 'recentSearches', 'seenVideos'];

const isPlainObject = (value) => !!value && typeof value === 'object' && !Array.isArray(value);

// ASCII seulement : la bibliothèque de QR codes abîme les accents.
function encode(value) {
    return JSON.stringify(value).replace(/[^\x00-\x7e]/g, (c) => `\\u${('000' + c.charCodeAt(0).toString(16)).slice(-4)}`);
}

function merge(base, extra) {
    const result = Object.assign({}, base);
    for (const key of Object.keys(extra)) {
        const value = extra[key];
        if (Array.isArray(value) && Array.isArray(result[key])) result[key] = result[key].concat(value);
        else if (isPlainObject(value) && isPlainObject(result[key])) result[key] = Object.assign({}, result[key], value);
        else result[key] = value;
    }
    return result;
}

function changedSettings() {
    return Object.keys(defaultConfig)
        .filter((key) => SKIPPED.indexOf(key) === -1)
        .filter((key) => JSON.stringify(configRead(key)) !== JSON.stringify(defaultConfig[key]))
        .map((key) => [key, configRead(key)]);
}

// Chaque partie est un objet JSON complet : il suffit de les coller les unes après les autres.
export function backupParts() {
    const pieces = [];
    for (const [key, value] of changedSettings()) {
        if (key === 'channelGroups' && value.length) {
            value.forEach((group) => (group.channels.length ? group.channels : [null]).forEach(
                (channel) => pieces.push({ [key]: [{ name: group.name, channels: channel ? [channel] : [] }] })));
        } else if (Array.isArray(value) && value.length) {
            value.forEach((entry) => pieces.push({ [key]: [entry] }));
        } else if (isPlainObject(value) && Object.keys(value).length) {
            Object.keys(value).forEach((name) => pieces.push({ [key]: { [name]: value[name] } }));
        } else pieces.push({ [key]: value });
    }

    const parts = [];
    let current = {};
    let skipped = 0;
    for (const piece of pieces) {
        const next = merge(current, piece);
        if (encode(next).length <= PART_LIMIT) {
            current = next;
        } else if (encode(piece).length > PART_LIMIT) {
            skipped++;
        } else {
            parts.push(encode(current));
            current = piece;
        }
    }
    if (Object.keys(current).length) parts.push(encode(current));
    return { parts, skipped };
}

// Découpe un fichier contenant un ou plusieurs objets JSON à la suite.
function splitObjects(text) {
    const objects = [];
    let depth = 0, start = -1, inString = false, escaped = false;
    for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (inString) {
            if (escaped) escaped = false;
            else if (c === '\\') escaped = true;
            else if (c === '"') inString = false;
        } else if (c === '"') inString = true;
        else if (c === '{') {
            if (depth++ === 0) start = i;
        } else if (c === '}' && depth > 0 && --depth === 0) {
            objects.push(text.slice(start, i + 1));
        }
    }
    if (depth !== 0 || !objects.length) throw new Error('invalid backup');
    return objects;
}

function validValue(key, value) {
    const model = defaultConfig[key];
    if (Array.isArray(model)) {
        if (!Array.isArray(value)) return false;
        if (key === 'blockedChannels') return value.every((c) => isPlainObject(c) && typeof c.name === 'string');
        if (key === 'blockedKeywords') return value.every((w) => typeof w === 'string');
        if (key === 'channelGroups') return value.every((g) => isPlainObject(g) && typeof g.name === 'string' && Array.isArray(g.channels));
        return true;
    }
    if (model === null) return value === null || typeof value === 'string';
    if (isPlainObject(model)) {
        if (!isPlainObject(value)) return false;
        if (key === 'bookmarks') return Object.keys(value).every((id) => isPlainObject(value[id]) && Array.isArray(value[id].times) && value[id].times.every((time) => time >= 0));
        if (key === 'channelProfiles') return Object.keys(value).every((id) => isPlainObject(value[id]));
        if (key === 'keyActions') return Object.keys(value).every((code) => typeof value[code] === 'string');
        if (key === 'channelSpeeds') return Object.keys(value).every((id) => isPlainObject(value[id]) && value[id].speed > 0 && value[id].speed <= 5);
        return true;
    }
    if (key === 'seekStep') return value === 'default' || (value > 0 && value <= 600);
    return typeof value === typeof model;
}

// Les morceaux d'un même groupe sont réunis.
function joinGroups(list) {
    const joined = [];
    list.forEach((group) => {
        const known = joined.filter((other) => other.name === group.name)[0];
        if (known) known.channels = known.channels.concat(group.channels);
        else joined.push({ name: group.name, channels: group.channels.slice() });
    });
    return joined;
}

export function parseBackup(text) {
    const merged = splitObjects(text).map((part) => JSON.parse(part)).reduce(merge, {});
    const settings = {};
    for (const key of Object.keys(merged)) {
        if (!Object.prototype.hasOwnProperty.call(defaultConfig, key) || SKIPPED.indexOf(key) !== -1) continue;
        if (validValue(key, merged[key])) settings[key] = key === 'channelGroups' ? joinGroups(merged[key]) : merged[key];
    }
    return settings;
}

export function fetchBackup() {
    const url = `https://api.github.com/repos/${BACKUP_REPOSITORY}/contents/${BACKUP_FILE}?ref=${BACKUP_BRANCH}&t=${Date.now()}`;
    return fetch(url, { headers: { Accept: 'application/vnd.github.raw' } }).then((response) => {
        if (response.status === 404) throw new Error('missing');
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.text();
    }).then(parseBackup);
}

export function applyBackup(settings) {
    Object.keys(settings).forEach((key) => configWrite(key, settings[key]));
}
