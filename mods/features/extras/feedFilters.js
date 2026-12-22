// Filtres passagers des listes : durée disponible, et groupe de chaînes affiché.
import { configRead, configWrite } from '../../config.js';

export const DURATION_CHOICES = [0, 5, 10, 15, 30, 60];

// Non mémorisés : un filtre oublié ferait croire que des vidéos ont disparu.
const state = { maxMinutes: 0, group: null };

export const maxMinutes = () => state.maxMinutes;
export const setMaxMinutes = (minutes) => { state.maxMinutes = minutes; };
export const activeGroup = () => state.group;
export const setActiveGroup = (name) => { state.group = name; };

export const groups = () => configRead('channelGroups');

export function sameChannel(a, b) {
    if (a.id && b.id) return a.id === b.id;
    const name = String(a.name || '').trim().toLowerCase();
    return !!name && name === String(b.name || '').trim().toLowerCase();
}

export function createGroup(name) {
    const clean = name.trim();
    const all = groups();
    if (!clean || all.some((group) => group.name.toLowerCase() === clean.toLowerCase())) return false;
    all.push({ name: clean, channels: [] });
    configWrite('channelGroups', all);
    return true;
}

export function deleteGroup(index) {
    const all = groups();
    if (all[index] && all[index].name === state.group) state.group = null;
    all.splice(index, 1);
    configWrite('channelGroups', all);
}

export function addToGroup(index, channel) {
    const all = groups();
    const group = all[index];
    if (!group || !channel || (!channel.id && !channel.name)) return;
    if (!group.channels.some((other) => sameChannel(other, channel))) {
        group.channels.push({ id: channel.id || null, name: channel.name });
        configWrite('channelGroups', all);
    }
}

export function removeFromGroup(index, position) {
    const all = groups();
    if (!all[index]) return;
    all[index].channels.splice(position, 1);
    configWrite('channelGroups', all);
}

const textOf = (node) => !node ? '' : node.simpleText || (node.runs || []).map((run) => run.text || '').join('');

function seconds(text) {
    const value = String(text || '').trim();
    if (!/^(\d+:)?\d{1,2}:\d{2}$/.test(value)) return null;
    return value.split(':').reduce((total, part) => total * 60 + Number(part), 0);
}

export function durationOf(item) {
    const header = item && item.tileRenderer && item.tileRenderer.header && item.tileRenderer.header.tileHeaderRenderer;
    for (const overlay of (header && header.thumbnailOverlays) || []) {
        const status = overlay.thumbnailOverlayTimeStatusRenderer;
        if (status) return seconds(textOf(status.text));
    }
    const image = item && item.lockupViewModel && item.lockupViewModel.contentImage && item.lockupViewModel.contentImage.thumbnailViewModel;
    for (const overlay of (image && image.overlays) || []) {
        const badges = overlay.thumbnailBottomOverlayViewModel && overlay.thumbnailBottomOverlayViewModel.badges;
        for (const badge of badges || []) {
            const value = seconds(badge.thumbnailBadgeViewModel && badge.thumbnailBadgeViewModel.text);
            if (value !== null) return value;
        }
    }
    return null;
}

// Repères posés par YouTube sur la vignette. Un titre ne peut pas les imiter : ses guillemets sont échappés.
const MEMBERS = /"(?:style|badgeStyle)":"BADGE_(?:STYLE_TYPE_)?MEMBERS_ONLY"/;
const UPCOMING = /"upcomingEventData":|"style":"UPCOMING"|"thumbnailBadgeViewModel":\{[^{}]*"text":"(?:À venir|Upcoming)"/;

export function isUnplayable(item, hide) {
    if (!item || (!item.tileRenderer && !item.lockupViewModel)) return false;
    if (!hide.members && !hide.upcoming) return false;
    const text = JSON.stringify(item);
    return (hide.members && MEMBERS.test(text)) || (hide.upcoming && UPCOMING.test(text));
}

export function filterFeed(items, channelOf, page = location.hash) {
    let result = items;
    const hide = { members: configRead('hideMembersOnly'), upcoming: configRead('hideUpcoming') };
    if (hide.members || hide.upcoming) result = result.filter((item) => !isUnplayable(item, hide));
    if (state.maxMinutes) {
        result = result.filter((item) => {
            const length = durationOf(item);
            return length === null || length <= state.maxMinutes * 60;
        });
    }
    // Ni la recherche ni la page de lecture : le groupe sert à parcourir ses chaînes.
    const group = state.group && groups().filter((other) => other.name === state.group)[0];
    if (group && page.indexOf('/search') === -1 && page.indexOf('/watch') === -1) {
        result = result.filter((item) => {
            const channel = channelOf(item);
            return !channel || group.channels.some((other) => sameChannel(other, channel));
        });
    }
    return result;
}
