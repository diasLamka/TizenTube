// Sur le stick, la page refuse un style donné par setAttribute('style', ...) (constaté : le texte s'affiche sans
// couleur ni position), alors que les réglages un par un (element.style.xxx, cssText) sont acceptés.
// Les fenêtres de TizenTube (clavier, bandeaux, signets...) décrivent leur style de la première façon :
// on redirige donc ce seul cas vers cssText.
const original = Element.prototype.setAttribute;

Element.prototype.setAttribute = function (name, value) {
    if (typeof name === 'string' && name.toLowerCase() === 'style' && this.style) {
        this.style.cssText = String(value);
        return;
    }
    return original.apply(this, arguments);
};
