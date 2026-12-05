// Briques communes aux menus des ajouts.
import { showModal, buttonItem, overlayPanelItemListRenderer } from '../../ui/ytUI.js';

export const back = { signalAction: { signal: 'POPUP_BACK' } };

export function button(title, action, parameters, options = {}) {
    const commands = [{ customAction: { action, parameters } }];
    if (options.close) commands.unshift(back);
    return buttonItem(
        { title, subtitle: options.subtitle },
        options.icon ? { icon: options.icon, secondaryIcon: options.state } : null,
        commands
    );
}

export const radio = (selected) => selected ? 'RADIO_BUTTON_CHECKED' : 'RADIO_BUTTON_UNCHECKED';

export const checkState = (checked) => checked ? 'CHECK_BOX' : 'CHECK_BOX_OUTLINE_BLANK';

export function submenu(title, action, subtitle, icon, parameters) {
    return button(title, action, parameters, { subtitle, icon, state: 'CHEVRON_RIGHT' });
}

export function show(title, subtitle, items, id, update, selected = 0) {
    showModal({ title, subtitle }, overlayPanelItemListRenderer(items, Math.max(0, Math.min(selected, items.length - 1))), id, update);
}

export function choiceMenu(title, subtitle, choices, selected, label, action, id, icon = 'TIMER') {
    show(title, subtitle, choices.map((choice) =>
        button(label(choice), action, choice, { close: true, icon, state: radio(choice === selected) })
    ), id, false, Math.max(0, choices.indexOf(selected)));
}
