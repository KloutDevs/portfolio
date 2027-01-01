export const LOOK = {
  skin: [['Clara', 0xe3b08a], ['Media clara', 0xc68a62], ['Media', 0xa9714b], ['Media oscura', 0x8f5a3c], ['Oscura', 0x6b4229]],
  style: [['Corto', 'short'], ['Cola', 'tail'], ['Gorra', 'cap']],
  hair: [['Negro', 0x14100e], ['Castaño', 0x3a2418], ['Cobrizo', 0x8a4322], ['Rubio', 0xc79a4e], ['Gris', 0x8b8b90], ['Turquesa', 0x1f9c9a]],
  shorts: [['Azul marino', 0x1b2440], ['Negro', 0x202126], ['Blanco', 0xe9e6dc], ['Verde', 0x2c7a4b], ['Morado', 0x5b3a8c], ['Amarillo', 0xe0a92e]],
  trim: [['Blanco', 0xf4f1ea], ['Negro', 0x202126], ['Amarillo', 0xf0b63a], ['Verde', 0x3aa565], ['Rosa', 0xe0709a], ['Celeste', 0x6ec3e8]],
  glasses: [['Sin gafas', 'none'], ['Oscuras', 'dark'], ['Espejadas', 'mirror']]
};
export const LOOK_LABELS = { skin: 'Piel', style: 'Peinado', hair: 'Color de pelo', shorts: 'Pantalón', trim: 'Gorra y muñequeras', glasses: 'Gafas' };
export const BALLS = {
  classic: { label: 'Clásica', colors: [0xf5c325, 0x1c5fae, 0xf6f3ea] },
  sunset: { label: 'Atardecer', colors: [0xf08a3c, 0xc23a4b, 0xfbeedd] },
  tropical: { label: 'Tropical', colors: [0x35b58a, 0xf0b63a, 0xf6f3ea] },
  retro: { label: 'Retro', colors: [0xf6f3ea, 0x26282e, 0xf6f3ea] }
};
export const DEFAULT_LOOK = '110000';

const PARTS = Object.keys(LOOK);
export function cleanLook(value) {
  const text = String(value ?? '');
  return text.length === PARTS.length && PARTS.every((part, i) => LOOK[part][text.charCodeAt(i) - 48]) ? text : '';
}
export const partOf = (text, part) => Number(text[PARTS.indexOf(part)]);
export const withPart = (text, part, index) => { const at = PARTS.indexOf(part); return text.slice(0, at) + index + text.slice(at + 1); };
export const readLook = text => (cleanLook(text) ? Object.fromEntries(PARTS.map((part, i) => [part, LOOK[part][Number(text[i])][1]])) : null);
