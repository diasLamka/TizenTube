// Réglages de la vidéo en cours : peu de lignes au premier niveau, tout le reste derrière « Plus d'options ».

// Réglages de YouTube qu'on change souvent, reconnus à leur icône.
const ESSENTIAL_ICONS = ['CAPTIONS', 'SLOW_MOTION_VIDEO', 'SPEEDOMETER', 'AUDIOTRACK'];
// YouTube ignore un second retour envoyé aussitôt : le menu du dessous est refermé un instant après.
const closeParent = { customAction: { action: 'TTX_CLOSE_PARENT' } };

const iconOf = (item) => item && item.compactLinkRenderer && item.compactLinkRenderer.icon && item.compactLinkRenderer.icon.iconType;

// Restent visibles : les deux premières lignes de YouTube (qualité et sous-titres) et les réglages essentiels.
export function splitVideoSettings(items) {
    const visible = items.filter((item, index) => index < 2 || ESSENTIAL_ICONS.indexOf(iconOf(item)) !== -1);
    return { visible, hidden: items.filter((item) => visible.indexOf(item) === -1) };
}

// Dans « Plus d'options », une entrée qui ferme son menu doit aussi refermer les réglages restés dessous.
export function closingBoth(item) {
    const link = item && item.compactLinkRenderer;
    const endpoint = link && link.serviceEndpoint;
    const commands = endpoint && endpoint.commandExecutorCommand && endpoint.commandExecutorCommand.commands;
    if (!commands || !commands.some((command) => command.signalAction && command.signalAction.signal === 'POPUP_BACK')) return item;
    return Object.assign({}, item, {
        compactLinkRenderer: Object.assign({}, link, {
            serviceEndpoint: Object.assign({}, endpoint, { commandExecutorCommand: { commands: commands.concat(closeParent) } })
        })
    });
}
