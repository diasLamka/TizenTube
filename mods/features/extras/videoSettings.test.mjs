// node --test mods/features/extras/videoSettings.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { splitVideoSettings, closingBoth } from './videoSettings.js';

const item = (name, icon, commands = []) => ({ name, compactLinkRenderer: { icon: { iconType: icon }, serviceEndpoint: { commandExecutorCommand: { commands } } } });
const names = (items) => items.map((i) => i.name);
const back = { signalAction: { signal: 'POPUP_BACK' } };

test('qualite, sous-titres et vitesse restent visibles, le reste est range', () => {
    const items = [item('qualite', '4K'), item('sous-titres', 'CAPTIONS'), item('signaler', 'FLAG'), item('vitesse', 'SPEEDOMETER'), item('statistiques', 'BUG_REPORT')];
    const { visible, hidden } = splitVideoSettings(items);
    assert.deepEqual(names(visible), ['qualite', 'sous-titres', 'vitesse']);
    assert.deepEqual(names(hidden), ['signaler', 'statistiques']);
});

test('une entree qui ferme son menu ferme aussi les reglages dessous', () => {
    const restart = item('reprendre', 'REPLAY', [back, { customAction: { action: 'TTX_RESTART' } }]);
    const commands = closingBoth(restart).compactLinkRenderer.serviceEndpoint.commandExecutorCommand.commands;
    assert.deepEqual(commands, [back, { customAction: { action: 'TTX_RESTART' } }, { customAction: { action: 'TTX_CLOSE_PARENT' } }]);
    assert.equal(restart.compactLinkRenderer.serviceEndpoint.commandExecutorCommand.commands.length, 2);
});

test('un sous-menu reste ouvert par-dessus', () => {
    const sleep = item('minuterie', 'TIMER', [{ customAction: { action: 'TTX_SLEEP_MENU' } }]);
    assert.equal(closingBoth(sleep), sleep);
});
