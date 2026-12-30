import * as THREE from 'three';

// shared by the 3D games
export function makeStage(sky, fogNear, fogFar) {
  const scene = new THREE.Scene(); scene.background = new THREE.Color(sky); if (fogNear) scene.fog = new THREE.Fog(sky, fogNear, fogFar);
  const sun = new THREE.DirectionalLight(0xffe4bd, 2.6); sun.position.set(8, 16, 10); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0004; sun.shadow.normalBias = .03;
  Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18 });
  scene.add(new THREE.HemisphereLight(0xcfe4ff, 0x7a5a38, 1.1), sun);
  return scene;
}
export function shadows(o) { o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); return o; }
export function copyOf(model, name) { const o = model.getObjectByName(name).clone(true); o.userData = {}; return shadows(o); }
export function recolor(o, materialName, color) { o.traverse(m => { if (m.isMesh && m.material.name === materialName) { m.material = m.material.clone(); m.material.color.set(color); } }); }
// held keys plus on-screen buttons, both write into the same object
export function makeControls(hud, buttons, onPress, keys) {
  const held = {}, map = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', Space: 'up', ArrowDown: 'down', KeyS: 'down', KeyK: 'down', KeyJ: 'hit', KeyX: 'hit', Enter: 'enter', ShiftLeft: 'wheelie', ShiftRight: 'wheelie', KeyC: 'wheelie', ...keys };
  const set = (k, v) => { if (v && !held[k]) onPress(k); held[k] = v; };
  const down = e => { const k = map[e.code]; if (k && e.target.tagName !== 'INPUT') { e.preventDefault(); set(k, true); } }, up = e => { const k = map[e.code]; if (k) { e.preventDefault(); set(k, false); } };
  const blur = () => Object.keys(held).forEach(k => held[k] = false);
  addEventListener('keydown', down); addEventListener('keyup', up); addEventListener('blur', blur);
  const pad = document.createElement('div'); pad.className = 'pad';
  for (const [k, label] of buttons) {
    const b = document.createElement('button'); b.textContent = label; pad.append(b);
    b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); set(k, true); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, () => set(k, false));
  }
  hud.append(pad);
  return { held, dispose() { removeEventListener('keydown', down); removeEventListener('keyup', up); removeEventListener('blur', blur); } };
}
