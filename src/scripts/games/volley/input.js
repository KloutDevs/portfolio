import { clamp } from './rules.js';

const MOVES = { KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0] };
const AIMS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
const BUTTONS = { KeyJ: 'hit', KeyK: 'set', KeyL: 'dive', ShiftLeft: 'dive', ShiftRight: 'dive', Space: 'jump', Enter: 'enter', KeyN: 'leave', KeyO: 'settings' };
const MOUSE = { 0: 'hit', 1: 'dive', 2: 'set' }, WHEEL = { travel: 40, hold: 140 }, PAD = [['set', 'Levantar'], ['jump', 'Saltar'], ['dive', 'Plancha'], ['hit', 'Golpear']];

export function makeInput(hud, { onPress, onRelease }) {
  const field = document.createElement('div'), stick = document.createElement('div'), pad = document.createElement('div');
  field.className = 'volley-field'; stick.className = 'volley-stick'; stick.innerHTML = '<i></i>'; stick.hidden = true; pad.className = 'volley-pad';
  const keys = new Set(), held = {}, aim = { x: 0, z: 0 }, lever = { id: null, x: 0, z: 0, fromX: 0, fromY: 0 };
  let dragId = null, last = [0, 0], enabled = false, sensitivity = 1, rolled = 0, rollTimer = 0;
  const press = kind => { if (!held[kind]) { held[kind] = true; onPress(kind); } }, release = kind => { if (held[kind]) { held[kind] = false; onRelease(kind); } };
  const typing = e => e.target.tagName === 'INPUT';

  function keyDown(e) {
    if (typing(e) || e.metaKey || e.ctrlKey) return;
    if (e.code === 'Enter' && e.target.tagName === 'BUTTON') return;
    if (MOVES[e.code] || AIMS[e.code]) { keys.add(e.code); e.preventDefault(); } else if (BUTTONS[e.code]) { e.preventDefault(); if (!e.repeat) press(BUTTONS[e.code]); }
  }
  function keyUp(e) { keys.delete(e.code); if (BUTTONS[e.code]) release(BUTTONS[e.code]); }
  function blur() { keys.clear(); for (const kind of Object.keys(held)) release(kind); }
  function lock() { if (matchMedia('(pointer: fine)').matches) try { field.requestPointerLock()?.catch?.(() => {}); } catch {} }
  function pointerDown(e) {
    if (!enabled) return;
    if (e.pointerType === 'mouse') { if (document.pointerLockElement !== field) lock(); if (MOUSE[e.button]) press(MOUSE[e.button]); return; }
    if (e.clientX < innerWidth * .48 && lever.id === null) { Object.assign(lever, { id: e.pointerId, x: 0, z: 0, fromX: e.clientX, fromY: e.clientY }); stick.hidden = false; stick.style.left = `${e.clientX}px`; stick.style.top = `${e.clientY}px`; stick.firstChild.style.transform = ''; }
    else { dragId = e.pointerId; last = [e.clientX, e.clientY]; }
    field.setPointerCapture(e.pointerId);
  }
  function pointerMove(e) {
    if (!enabled) return;
    if (e.pointerType === 'mouse') { aim.x += e.movementX * sensitivity; aim.z += e.movementY * sensitivity; return; }
    if (e.pointerId === lever.id) {
      let dx = (e.clientX - lever.fromX) / 46, dy = (e.clientY - lever.fromY) / 46; const length = Math.hypot(dx, dy);
      if (length > 1) { dx /= length; dy /= length; }
      lever.x = Math.abs(dx) < .15 ? 0 : dx; lever.z = Math.abs(dy) < .15 ? 0 : dy; stick.firstChild.style.transform = `translate(${dx * 34}px,${dy * 34}px)`;
    } else if (e.pointerId === dragId) { aim.x += (e.clientX - last[0]) * 2.4 * sensitivity; aim.z += (e.clientY - last[1]) * 2.4 * sensitivity; last = [e.clientX, e.clientY]; }
  }
  function pointerUp(e) {
    if (e.pointerType === 'mouse') { if (MOUSE[e.button]) release(MOUSE[e.button]); return; }
    if (e.pointerId === lever.id) { lever.id = null; lever.x = lever.z = 0; stick.hidden = true; }
    if (e.pointerId === dragId) dragId = null;
  }
  function wheel(e) {
    e.preventDefault();
    if (!enabled || held.jump || (rolled += Math.abs(e.deltaY)) < WHEEL.travel) return;
    rolled = 0; press('jump'); clearTimeout(rollTimer); rollTimer = setTimeout(() => release('jump'), WHEEL.hold);
  }
  const noMenu = e => e.preventDefault(), noScroll = e => { if (e.button === 1) e.preventDefault(); };
  field.addEventListener('pointerdown', pointerDown); field.addEventListener('pointermove', pointerMove); field.addEventListener('pointerup', pointerUp); field.addEventListener('pointercancel', pointerUp); field.addEventListener('contextmenu', noMenu); field.addEventListener('mousedown', noScroll); field.addEventListener('wheel', wheel, { passive: false });
  addEventListener('keydown', keyDown); addEventListener('keyup', keyUp); addEventListener('blur', blur);
  const labels = {};
  for (const [kind, label] of PAD) {
    const button = document.createElement('button'); button.textContent = label; button.dataset.kind = kind; pad.append(button); labels[kind] = button;
    button.addEventListener('pointerdown', e => { e.preventDefault(); button.setPointerCapture(e.pointerId); press(kind); });
    for (const type of ['pointerup', 'pointercancel']) button.addEventListener(type, () => release(kind));
  }
  hud.prepend(field); hud.append(stick, pad);
  return {
    held, lock,
    setSensitivity(value) { sensitivity = value; },
    setAirborne(on) { const label = on ? 'Finta' : 'Levantar'; if (labels.set.textContent !== label) labels.set.textContent = label; },
    enable(on) { enabled = on; pad.hidden = !on; if (!on) { blur(); lever.id = dragId = null; lever.x = lever.z = 0; stick.hidden = true; if (document.pointerLockElement === field) document.exitPointerLock(); } },
    move() { let { x, z } = lever; for (const code of keys) if (MOVES[code]) { x += MOVES[code][0]; z += MOVES[code][1]; } return { x: clamp(x, -1, 1), z: clamp(z, -1, 1) }; },
    takeAim(dt) { for (const code of keys) if (AIMS[code]) { aim.x += AIMS[code][0] * dt * 640; aim.z += AIMS[code][1] * dt * 640; } const taken = { ...aim }; aim.x = aim.z = 0; return taken; },
    dispose() { clearTimeout(rollTimer); removeEventListener('keydown', keyDown); removeEventListener('keyup', keyUp); removeEventListener('blur', blur); if (document.pointerLockElement === field) document.exitPointerLock(); }
  };
}
