import { ACTIONS, DEFAULT_KEYS, canBind, keyName, rebind } from './keys.js';
import { RANGES } from './settings.js';
import { makePad } from './input.js';
import { GESTURES } from './gestures.js';
import { EMOTES } from './emotes.js';
import { button, choices, element, setIcon, slider, tabs, toggle } from './dom.js';

const HOURS = [['auto', 'Como la página'], ['day', 'Día'], ['sunset', 'Atardecer'], ['night', 'Noche']], HINTS = [['learn', 'Hasta aprender'], ['always', 'Siempre'], ['never', 'Nunca']];
const card = (name, ...parts) => { const made = element('section', `volley-card volley-${name}`); made.append(...parts); return made; };

export function makePause({ onResume, onRestart, onSettings, onMenu, onLeave, onGesture, onEmote }) {
  const title = element('h2'), note = element('p'), restart = button('', '', onRestart), leave = button('Volver al menú del vóley', '', onMenu), gestures = element('div', 'volley-row volley-says'), emotes = element('div', 'volley-row volley-says');
  GESTURES.forEach((text, kind) => gestures.append(button(text, '', () => onGesture(kind))));
  EMOTES.forEach(({ label }, kind) => emotes.append(button(label, '', () => onEmote(kind))));
  const root = card('pause', title, note, button('Continuar', 'volley-start', onResume), gestures, element('h3', '', 'Bailes'), emotes, restart, button('Ajustes y controles', '', onSettings), leave, button('Volver al inicio', '', onLeave));
  return { root, show(view) { title.textContent = view.title; note.textContent = view.note; restart.hidden = !view.restart; restart.textContent = view.restart; gestures.hidden = !view.online; } };
}

export function makePreferences({ values }, touchScreen, { onChange, onClose }) {
  const game = element('div', 'volley-page'), sound = element('div', 'volley-page'), screen = element('div', 'volley-page'), controls = element('div', 'volley-page');
  game.append(choices('Ayudas en pantalla', HINTS, values.hints, value => onChange('hints', value)), toggle('La cámara sigue un poco la pelota', values.follow, on => onChange('follow', on)), choices('Hora de la cancha', HOURS, values.hour, value => onChange('hour', value)));
  sound.append(slider('Golpes y silbato', RANGES.effects, values.effects, value => onChange('effects', value)), slider('Público y mar', RANGES.ambience, values.ambience, value => onChange('ambience', value)));
  screen.append(toggle('Texto más grande', values.bigText, on => onChange('bigText', on)), toggle('Colores para daltonismo', values.clearColors, on => onChange('clearColors', on)), element('p', 'volley-note', 'Los rivales pasan a naranja y las marcas usan azul, blanco y naranja en lugar de verde y rojo.'));
  controls.append(slider(touchScreen ? 'Sensibilidad al mirar' : 'Sensibilidad del ratón', RANGES.sensitivity, values.sensitivity, value => onChange('sensitivity', value)));
  const stopListening = touchScreen ? addTouch(controls) : addKeys(controls);

  function addTouch(page) {
    const { pad } = makePad(), sample = element('div', 'volley-sample'); pad.inert = true; sample.append(pad); sample.setAttribute('aria-hidden', 'true');
    page.append(slider('Tamaño de los botones', RANGES.padSize, values.padSize, value => onChange('padSize', value)), slider('Opacidad de los botones', RANGES.padOpacity, values.padOpacity, value => onChange('padOpacity', value)), toggle('Modo zurdo: botones a la izquierda', values.lefty, on => onChange('lefty', on)), sample);
    return () => false;
  }
  function addKeys(page) {
    const list = element('div', 'volley-keys'), note = element('p', 'volley-note', 'Elige una acción y pulsa la tecla nueva. El ratón no cambia.'), caps = {}; let waiting = null;
    note.setAttribute('role', 'status');
    const show = () => { for (const [action, cap] of Object.entries(caps)) { cap.textContent = waiting === action ? 'Pulsa una tecla' : keyName(values.keys[action]); cap.setAttribute('aria-pressed', String(waiting === action)); } };
    const stop = () => { const wasWaiting = waiting !== null; waiting = null; removeEventListener('keydown', listen, true); show(); return wasWaiting; };
    function listen(e) {
      e.preventDefault(); e.stopImmediatePropagation();
      if (!canBind(e.code)) { note.textContent = 'Esa tecla está reservada. Prueba con otra.'; return; }
      onChange('keys', rebind(values.keys, waiting, e.code)); note.textContent = `${ACTIONS[waiting].label}: ${keyName(e.code)}.`; stop();
    }
    for (const [action, { label }] of Object.entries(ACTIONS)) {
      const cap = button(''); caps[action] = cap; cap.setAttribute('aria-label', `Cambiar la tecla de ${label.toLowerCase()}`);
      cap.onclick = () => { const again = waiting === action; stop(); if (!again) { waiting = action; addEventListener('keydown', listen, true); show(); } };
      list.append(element('span', '', label), cap);
    }
    show(); page.append(note, list, button('Volver a las teclas originales', '', () => { stop(); onChange('keys', { ...DEFAULT_KEYS }); show(); }));
    return stop;
  }
  const pages = tabs([['game', 'Juego', game], ['controls', 'Controles', controls], ['sound', 'Sonido', sound], ['screen', 'Pantalla', screen]], () => stopListening()); pages.open('game');
  const root = card('preferences', element('h2', '', 'Ajustes'), pages.bar, game, controls, sound, screen, button('Listo', 'volley-start', onClose));
  return { root, close: stopListening };
}

