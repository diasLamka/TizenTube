// node --test mods/features/extras/playerButtons.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addPlayerButtons } from './playerButtons.js';

// Forme relevée sur le stick (décembre 2026).
const response = () => ({ transportControls: { transportControlsRenderer: {
    promotedActions: [{ type: 'TRANSPORT_CONTROLS_BUTTON_TYPE_ABOUT_BUTTON' }],
    engagementActions: [{ type: 'TRANSPORT_CONTROLS_BUTTON_TYPE_LIKE_BUTTON' }, { type: 'TRANSPORT_CONTROLS_BUTTON_TYPE_COMMENTS' }],
    settingActions: [{ type: 'TRANSPORT_CONTROLS_BUTTON_TYPE_CAPTIONS' }]
} } });
const render = (shortcut) => ({ icon: { iconType: shortcut.icon }, command: { customAction: { action: shortcut.action } } });
const list = (r) => r.transportControls.transportControlsRenderer.engagementActions.map((item) => item.type);

test('les boutons coches sont ajoutes apres ceux de YouTube, reprendre en premier', () => {
    const r = response();
    addPlayerButtons(r, (key) => key === 'showRestartButton' || key === 'showLoopButton', render);
    assert.deepEqual(list(r).slice(2), ['TTX_RESTART_BUTTON', 'TTX_LOOP_BUTTON']);
    const restart = r.transportControls.transportControlsRenderer.engagementActions[2];
    assert.equal(restart.button.buttonRenderer.command.customAction.action, 'TTX_RESTART');
});

test('une reponse traitee deux fois ne double aucun bouton', () => {
    const r = response();
    addPlayerButtons(r, () => true, render);
    const count = list(r).length;
    assert.equal(addPlayerButtons(r, () => true, render), 0);
    assert.equal(list(r).length, count);
});

test('une reponse sans barre de lecteur n\'est pas touchee', () => {
    const r = { contents: {} };
    assert.equal(addPlayerButtons(r, () => true, render), 0);
    assert.deepEqual(r, { contents: {} });
});

test('le bouton mini lecteur devient image dans l\'image selon le reglage', () => {
    const find = (r) => r.transportControls.transportControlsRenderer.engagementActions.find((i) => i.type === 'TRANSPORT_CONTROLS_BUTTON_TYPE_PIP');
    const a = response();
    addPlayerButtons(a, (key) => key === 'enableMPButton', render);
    assert.equal(find(a).button.buttonRenderer.command.customAction.action, 'ENTER_MP');
    const b = response();
    addPlayerButtons(b, (key) => key === 'enableMPButton' || key === 'enableSwapMPWithPIP', render);
    assert.equal(find(b).button.buttonRenderer.command.customAction.action, 'ENTER_PIP');
});
