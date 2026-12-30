import { LEVELS } from './rules.js';

const KEY = 'volleySettings', HOURS = ['auto', 'day', 'sunset', 'night'];
export const SENSITIVITY = { low: .3, high: 2.5 };
const DEFAULTS = { sensitivity: 1, follow: false, hour: 'auto', level: 'normal', duos: false, trained: false };

function read() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch {}
  const settings = { ...DEFAULTS };
  if (Number.isFinite(saved.sensitivity)) settings.sensitivity = Math.max(SENSITIVITY.low, Math.min(SENSITIVITY.high, saved.sensitivity));
  if (HOURS.includes(saved.hour)) settings.hour = saved.hour;
  if (LEVELS.includes(saved.level)) settings.level = saved.level;
  for (const key of ['follow', 'duos', 'trained']) settings[key] = saved[key] === true;
  return settings;
}

export function makeSettings() {
  const values = read();
  return { values, change(key, value) { values[key] = value; try { localStorage.setItem(KEY, JSON.stringify(values)); } catch {} } };
}
export const hourOf = setting => (setting !== 'auto' ? setting : document.documentElement.dataset.theme === 'light' ? 'day' : 'night');