const clockText = seconds => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
export function makeSummary({ onNext, onMenu }) {
  const cup = element('i', 'volley-trophy'), title = element('h2'), score = element('p', 'volley-result'), table = element('table'), facts = element('p', 'volley-facts'), wait = element('p', 'volley-note'), next = button('', 'volley-start', onNext);
  setIcon(cup, 'trophy', 'Copa'); wait.setAttribute('role', 'status');
  const row = (tag, cells) => { const line = element('tr'); cells.forEach((text, i) => { const cell = element(i && tag === 'td' ? 'td' : 'th', '', String(text)); cell.scope = tag === 'td' ? 'row' : 'col'; line.append(cell); }); return line; };
  return {
    root: card('summary', cup, title, score, table, facts, wait, next, button('Volver al menú del vóley', '', onMenu)),
    show(view) {
      cup.hidden = !view.trophy; title.textContent = view.title; score.textContent = view.score; next.textContent = view.next;
      table.replaceChildren(row('th', ['', ...view.columns]), ...view.rows.map(cells => row('td', cells)));
      facts.textContent = `Jugada más larga: ${view.longest} ${view.longest === 1 ? 'toque' : 'toques'}. Duración: ${clockText(view.seconds)}.`;
    },
    wait(text, voted) { if (wait.textContent !== text) wait.textContent = text; next.disabled = voted; }
  };
}

export function makeLobby({ onTeam, onReady, onLeave }) {
  const title = element('h2'), link = element('input'), invite = button('Invitar con un enlace', ''), status = element('p', 'volley-lobby-status'), teams = element('div', 'volley-teams'), ready = button('', 'volley-start');
  link.readOnly = true; link.hidden = true; link.setAttribute('aria-label', 'Enlace de invitación'); link.onfocus = () => link.select(); status.setAttribute('role', 'status');
  const sides = [0, 1].map(team => { const box = element('div', 'volley-team'), list = element('ul'), join = button('Pasarme aquí', '', () => onTeam(team)); box.append(element('h3', '', team ? 'Equipo 2' : 'Equipo 1'), list, join); teams.append(box); return { box, list, join }; });
  let mine = false, address = '', shown = '', noteTimer = 0;
  ready.onclick = () => onReady(!mine);
  const note = text => { invite.textContent = text; clearTimeout(noteTimer); noteTimer = setTimeout(() => { invite.textContent = 'Invitar con un enlace'; }, 2500); };
  invite.onclick = async () => {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) return void navigator.share({ title: 'Vóley de playa', url: address }).catch(() => {});
    try { await navigator.clipboard.writeText(address); note('Enlace copiado'); } catch { link.hidden = false; link.focus(); }
  };
  return {
    root: card('lobby', title, status, teams, ready, invite, link, button('Salir de la sala', '', onLeave)),
    show({ room, players, count, self }) {
      const key = JSON.stringify([room, players, count, self]); if (key === shown) return; shown = key;
      const me = players.find(p => p.id === self), left = players.filter(p => !p.ready).length;
      title.textContent = `Sala ${room}`; address = `${location.origin}${location.pathname}#volley,room-${room}`; link.value = address; mine = !!me?.ready;
      status.textContent = count ? `Empieza en ${count}` : left === 1 ? (me?.ready ? `Falta ${players.find(p => !p.ready).name}.` : 'Solo faltas tú.') : `Faltan ${left} por estar listos.`;
      ready.textContent = mine ? 'Todavía no estoy listo' : 'Estoy listo'; ready.setAttribute('aria-pressed', String(mine));
      sides.forEach(({ box, list, join }, team) => {
        const people = players.filter(p => p.team === team), rest = players.length - people.length - (me?.team !== team ? 1 : 0), full = people.length + 1 > 2 && people.length + 1 - rest > 1;
        list.replaceChildren(...people.map(p => { const line = element('li', p.ready ? 'ready' : ''); line.append(element('span', '', p.id === self ? `${p.name} (tú)` : p.name), element('b', '', p.ready ? 'Listo' : 'Esperando')); return line; }), ...(players.length > 1 ? Array.from({ length: Math.max(0, 2 - people.length) }, () => element('li', 'bot', 'Bot')) : people.length ? [] : [element('li', 'bot', 'Bot')]));
        box.classList.toggle('mine', me?.team === team); join.hidden = me?.team === team; join.disabled = full;
      });
    }
  };
}
