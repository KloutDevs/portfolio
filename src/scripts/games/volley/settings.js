import { LEVELS } from './rules.js';
import { BALLS, DEFAULT_LOOK, cleanLook } from './look.js';
import { CUP } from './cup.js';
import { DEFAULT_KEYS, cleanKeys } from './keys.js';

const KEY = 'volleySettings';
export const RANGES = { sensitivity: [.3, 2.5], effects: [0, 1], ambience: [0, 1], padSize: [.8, 1.3], padOpacity: [.35, 1] };
const CHOICES = { hour: ['auto', 'day', 'sunset', 'night'], level: LEVELS, hints: ['learn', 'always', 'never'], ball: Object.keys(BALLS) };
const SWITCHES = ['follow', 'duos', 'trained', 'lefty', 'bigText', 'clearColors', 'muted'];
const DEFAULTS = { sensitivity: 1, effects: 1, ambience: 1, padSize: 1, padOpacity: 1, hour: 'auto', level: 'normal', hints: 'learn', ball: 'classic', look: DEFAULT_LOOK, cupRound: 0, cups: 0, keys: DEFAULT_KEYS, learned: {} };
const isCount = value => Number.isInteger(value) && value >= 0;

function read() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch {}
  const settings = { ...DEFAULTS };
  for (const [key, [low, high]] of Object.entries(RANGES)) if (Number.isFinite(saved[key])) settings[key] = Math.max(low, Math.min(high, saved[key]));
  for (const [key, options] of Object.entries(CHOICES)) if (options.includes(saved[key])) settings[key] = saved[key];
  for (const key of SWITCHES) settings[key] = saved[key] === true;
  settings.look = cleanLook(saved.look) || DEFAULT_LOOK;
  if (isCount(saved.cupRound) && saved.cupRound < CUP.length) settings.cupRound = saved.cupRound;
  if (isCount(saved.cups)) settings.cups = saved.cups;
  settings.keys = cleanKeys(saved.keys);
  settings.learned = Object.fromEntries(Object.entries(saved.learned ?? {}).filter(([, count]) => isCount(count)));
  return settings;
}

export function makeSettings() {
  const values = read();
  return { values, change(key, value) { values[key] = value; try { localStorage.setItem(KEY, JSON.stringify(values)); } catch {} } };
}
export const hourOf = setting => (setting !== 'auto' ? setting : document.documentElement.dataset.theme === 'light' ? 'day' : 'night');
