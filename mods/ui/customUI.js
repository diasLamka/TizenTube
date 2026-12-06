// Custom UI for video player

import { extractAssignedFunctions } from "../utils/ASTParser.js";
import { configRead } from "../config.js";
import { ButtonRenderer, showToast } from "./ytUI.js";
import { t } from 'i18next';
import { isLooping } from '../features/extras/playback.js';

// Diagnostic : les messages sont regroupés et affichés une fois, 20 s après le démarrage (l'interface est alors prête).
const trace = (() => {
    const lines = [];
    let timer = null;
    return (message) => {
        lines.push(message);
        if (!timer) timer = setTimeout(() => showToast('TizenTube', lines.join(' | ').slice(0, 300)), 20000);
    };
})();

let failures = 0;

// Toute exception est signalée (et le patch retenté quelques fois) au lieu d'interrompre silencieusement.
function applyPatches() {
    try {
        attemptPatches();
    } catch (error) {
        trace(`erreur ${error && error.message}`);
        if (++failures < 5) setTimeout(applyPatches, 1000);
    }
}

function attemptPatches() {
    if (!window._yttv) return setTimeout(applyPatches, 250);
    // Pas d'attente d'une balise <video> : la barre du lecteur est construite avant elle, la première vidéo échapperait au patch.
    const methods = Object.keys(window._yttv).filter(key => {
        return typeof window._yttv[key] === 'function' && window._yttv[key].toString().includes('TRANSPORT_CONTROLS_BUTTON_TYPE_FEATURED_ACTION');
    });

    if (methods.length === 0) {
        // Diagnostic : le point d'accroche des boutons du lecteur est introuvable ; on dit à l'écran ce qui existe.
        applyPatches.tries = (applyPatches.tries || 0) + 1;
        if (applyPatches.tries === 60) {
            const candidates = Object.keys(window._yttv).filter((key) => typeof window._yttv[key] === 'function'
                && /TRANSPORT_CONTROLS_BUTTON_TYPE|engagementActions/.test(window._yttv[key].toString()));
            trace(`introuvable, ${candidates.length} candidate(s) ${candidates.slice(0, 6).map((key) => key + ':' + window._yttv[key].toString().length).join(' ')}`);
        }
        setTimeout(applyPatches, 250);
        return;
    }

    const origMethod = window._yttv[methods[0]];
    trace(`accroche=${methods.length} patch=${configRead('enablePatchingVideoPlayer') ? 'actif' : 'off'}`);

    function YtlrPlayerActionsContainer() {
        trace('barre construite');
        const args = Array.prototype.slice.call(arguments);
        const isClass = /^class\s/.test(origMethod.toString());

        function constructAsNew(ctor, argsList) {
            if (typeof Reflect !== 'undefined' && typeof Reflect.construct === 'function') {
                return Reflect.construct(ctor, argsList, YtlrPlayerActionsContainer);
            }
            return new origMethod(...argsList);
        }

        if (!(this instanceof YtlrPlayerActionsContainer)) {
            if (isClass) return constructAsNew(origMethod, args);
            return origMethod.apply(this, args);
        }

        let inst;
        if (isClass) {
            inst = constructAsNew(origMethod, args);
        } else {
            origMethod.apply(this, args);
            inst = this;
        }

        const functions = extractAssignedFunctions(origMethod.toString());

        const pipCommand = {
            "type": "TRANSPORT_CONTROLS_BUTTON_TYPE_PIP",
            "button": {
                "buttonRenderer": ButtonRenderer(
                    false,
                    configRead('enableSwapMPWithPIP') ? t('player.pictureInPicture') : t('player.miniPlayer'),
                    'CLEAR_COOKIES',
                    {
                        customAction: {
                            action: configRead('enableSwapMPWithPIP') ? 'ENTER_PIP' : 'ENTER_MP',
                        }
                    }
                )
            }
        }

        const settingActionGroup = functions.find(func => {
            return func.rhs.includes('TRANSPORT_CONTROLS_BUTTON_TYPE_PLAYBACK_SETTINGS');
        }).left.split('.')[1];

        if (!settingActionGroup) return inst;

        const origSettingActionGroup = inst[settingActionGroup];
        if (configRead('enableMPButton')) {
            inst[settingActionGroup] = function () {
                const res = origSettingActionGroup.apply(this, arguments);
                const idx = res.findIndex(item => item.type === 'TRANSPORT_CONTROLS_BUTTON_TYPE_PLAYBACK_SETTINGS');
                res.find(item => item.type === 'TRANSPORT_CONTROLS_BUTTON_TYPE_PIP') || res.splice(idx, 0, pipCommand);
                return res;
            };
        }

        const previousButtonName = functions.find(func => {
            if (func.rhs.includes('skipNextButton')) {
                const skipNextButtonIndex = func.rhs.indexOf('skipNextButton');
                const skipPreviousButtonIndex = func.rhs.indexOf('skipPreviousButton');
                if (skipPreviousButtonIndex > skipNextButtonIndex) {
                    return true;
                }
            }
        }).left.split('.')[1];

        const nextButtonName = functions.find(func => {
            if (func.rhs.includes('skipPreviousButton')) {
                const skipNextButtonIndex = func.rhs.indexOf('skipNextButton');
                const skipPreviousButtonIndex = func.rhs.indexOf('skipPreviousButton');
                if (skipNextButtonIndex > skipPreviousButtonIndex) {
                    return true;
                }
            }
        }).left.split('.')[1];

        const engagementActionButton = functions.find(func => func.rhs.includes('props.data.engagementActions')).left.split('.')[1];

        // Diagnostic : les boutons ajoutés n'apparaissent pas sur le lecteur ; on dit à l'écran ce qui est trouvé.
        trace(`groupe=${settingActionGroup} actions=${engagementActionButton} type=${typeof inst[engagementActionButton]}`);
        if (typeof inst[engagementActionButton] === 'function') {
            const probed = inst[engagementActionButton];
            let said = false;
            inst[engagementActionButton] = function () {
                const res = probed.apply(this, arguments);
                if (!said) {
                    said = true;
                    trace(`actions: ${(res || []).map((item) => String(item && item.type).replace('TRANSPORT_CONTROLS_BUTTON_TYPE_', '')).join(',')}`);
                }
                return res;
            };
        }

        if (engagementActionButton && configRead('enableSpeedControlsButton')) {
            const origEngagementActionButton = inst[engagementActionButton];
            inst[engagementActionButton] = function () {
                const res = origEngagementActionButton.apply(this, arguments);
                res.find(item => item.type === 'TRANSPORT_CONTROLS_BUTTON_TYPE_SPEED') || res.push({
                    type: 'TRANSPORT_CONTROLS_BUTTON_TYPE_SPEED',
                    button: {
                        buttonRenderer: ButtonRenderer(
                            false,
                            t('player.playbackSpeed.button'),
                            'SPEEDOMETER',
                            {
                                customAction:
                                {
                                    action: 'TT_SPEED_SETTINGS_SHOW',
                                }
                            }
                        )
                    }
                });
                return res;
            }
        }

        if (engagementActionButton && configRead('showRestartButton')) {
            const previousActions = inst[engagementActionButton];
            inst[engagementActionButton] = function () {
                const res = previousActions.apply(this, arguments);
                res.find(item => item.type === 'TTX_RESTART_BUTTON') || res.push({
                    type: 'TTX_RESTART_BUTTON',
                    button: {
                        buttonRenderer: ButtonRenderer(false, t('extras.playback.restart'), 'REPLAY', { customAction: { action: 'TTX_RESTART' } })
                    }
                });
                return res;
            };
        }

        if (engagementActionButton && configRead('showBookmarkButton')) {
            const actionsBefore = inst[engagementActionButton];
            inst[engagementActionButton] = function () {
                const res = actionsBefore.apply(this, arguments);
                res.find(item => item.type === 'TTX_BOOKMARK_BUTTON') || res.push({
                    type: 'TTX_BOOKMARK_BUTTON',
                    button: {
                        buttonRenderer: ButtonRenderer(false, t('extras.bookmarks.add'), 'ADD', { customAction: { action: 'TTX_ADD_BOOKMARK' } })
                    }
                });
                return res;
            };
        }

        // Raccourcis des réglages de la vidéo, dans l'ordre d'importance : répétition, minuterie, zoom.
        const shortcuts = [
            { key: 'showLoopButton', type: 'TTX_LOOP_BUTTON', action: 'TTX_TOGGLE_LOOP', icon: () => isLooping() ? 'REPEAT_ONE' : 'REPEAT', title: () => t('extras.playback.loop') },
            { key: 'showSleepButton', type: 'TTX_SLEEP_BUTTON', action: 'TTX_SLEEP_MENU', icon: () => 'TIMER', title: () => t('extras.sleep.title') },
            { key: 'showZoomButton', type: 'TTX_ZOOM_BUTTON', action: 'TTX_ZOOM_MENU', icon: () => 'TV', title: () => t('extras.zoom.title') }
        ];
        shortcuts.filter((shortcut) => engagementActionButton && configRead(shortcut.key)).forEach((shortcut) => {
            const before = inst[engagementActionButton];
            inst[engagementActionButton] = function () {
                const res = before.apply(this, arguments);
                res.find(item => item.type === shortcut.type) || res.push({
                    type: shortcut.type,
                    button: {
                        buttonRenderer: ButtonRenderer(false, shortcut.title(), shortcut.icon(), { customAction: { action: shortcut.action } })
                    }
                });
                return res;
            };
        });

        if (!configRead('enableSuperThanksButton')) {
            const origEngagementActionButton = inst[engagementActionButton];
            inst[engagementActionButton] = function () {
                const res = origEngagementActionButton.apply(this, arguments);
                const superThanksFiltered = res.filter(item => item.type !== 'TRANSPORT_CONTROLS_BUTTON_TYPE_SUPER_THANKS');
                const shoppingFiltered = superThanksFiltered.filter(item => item.type !== 'TRANSPORT_CONTROLS_BUTTON_TYPE_SHOPPING');
                return shoppingFiltered;
            }
        }
        
        if (!configRead('enableAIAskButton')) {
            const origEngagementActionButton = inst[engagementActionButton];
            inst[engagementActionButton] = function () {
                const res = origEngagementActionButton.apply(this, arguments);
                const superThanksFiltered = res.filter(item => item.type !== 'TRANSPORT_CONTROLS_BUTTON_TYPE_YOUCHAT_BUTTON');
                const shoppingFiltered = superThanksFiltered.filter(item => item.type !== 'TRANSPORT_CONTROLS_BUTTON_TYPE_YOUCHAT_BUTTON');
                return shoppingFiltered;
            }
        }

        if (configRead('enablePreviousNextButtons')) {
            if (!previousButtonName || !nextButtonName) return inst;
            inst[previousButtonName] = function () {
                return ButtonRenderer(
                    false,
                    t('player.previous'),
                    'SKIP_PREVIOUS',
                    {
                        signalAction: {
                            signal: 'PLAYER_PLAY_PREVIOUS'
                        }
                    }
                )
            }

            inst[nextButtonName] = function () {
                return ButtonRenderer(
                    false,
                    t('player.next'),
                    'SKIP_NEXT',
                    {
                        signalAction: {
                            signal: 'PLAYER_PLAY_NEXT'
                        }
                    }
                )
            }

        }

        return inst;
    }

    if (configRead('enablePatchingVideoPlayer')) {
        YtlrPlayerActionsContainer.prototype = origMethod.prototype;
        window._yttv[methods[0]] = YtlrPlayerActionsContainer;
    }
}


if (document.readyState === 'complete' || document.readyState === 'interactive') {
    applyPatches();
} else {
    window.addEventListener('DOMContentLoaded', applyPatches);
}