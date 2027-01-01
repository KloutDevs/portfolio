import { clamp } from './rules.js';
import { MOVES, keyMap } from './keys.js';

const AIMS = { lookUp: [0, -1], lookDown: [0, 1], lookLeft: [-1, 0], lookRight: [1, 0] };
const ALWAYS = new Set(['pause', 'settings', 'leave', 'enter']);
const MOUSE = { 0: 'hit', 1: 'dive', 2: 'set', 3: 'gesture', 4: 'emote' }, WHEEL = { travel: 40, hold: 140 }, PAD = [['set', 'Levantar'], ['jump', 'Saltar'], ['dive', 'Plancha'], ['hit', 'Golpear']];
const LEVER_SHARE = .48, FREED_GUARD = 400, LOOK_LEARNED = 260;

export function makePad() {
  const pad = document.createElement('div'), buttons = {};
  pad.className = 'volley-pad';
  for (const [kind, label] of PAD) { const button = document.createElement('button'); button.type = 'button'; button.textContent = label; button.dataset.kind = kind; pad.append(button); buttons[kind] = button; }
  return { pad, buttons };
}

export function makeInput(hud, values, { onPress, onRelease, onEscape, onLooked }) {
  const field = document.createElement('div'), stick = document.createElement('div'), { pad, buttons } = makePad();
  field.className = 'volley-field'; stick.className = 'volley-stick'; stick.innerHTML = '<i></i><span>Mover</span>'; stick.hidden = true;
  const active = new Set(), held = {}, aim = { x: 0, z: 0 }, lever = { id: null, x: 0, z: 0, fromX: 0, fromY: 0 };
  let map = keyMap(values.keys), dragId = null, last = [0, 0], enabled = false, locked = false, freedAt = -FREED_GUARD, rolled = 0, rollTimer = 0, looked = 0;
  function restStick() { stick.classList.add('idle'); stick.style.left = stick.style.top = stick.firstChild.style.transform = ''; }
  restStick();
  const press = kind => { if (!held[kind]) { held[kind] = true; onPress(kind); } }, release = kind => { if (held[kind]) { held[kind] = false; onRelease(kind); } };
  const typing = e => e.target.tagName === 'INPUT' && e.target.type !== 'range' && e.target.type !== 'checkbox';

  function keyDown(e) {
    if (typing(e) || e.metaKey || e.ctrlKey || e.altKey) return;
    const action = map[e.code];
    if (!action || (!enabled && !ALWAYS.has(action)) || (action === 'enter' && e.target.tagName === 'BUTTON')) return;
    if (MOVES[action] || AIMS[action]) { active.add(action); e.preventDefault(); return; }
    e.preventDefault(); if (!e.repeat) press(action);
  }
  function keyUp(e) { const action = map[e.code]; active.delete(action); if (action) release(action); }
  function escape(e) {
    if (e.key !== 'Escape') return;
    if (performance.now() - freedAt < FREED_GUARD || onEscape()) { e.preventDefault(); e.stopImmediatePropagation(); }
  }
  function lockChanged() {
    const now = document.pointerLockElement === field;
    if (locked && !now && enabled) { freedAt = performance.now(); onEscape(); }
    locked = now;
  }
  function blur() { active.clear(); for (const kind of Object.keys(held)) release(kind); }
  function lock() { if (matchMedia('(pointer: fine)').matches) try { field.requestPointerLock()?.catch?.(() => {}); } catch {} }
  const onLeverSide = x => (values.lefty ? x > innerWidth * (1 - LEVER_SHARE) : x < innerWidth * LEVER_SHARE);
  function pointerDown(e) {
    if (!enabled) return;
    if (e.pointerType === 'mouse') { if (document.pointerLockElement !== field) lock(); if (MOUSE[e.button]) press(MOUSE[e.button]); return; }
    if (onLeverSide(e.clientX) && lever.id === null) { Object.assign(lever, { id: e.pointerId, x: 0, z: 0, fromX: e.clientX, fromY: e.clientY }); stick.classList.remove('idle'); stick.style.left = `${e.clientX}px`; stick.style.top = `${e.clientY}px`; stick.firstChild.style.transform = ''; }
    else { dragId = e.pointerId; last = [e.clientX, e.clientY]; }
    field.setPointerCapture(e.pointerId);
  }
  function pointerMove(e) {
    if (!enabled) return;
    if (e.pointerType === 'mouse') { aim.x += e.movementX * values.sensitivity; aim.z += e.movementY * values.sensitivity; return; }
    if (e.pointerId === lever.id) {
      let dx = (e.clientX - lever.fromX) / 46, dy = (e.clientY - lever.fromY) / 46; const length = Math.hypot(dx, dy);
      if (length > 1) { dx /= length; dy /= length; }
      lever.x = Math.abs(dx) < .15 ? 0 : dx; lever.z = Math.abs(dy) < .15 ? 0 : dy; stick.firstChild.style.transform = `translate(${dx * 34}px,${dy * 34}px)`;
    } else if (e.pointerId === dragId) { aim.x += (e.clientX - last[0]) * 2.4 * values.sensitivity; aim.z += (e.clientY - last[1]) * 2.4 * values.sensitivity; if (looked < LOOK_LEARNED && (looked += Math.abs(e.clientX - last[0]) + Math.abs(e.clientY - last[1])) >= LOOK_LEARNED) onLooked(); last = [e.clientX, e.clientY]; }
  }
  function pointerUp(e) {
    if (e.pointerType === 'mouse') { if (MOUSE[e.button]) release(MOUSE[e.button]); if (e.button > 2) e.preventDefault(); return; }
    if (e.pointerId === lever.id) { lever.id = null; lever.x = lever.z = 0; restStick(); }
    if (e.pointerId === dragId) dragId = null;
  }
  function wheel(e) {
    e.preventDefault();
    if (!enabled || held.jump || (rolled += Math.abs(e.deltaY)) < WHEEL.travel) return;
    rolled = 0; press('jump'); clearTimeout(rollTimer); rollTimer = setTimeout(() => release('jump'), WHEEL.hold);
  }
  const noMenu = e => e.preventDefault(), noScroll = e => { if (e.button) e.preventDefault(); };
  field.addEventListener('pointerdown', pointerDown); field.addEventListener('pointermove', pointerMove); field.addEventListener('pointerup', pointerUp); field.addEventListener('pointercancel', pointerUp); field.addEventListener('contextmenu', noMenu); field.addEventListener('mousedown', noScroll); field.addEventListener('mouseup', noScroll); field.addEventListener('wheel', wheel, { passive: false });
  addEventListener('keydown', escape, true); addEventListener('keydown', keyDown); addEventListener('keyup', keyUp); addEventListener('blur', blur); document.addEventListener('pointerlockchange', lockChanged);
  for (const [kind, button] of Object.entries(buttons)) {
    button.addEventListener('pointerdown', e => { e.preventDefault(); button.setPointerCapture(e.pointerId); press(kind); });
    for (const type of ['pointerup', 'pointercancel']) button.addEventListener(type, () => release(kind));
  }
  hud.prepend(field); hud.append(stick, pad); pad.hidden = true;
  return {
    held, lock,
    refresh() { blur(); map = keyMap(values.keys); },
    setAirborne(on) { const label = on ? 'Finta' : 'Levantar'; if (buttons.set.textContent !== label) buttons.set.textContent = label; },
    enable(on) { enabled = on; pad.hidden = stick.hidden = !on; if (!on) { blur(); lever.id = dragId = null; lever.x = lever.z = 0; restStick(); if (document.pointerLockElement === field) document.exitPointerLock(); } },
    move() { let { x, z } = lever; for (const action of active) if (MOVES[action]) { x += MOVES[action][0]; z += MOVES[action][1]; } return { x: clamp(x, -1, 1), z: clamp(z, -1, 1) }; },
    takeAim(dt) { for (const action of active) if (AIMS[action]) { aim.x += AIMS[action][0] * dt * 640; aim.z += AIMS[action][1] * dt * 640; } const taken = { ...aim }; aim.x = aim.z = 0; return taken; },
    dispose() { clearTimeout(rollTimer); removeEventListener('keydown', escape, true); removeEventListener('keydown', keyDown); removeEventListener('keyup', keyUp); removeEventListener('blur', blur); document.removeEventListener('pointerlockchange', lockChanged); if (document.pointerLockElement === field) document.exitPointerLock(); }
  };
}
