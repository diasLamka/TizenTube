// Raccourcis sur la barre du lecteur, sous la barre de progression.
//
// Cette barre est décrite par les données que YouTube envoie (transportControls) : on y ajoute nos boutons.
// Remplacer le code de YouTube qui la construit ne marche plus (constaté sur le stick : il n'est jamais appelé).
// Chacun se coche ou se décoche dans Réglages TizenTube, Lecteur vidéo, Barre de lecture.
export const SHORTCUTS = [
    { key: 'showRestartButton', type: 'TTX_RESTART_BUTTON', action: 'TTX_RESTART', icon: 'REPLAY', label: 'extras.playback.restart' },
    { key: 'showLoopButton', type: 'TTX_LOOP_BUTTON', action: 'TTX_TOGGLE_LOOP', icon: 'REPEAT', label: 'extras.playback.loop' },
    { key: 'showBookmarkButton', type: 'TTX_BOOKMARK_BUTTON', action: 'TTX_ADD_BOOKMARK', icon: 'ADD', label: 'extras.bookmarks.add' },
    { key: 'showSleepButton', type: 'TTX_SLEEP_BUTTON', action: 'TTX_SLEEP_MENU', icon: 'TIMER', label: 'extras.sleep.title' },
    { key: 'showZoomButton', type: 'TTX_ZOOM_BUTTON', action: 'TTX_ZOOM_MENU', icon: 'TV', label: 'extras.zoom.title' }
];

// `enabled(clé)` : le bouton est-il coché ? `render(raccourci)` : son dessin (buttonRenderer).
export function addPlayerButtons(response, enabled, render) {
    const controls = response && response.transportControls && response.transportControls.transportControlsRenderer;
    if (!controls || !Array.isArray(controls.engagementActions)) return 0;
    let added = 0;
    SHORTCUTS.forEach((shortcut) => {
        if (!enabled(shortcut.key) || controls.engagementActions.some((item) => item && item.type === shortcut.type)) return;
        controls.engagementActions.push({ type: shortcut.type, button: { buttonRenderer: render(shortcut) } });
        added++;
    });
    return added;
}
