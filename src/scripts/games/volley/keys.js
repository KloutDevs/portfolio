import { EMOTE_KEYS } from './emotes.js';

export const ACTIONS = {
  forward: { label: 'Adelante', code: 'KeyW' }, back: { label: 'Atrás', code: 'KeyS' }, left: { label: 'Izquierda', code: 'KeyA' }, right: { label: 'Derecha', code: 'KeyD' },
  hit: { label: 'Golpear', code: 'KeyJ' }, set: { label: 'Levantar o finta', code: 'KeyK' }, jump: { label: 'Saltar', code: 'Space' }, dive: { label: 'Plancha', code: 'ShiftLeft' },
  gesture: { label: 'Mensajes en línea', code: 'KeyG' }, emote: { label: 'Bailes', code: 'KeyB' }, pause: { label: 'Pausa', code: 'KeyP' }, settings: { label: 'Ajustes', code: 'KeyO' }, leave: { label: 'Salir del tutorial o la práctica', code: 'KeyN' }
};
export const DEFAULT_KEYS = Object.fromEntries(Object.entries(ACTIONS).map(([action, { code }]) => [action, code]));
export const MOVES = { forward: [0, -1], back: [0, 1], left: [-1, 0], right: [1, 0] };
const SPARE = { ShiftRight: 'dive', KeyL: 'dive', Enter: 'enter', ArrowUp: 'lookUp', ArrowDown: 'lookDown', ArrowLeft: 'lookLeft', ArrowRight: 'lookRight', ...Object.fromEntries(EMOTE_KEYS.map((key, kind) => [`${key > '9' ? 'Key' : 'Digit'}${key}`, `say${kind}`])) };
const RESERVED = /^(Escape|Enter|Tab|Digit[1-7]|Meta.*|Control.*|Alt.*|OS.*|CapsLock|F\d+)$/;
const SPARE_LETTERS = [...'BVCXZFRTYUHM'].map(letter => `Key${letter}`);
const NAMES = { Space: 'Espacio', ShiftLeft: 'Mayús', ShiftRight: 'Mayús derecha', ArrowUp: 'Flecha arriba', ArrowDown: 'Flecha abajo', ArrowLeft: 'Flecha izquierda', ArrowRight: 'Flecha derecha', Backspace: 'Borrar', Comma: 'Coma', Period: 'Punto', Minus: 'Guion', Semicolon: 'Ñ o punto y coma' };

export const keyName = code => NAMES[code] ?? code.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num ');
export const canBind = code => !!code && !RESERVED.test(code);
export const keyMap = keys => ({ ...SPARE, ...Object.fromEntries(Object.entries(keys).map(([action, code]) => [code, action])) });
export function cleanKeys(saved) {
  const keys = { ...DEFAULT_KEYS };
  for (const action of Object.keys(keys)) if (typeof saved?.[action] === 'string' && canBind(saved[action])) keys[action] = saved[action];
  for (const action of Object.keys(keys)) if (!saved?.[action] && Object.keys(keys).some(other => other !== action && keys[other] === keys[action])) keys[action] = SPARE_LETTERS.find(code => !Object.values(keys).includes(code));
  return new Set(Object.values(keys)).size === Object.keys(keys).length ? keys : { ...DEFAULT_KEYS };
}
export function rebind(keys, action, code) {
  const next = { ...keys }, taken = Object.keys(keys).find(other => other !== action && keys[other] === code);
  if (taken) next[taken] = keys[action];
  next[action] = code;
  return next;
}
