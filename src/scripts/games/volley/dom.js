import { icon } from '../../icons.js';

const WHITE = rows => icon(rows.map(row => row.replaceAll('#', 'w')));
export const ICONS = {
  exit: WHITE(['....##......', '...###......', '..####......', '.###########', '############', '.###########', '..####......', '...###......', '....##......']),
  pause: WHITE(['###..###', '###..###', '###..###', '###..###', '###..###', '###..###', '###..###', '###..###', '###..###', '###..###']),
  settings: WHITE(['.....##.....', '.#..####..#.', '.##########.', '..########..', '..###..###..', '####....####', '####....####', '..###..###..', '..########..', '.##########.', '.#..####..#.', '.....##.....']),
  sound: WHITE(['....##...#..', '...###....#.', '######.#...#', '######..#..#', '######..#..#', '######.#...#', '...###....#.', '....##...#..']),
  muted: WHITE(['....##......', '...###.#...#', '######..#.#.', '######...#..', '######..#.#.', '...###.#...#', '....##......']),
  gesture: WHITE(['############', '#..........#', '#.##.##.##.#', '#.##.##.##.#', '#..........#', '############', '..###.......', '..##........', '..#.........']),
  trophy: icon(['..yyyyyyyy..', 'yyyyyyyyyyyy', 'y.yyywyyyy.y', 'y.yywyyyyy.y', 'yyyyyyyyyyyy', '..yyyyyyyy..', '...yyyyyy...', '....yyyy....', '.....yy.....', '.....yy.....', '...nnnnnn...', '..nnnnnnnn..'])
};

export const element = (tag, className, text = '') => { const made = document.createElement(tag); if (className) made.className = className; if (text) made.textContent = text; return made; };
export function button(text, className, onClick) {
  const made = element('button', className, text); made.type = 'button';
  if (onClick) made.onclick = () => { made.blur(); onClick(); };
  return made;
}
export function iconButton(name, label, onClick) {
  const made = button('', 'volley-icon', onClick); setIcon(made, name, label);
  return made;
}
export function setIcon(target, name, label) { target.style.setProperty('--icon', ICONS[name]); target.setAttribute('aria-label', label); target.title = label; }
export function choices(label, options, chosen, onPick) {
  const group = element('div', 'volley-choice'), row = element('div');
  group.setAttribute('role', 'group'); group.setAttribute('aria-label', label);
  const buttons = options.map(([value, text]) => { const made = button(text); made.onclick = () => { mark(value); onPick(value); }; row.append(made); return [value, made]; });
  const mark = value => { for (const [own, made] of buttons) made.setAttribute('aria-pressed', String(own === value)); };
  mark(chosen); group.append(element('span', '', label), row);
  return group;
}
export function swatches(label, options, chosen, onPick) {
  const group = choices(label, options.map(([name], index) => [index, name]), chosen, onPick);
  group.classList.add('volley-swatches');
  group.querySelectorAll('button').forEach((made, i) => { const [name, colors] = options[i]; made.textContent = ''; made.setAttribute('aria-label', `${label}: ${name}`); made.title = name; made.style.setProperty('--swatch', paintOf(colors)); });
  return group;
}
const hex = color => `#${color.toString(16).padStart(6, '0')}`;
function paintOf(colors) {
  const list = [colors].flat().map(hex), step = 100 / list.length;
  return `linear-gradient(90deg,${list.map((color, i) => `${color} ${i * step}% ${(i + 1) * step}%`).join(',')})`;
}
export function slider(label, [low, high], value, onSlide) {
  const row = element('label', 'volley-range'), shown = element('b'), input = element('input'), show = () => { shown.textContent = `${Math.round(input.value * 100)} %`; };
  Object.assign(input, { type: 'range', min: low, max: high, step: .05 }); input.value = value; show();
  input.oninput = () => { show(); onSlide(Number(input.value)); };
  row.append(element('span', '', label), shown, input);
  return row;
}
export function toggle(label, on, onToggle) {
  const row = element('label', 'volley-check'), input = element('input'); input.type = 'checkbox'; input.checked = on; input.onchange = () => onToggle(input.checked);
  row.append(input, element('span', '', label));
  return row;
}
export function field(placeholder, max) { const input = element('input'); input.maxLength = max; input.placeholder = placeholder; input.setAttribute('aria-label', placeholder); return input; }
export function tabs(entries, onOpen = () => {}) {
  const bar = element('div', 'volley-tabs'), pages = {}, handles = {};
  bar.setAttribute('role', 'tablist');
  function open(name) { for (const [own, page] of Object.entries(pages)) { page.hidden = own !== name; handles[own].setAttribute('aria-selected', String(own === name)); } onOpen(name); }
  for (const [name, label, page] of entries) { const handle = button(label); handle.setAttribute('role', 'tab'); handle.onclick = () => open(name); page.setAttribute('role', 'tabpanel'); page.setAttribute('aria-label', label); handles[name] = handle; pages[name] = page; bar.append(handle); }
  return { bar, open };
}
