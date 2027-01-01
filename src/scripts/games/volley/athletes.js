import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { EMOTES } from './emotes.js';
import { GRIP, frameOf, holdOf, stepOf } from './moves.js';

const RAD = Math.PI / 180, X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), ARM = .515, STEP = 1.4, HEAD = { turn: 68, up: 34, down: 38, back: -40, dance: -56, height: 1.66 };
const KEYS = ['lean', 'twist', 'tuck', 'drop', 'crouchL', 'crouchR', 'kneeL', 'kneeR', 'splay', 'armL', 'outL', 'rollL', 'coilL', 'bendL', 'wristL', 'armR', 'outR', 'rollR', 'coilR', 'bendR', 'wristR'];
const NEUTRAL = Object.fromEntries(KEYS.map(key => [key, 0]));
const BOTH = { crouch: 1, knee: 1, arm: 1, out: 1, roll: 1, coil: 1, bend: 1, wrist: 1 };
function pose(values) {
  const made = { ...NEUTRAL };
  for (const [key, value] of Object.entries(values)) if (BOTH[key]) made[`${key}L`] = made[`${key}R`] = value; else made[key] = value;
  return made;
}
const POSES = {
  stand: pose({ lean: 3, crouch: 5, knee: 10, splay: 5, arm: 5, out: 9, bend: 16 }),
  ready: pose({ lean: 25, crouchL: 45, crouchR: 40, kneeL: 68, kneeR: 62, splay: 13, arm: 34, out: 15, bend: 66 }),
  sad: pose({ lean: 19, crouchL: 10, crouchR: 8, kneeL: 20, kneeR: 16, splay: 6, arm: 5, out: 7, bend: 12 }),
  cheerUp: pose({ lean: -9, crouch: 5, knee: 12, splay: 9, arm: 158, out: 28, bend: 24 }),
  cheerDown: pose({ lean: 8, crouch: 30, knee: 54, splay: 10, arm: 116, out: 34, bend: 94 }),
  hold: pose({ lean: 6, twist: -10, crouchL: 12, crouchR: 2, kneeL: 18, kneeR: 14, splay: 7, armL: 56, outL: 0, rollL: -80, bendL: 46, armR: 12, outR: 16, bendR: 48 }),
  float: pose({ lean: 4, crouchL: 12, crouchR: -6, kneeL: 30, kneeR: 42, splay: 7, arm: 60, out: 30, bend: 50 }),
  slide: pose({ lean: -10, crouchL: -10, crouchR: 8, kneeL: 14, kneeR: 40, splay: 10, arm: 158, out: 12, bend: 12, wrist: 10 }),
  getUp: pose({ lean: 46, twist: 12, crouchL: 96, crouchR: 34, kneeL: 118, kneeR: 104, splay: 12, armL: 52, armR: 40, out: 16, bend: 30 }),
  bump: {
    platform: pose({ lean: 27, crouchL: 54, crouchR: 46, kneeL: 82, kneeR: 75, splay: 14, arm: 58, out: -17, roll: -70, bend: 5, wrist: 14 }),
    load: pose({ lean: 28, crouchL: 58, crouchR: 50, kneeL: 88, kneeR: 80, splay: 14, arm: 54, out: -18, roll: -70, bend: 2, wrist: 14 }),
    hit: pose({ lean: 21, crouchL: 46, crouchR: 39, kneeL: 70, kneeR: 63, splay: 13, arm: 68, out: -18, roll: -70, bend: 1, wrist: 14 }),
    lift: pose({ lean: 8, crouchL: 20, crouchR: 14, kneeL: 32, kneeR: 27, splay: 11, arm: 92, out: -16, roll: -66, bend: 4, wrist: 8 })
  },
  finger: {
    raise: pose({ lean: 2, crouchL: 30, crouchR: 24, kneeL: 50, kneeR: 44, splay: 9, arm: 126, out: 26, bend: 92, wrist: -30 }),
    load: pose({ lean: -4, crouchL: 34, crouchR: 27, kneeL: 57, kneeR: 50, splay: 9, arm: 136, out: 27, bend: 96, wrist: -46 }),
    hit: pose({ lean: -5, crouchL: 24, crouchR: 18, kneeL: 41, kneeR: 35, splay: 8, arm: 144, out: 24, bend: 74, wrist: -34 }),
    push: pose({ lean: 0, crouchL: 3, crouchR: 2, kneeL: 6, kneeR: 7, splay: 6, arm: 165, out: 9, bend: 9, wrist: 26 })
  },
  spike: {
    gather: pose({ lean: 34, crouchL: 58, crouchR: 44, kneeL: 84, kneeR: 78, splay: 8, arm: -52, out: 12, bend: 8 }),
    rise: pose({ lean: -4, twist: -14, crouchL: 6, crouchR: -4, kneeL: 22, kneeR: 34, splay: 6, armL: 142, outL: 10, bendL: 14, armR: 118, outR: 34, bendR: 62 }),
    cock: pose({ lean: -20, twist: -40, tuck: 6, crouchL: -14, crouchR: -24, kneeL: 54, kneeR: 82, splay: 7, armL: 146, outL: 6, bendL: 10, armR: 112, outR: 66, bendR: 112, wristR: -34 }),
    whip: pose({ lean: -4, twist: -4, crouchL: 0, crouchR: -8, kneeL: 44, kneeR: 58, splay: 6, armL: 92, outL: 22, bendL: 52, armR: 152, outR: 30, bendR: 82, wristR: -40 }),
    hit: pose({ lean: 10, twist: 16, crouchL: 16, crouchR: 10, kneeL: 34, kneeR: 38, splay: 6, armL: 52, outL: 22, bendL: 80, armR: 160, outR: 4, bendR: 8, wristR: 14 }),
    snap: pose({ lean: 27, twist: 30, crouchL: 30, crouchR: 26, kneeL: 28, kneeR: 32, splay: 6, armL: 22, outL: 26, bendL: 74, armR: 96, outR: -6, bendR: 12, wristR: 62 }),
    wrap: pose({ lean: 32, twist: 34, crouchL: 26, crouchR: 20, kneeL: 34, kneeR: 38, splay: 8, armL: 6, outL: 30, bendL: 52, armR: 34, outR: -26, bendR: 30, wristR: 30 })
  },
  block: {
    squat: pose({ lean: 12, crouch: 46, knee: 82, splay: 9, arm: 92, out: 22, bend: 112, wrist: -20 }),
    wall: pose({ lean: 2, crouch: 6, knee: 20, splay: 6, arm: 168, out: 9, bend: 6, wrist: 6 }),
    hit: pose({ lean: 9, crouch: 18, knee: 22, splay: 6, arm: 160, out: 8, bend: 3, wrist: 20 }),
    press: pose({ lean: 17, crouch: 28, knee: 24, splay: 6, arm: 146, out: 8, bend: 2, wrist: 42 })
  }
};
POSES.serve = {
  ...POSES.spike, hold: POSES.hold,
  offer: pose({ lean: -4, twist: -22, crouchL: 14, crouchR: 4, kneeL: 22, kneeR: 20, splay: 8, armL: 112, outL: 2, rollL: -60, bendL: 10, armR: 62, outR: 58, bendR: 98 }),
  cock: pose({ lean: -12, twist: -38, crouchL: 10, crouchR: -4, kneeL: 14, kneeR: 24, splay: 9, armL: 144, outL: 6, bendL: 8, armR: 112, outR: 66, bendR: 110, wristR: -30 }),
  whip: pose({ lean: 0, twist: -4, crouchL: 14, crouchR: -10, kneeL: 18, kneeR: 30, splay: 8, armL: 86, outL: 20, bendL: 56, armR: 150, outR: 28, bendR: 80, wristR: -36 }),
  hit: pose({ lean: 10, twist: 16, crouchL: 20, crouchR: -14, kneeL: 24, kneeR: 34, splay: 8, armL: 46, outL: 22, bendL: 80, armR: 158, outR: 4, bendR: 8, wristR: 12 }),
  snap: pose({ lean: 22, twist: 30, crouchL: 28, crouchR: -14, kneeL: 34, kneeR: 38, splay: 9, armL: 20, outL: 26, bendL: 70, armR: 98, outR: -4, bendR: 14, wristR: 56 }),
  wrap: pose({ lean: 26, twist: 32, crouchL: 32, crouchR: 4, kneeL: 44, kneeR: 40, splay: 10, armL: 6, outL: 28, bendL: 48, armR: 36, outR: -24, bendR: 30, wristR: 24 })
};
POSES.tip = { ...POSES.spike, hit: pose({ ...POSES.spike.hit, lean: 5, twist: 8, armR: 158, bendR: 20, wristR: -8 }), flick: pose({ ...POSES.spike.hit, lean: 9, twist: 12, armR: 150, bendR: 10, wristR: 44 }) };
POSES.dive = { reach: POSES.slide, hit: pose({ ...POSES.slide, arm: 150, out: -4, roll: -40, bend: 4 }), scoop: pose({ ...POSES.slide, arm: 172, out: 0, bend: 8 }) };
const SKINS = [0xc68a62, 0x8f5a3c, 0xe3b08a, 0xa9714b, 0x6b4229], HAIRS = [0x2a1a12, 0x14100e, 0x6b4426, 0x9a6b32, 0x3a2418], STYLES = { short: ['hair_short'], tail: ['hair_tail'], cap: ['hair_cap', 'hair_cap_under'] }, SPEECH = 2.4;
const LENSES = { dark: { color: 0x121318, roughness: .25, metalness: .1 }, mirror: { color: 0x86d6f0, roughness: .05, metalness: .95 } };
function makeGlasses(kind) {
  const glasses = new THREE.Group(), frame = new THREE.MeshStandardMaterial({ color: 0x17181d, roughness: .4 }), lens = new THREE.MeshStandardMaterial(LENSES[kind]);
  const part = (geometry, material, x, y, z) => { const mesh = new THREE.Mesh(geometry, material); mesh.position.set(x, y, z); glasses.add(mesh); return mesh; };
  for (const side of [1, -1]) {
    const disc = part(new THREE.SphereGeometry(.031, 20, 14), lens, side * .036, 1.688, .092); disc.scale.set(1.08, .78, .42); disc.rotation.y = side * .24;
    part(new THREE.BoxGeometry(.006, .009, .11), frame, side * .087, 1.695, .042).rotation.y = side * -.12;
  }
  part(new THREE.BoxGeometry(.03, .007, .008), frame, 0, 1.697, .108);
  return glasses;
}
const wrapAngle = angle => Math.atan2(Math.sin(angle), Math.cos(angle)), clamp = (value, low, high) => Math.max(low, Math.min(high, value));

const ARMPIT = { low: 1.27, high: 1.44, side: { jersey: .2, skin: .165 } }, FACE = { low: 1.56, high: 1.62 };
function tuneSkin(source) {
  const { smoothstep } = THREE.MathUtils, slots = [0, 1, 2, 3];
  source.traverse(mesh => {
    const width = mesh.isSkinnedMesh && ARMPIT.side[mesh.material.name];
    if (!width || mesh.geometry.userData.tuned) return;
    mesh.geometry.userData.tuned = true;
    const { position, skinWeight, skinIndex } = mesh.geometry.attributes, { bones } = mesh.skeleton, boneOf = name => bones.findIndex(bone => bone.name === name), chest = boneOf('chest'), head = boneOf('head');
    function hand(i, share, home, taken) {
      let moved = 0;
      for (const slot of slots) if (taken(skinIndex.getComponent(i, slot))) { const weight = skinWeight.getComponent(i, slot); moved += weight * share; skinWeight.setComponent(i, slot, weight * (1 - share)); }
      if (!moved) return;
      const spot = slots.find(slot => skinIndex.getComponent(i, slot) === home && skinWeight.getComponent(i, slot) > 0) ?? slots.reduce((least, slot) => (skinWeight.getComponent(i, slot) < skinWeight.getComponent(i, least) ? slot : least), 0);
      if (skinIndex.getComponent(i, spot) !== home) { moved += skinWeight.getComponent(i, spot); skinIndex.setComponent(i, spot, home); skinWeight.setComponent(i, spot, 0); }
      skinWeight.setComponent(i, spot, skinWeight.getComponent(i, spot) + moved);
    }
    for (let i = 0; i < position.count; i++) {
      const y = position.getY(i);
      if (Math.abs(position.getX(i)) > width) continue;
      if (y > FACE.low) hand(i, smoothstep(y, FACE.low, FACE.high), head, bone => bone !== head);
      else hand(i, 1 - smoothstep(y, ARMPIT.low, ARMPIT.high), chest, bone => bones[bone].name.startsWith('arm_'));
    }
  });
}

export function makeAthletes(models, scene) {
  tuneSkin(models.getObjectByName('athlete'));
  const source = models.getObjectByName('athlete'), spare = new THREE.Quaternion(), turn = new THREE.Quaternion();
  const shoulder = new THREE.Vector3(), elbow = new THREE.Vector3(), wrist = new THREE.Vector3(), goal = new THREE.Vector3(), one = new THREE.Vector3(), two = new THREE.Vector3(), axis = new THREE.Vector3(), delta = new THREE.Quaternion(), own = new THREE.Quaternion(), above = new THREE.Quaternion(), frame = new THREE.Matrix4();

  function build(look) {
    const root = cloneSkinned(source); root.position.set(0, 0, 0); root.updateMatrixWorld(true);
    const bones = {}, rest = {}, painted = new Map();
    root.traverse(o => {
      if (o.isBone) bones[o.name] = o;
      if (!o.isMesh) return;
      const mesh = o; mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
      const { name } = mesh.material, tint = { skin: look.skin, hair: look.hair, jersey: look.jersey, shorts: look.shorts, cap: look.cap, trim: look.trim }[name];
      if (tint === undefined) return;
      if (!painted.has(name)) { const m = mesh.material.clone(); m.color.set(tint); painted.set(name, m); }
      mesh.material = painted.get(name);
    });
    for (const [style, names] of Object.entries(STYLES)) for (const name of names) { const part = root.getObjectByName(name); if (part) part.visible = style === look.style; }
    if (LENSES[look.glasses]) { const glasses = makeGlasses(look.glasses); root.add(glasses); root.updateMatrixWorld(true); glasses.traverse(o => { if (o.isMesh) painted.set(o.uuid, o.material); }); bones.head.attach(glasses); }
    const upright = root.getWorldQuaternion(new THREE.Quaternion()).invert();
    for (const [name, bone] of Object.entries(bones)) {
      const world = upright.clone().multiply(bone.getWorldQuaternion(new THREE.Quaternion())), parent = upright.clone().multiply(bone.parent.getWorldQuaternion(new THREE.Quaternion()));
      rest[name] = { before: parent.invert(), after: world, position: bone.position.clone() };
    }
    return { root, bones, rest, painted };
  }
  const drops = { l: new THREE.Quaternion().setFromAxisAngle(Z, -45 * RAD), r: new THREE.Quaternion().setFromAxisAngle(Z, 45 * RAD) };

  function apply(model, now, head) {
    const { bones, rest } = model, set = (name, q) => bones[name].quaternion.copy(rest[name].before).multiply(q).multiply(rest[name].after);
    const rotate = (...steps) => { turn.identity(); for (const [about, degrees] of steps) turn.multiply(spare.setFromAxisAngle(about, degrees * RAD)); return turn; };
    const legL = .43 * (1 - Math.cos(now.crouchL * RAD)) + .415 * (1 - Math.cos((now.kneeL - now.crouchL) * RAD)), legR = .43 * (1 - Math.cos(now.crouchR * RAD)) + .415 * (1 - Math.cos((now.kneeR - now.crouchR) * RAD));
    bones.hips.position.copy(rest.hips.position); bones.hips.position.y -= Math.min(legL, legR) + now.drop;
    set('hips', rotate([Y, now.twist * .25 + model.swivel], [X, now.tuck + model.pelvis], [Z, model.sway]));
    set('spine', rotate([X, -model.pelvis], [Y, -model.swivel], [X, now.lean * .5], [Y, now.twist * .35], [Z, -model.sway * .6]));
    set('chest', rotate([X, now.lean * .5], [Y, now.twist * .4], [Z, -model.sway * .4]));
    set('neck', rotate([Y, head.turn * .45 - now.twist * .4], [X, head.tilt * .4])); set('head', rotate([Y, head.turn * .55 - now.twist * .5], [X, head.tilt * .6]));
    for (const [tag, key, side] of [['l', 'L', 1], ['r', 'R', -1]]) {
      const drop = drops[tag], raise = drop.clone().invert(), step = now[`step${key}`] ?? 0;
      set(`arm_${tag}`, rotate([X, -now[`arm${key}`]], [Z, side * now[`out${key}`]], [Y, side * now[`roll${key}`]]).multiply(drop));
      set(`fore_${tag}`, raise.clone().multiply(rotate([Y, side * now[`coil${key}`]], [X, -now[`bend${key}`]])).multiply(drop));
      set(`hand_${tag}`, raise.clone().multiply(rotate([X, -now[`wrist${key}`] * .5], [Z, -side * now[`wrist${key}`] * .4])).multiply(drop));
      set(`thigh_${tag}`, rotate([X, -model.pelvis], [Z, side * now.splay + step], [X, -now[`crouch${key}`]])); set(`shin_${tag}`, rotate([X, now[`knee${key}`]]));
      set(`foot_${tag}`, rotate([X, now[`crouch${key}`] - now[`knee${key}`] + model.point], [Z, -side * now.splay - step]));
    }
  }

  function swing(bone, from, to, weight) {
    delta.setFromUnitVectors(from.normalize(), to.normalize());
    bone.getWorldQuaternion(own); bone.parent.getWorldQuaternion(above).invert();
    bone.quaternion.slerp(delta.multiply(own).premultiply(above), weight); bone.updateMatrixWorld(true);
  }
  function reachFor(model, tag, target, weight, point, face) {
    const upper = model.bones[`arm_${tag}`], fore = model.bones[`fore_${tag}`], hand = model.bones[`hand_${tag}`];
    upper.getWorldPosition(shoulder); fore.getWorldPosition(elbow); hand.getWorldPosition(wrist);
    const a = shoulder.distanceTo(elbow), b = elbow.distanceTo(wrist), span = clamp(shoulder.distanceTo(target), Math.abs(a - b) + .02, a + b - .004);
    goal.copy(target).sub(shoulder).setLength(span);
    const lift = (a * a + span * span - b * b) / (2 * span), away = Math.sqrt(Math.max(0, a * a - lift * lift)), along = one.copy(goal).normalize();
    two.copy(elbow).sub(shoulder); two.addScaledVector(along, -two.dot(along)); if (two.lengthSq() < 1e-5) two.set(0, -1, 0).addScaledVector(along, along.y); two.normalize();
    const joint = axis.copy(along).multiplyScalar(lift).addScaledVector(two, away).clone(), end = goal.clone();
    swing(upper, elbow.clone().sub(shoulder), joint.clone(), weight);
    fore.getWorldPosition(elbow); hand.getWorldPosition(wrist);
    swing(fore, wrist.clone().sub(elbow), shoulder.clone().add(end).sub(elbow), weight);
    const q = facing(point, face); hand.parent.getWorldQuaternion(above).invert();
    hand.quaternion.slerp(q.multiply(model.palm[tag]).premultiply(above), weight * .9); hand.updateMatrixWorld(true);
  }
  function facing(point, face) {
    const ahead = point.clone().normalize(), palm = face.clone().addScaledVector(ahead, -face.dot(ahead)).normalize();
    return new THREE.Quaternion().setFromRotationMatrix(frame.makeBasis(new THREE.Vector3().crossVectors(palm, ahead), palm, ahead));
  }
  function palmFrames(model) {
    const upright = model.root.getWorldQuaternion(new THREE.Quaternion()).invert(), palms = {};
    for (const [tag, side] of [['l', 1], ['r', -1]]) palms[tag] = facing(new THREE.Vector3(side, -1, 0), new THREE.Vector3(-side, -1, 0)).invert().multiply(upright.clone().multiply(model.bones[`hand_${tag}`].getWorldQuaternion(new THREE.Quaternion())));
    return palms;
  }

  function makeTag(name) {
    const c = document.createElement('canvas'); c.width = 320; c.height = 64;
    const g = c.getContext('2d'); g.font = '700 36px Sora, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 8; g.strokeStyle = 'rgba(0,0,0,.75)'; g.strokeText(name, 160, 32); g.fillStyle = '#fff'; g.fillText(name, 160, 32);
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
    const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false })); tag.scale.set(1.5, .3, 1); tag.position.y = 2.1;
    return tag;
  }

  function makeSpeech(text) {
    const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 384; c.height = 112;
    g.font = '700 42px Sora, sans-serif'; const width = Math.min(372, g.measureText(text).width + 48), left = (384 - width) / 2;
    g.fillStyle = '#111217'; g.fillRect(left - 5, 0, width + 10, 84); g.fillRect(180, 80, 24, 24); g.fillStyle = '#fff'; g.fillRect(left, 5, width, 74); g.fillRect(185, 76, 14, 20);
    g.fillStyle = '#15161c'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 192, 43);
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
    const speech = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false, toneMapped: false })); speech.renderOrder = 8;
    return speech;
  }

  return function add({ id, name, jersey, shorts, ghost, dress }) {
    const seed = Math.abs(id * 7 + 3), look = { jersey, shorts, skin: SKINS[seed % 5], hair: HAIRS[(seed * 3) % 5], cap: shorts, style: Object.keys(STYLES)[seed % 3] };
    if (dress) Object.assign(look, dress, { cap: dress.trim });
    const model = build(look), holder = new THREE.Group(), tilt = new THREE.Group(), now = { ...POSES.stand }, target = { ...NEUTRAL }, hidden = [], head = { turn: 0, tilt: 0 };
    model.palm = palmFrames(model); model.sway = model.point = model.swivel = model.pelvis = 0;
    tilt.add(model.root); holder.add(tilt); scene.add(holder);
    if (ghost) model.root.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.colorWrite = false; o.material.depthWrite = false; hidden.push(o.material); } });
    const tag = ghost ? null : makeTag(name); if (tag) holder.add(tag);
    let speech = null, speechLeft = 0;
    function hush() { if (!speech) return; holder.remove(speech); speech.material.map.dispose(); speech.material.dispose(); speech = null; }
    let stride = 0, heading = null, time = seed, fallen = 0, landing = 0, flying = false, rising = 0, push = 0, bank = 0, lastAhead = 0, lastSide = 0, dance = null, dancing = 0;
    const spot = new THREE.Vector3(), point = new THREE.Vector3(), face = new THREE.Vector3(), blendPoses = (first, second, k) => { for (const key of KEYS) target[key] = first[key] + (second[key] - first[key]) * k; };

    function choosePose(state, airborne) {
      if (state.emote) { dance = EMOTES[state.emote.kind].move(state.emote.time); const shape = pose(dance.pose); return blendPoses(shape, shape, 0); }
      if (state.diving && state.move?.kind !== 'dive') return blendPoses(POSES.slide, POSES.slide, 0);
      if (state.move) {
        const { family, first, second, blend } = frameOf(state.move.kind, state.move.time), pick = part => POSES[family][part] ?? (airborne ? POSES.float : POSES.ready);
        return blendPoses(pick(first), pick(second), blend);
      }
      if (rising > 0) return blendPoses(POSES.ready, POSES.getUp, Math.sin(Math.min(1, rising / .5) * Math.PI * .5));
      if (state.mood === 'serve') return blendPoses(POSES.hold, POSES.serve.offer, state.charging ? .35 : 0);
      if (state.mood === 'cheer') { const beat = Math.sin(time * 8.5 + seed); return blendPoses(POSES.cheerDown, POSES.cheerUp, .5 + .5 * beat); }
      if (state.mood === 'sad') return blendPoses(POSES.sad, POSES.sad, 0);
      if (state.blocking) return blendPoses(POSES.block.wall, POSES.block.wall, 0);
      if (airborne) return blendPoses(POSES.float, POSES.spike.rise, state.rising ? 1 : 0);
      return blendPoses(state.mood === 'play' ? POSES.ready : POSES.stand, POSES.stand, 0);
    }
    function watch(state, dt, lean) {
      let wantedTurn = 0, wantedTilt = -lean * .6;
      if (state.emote) { wantedTurn = dance.turn; wantedTilt += dance.nod; }
      else if (state.ball && state.mood !== 'sad') {
        const dx = state.ball.x - state.x, dz = state.ball.z - state.z, dy = state.ball.y - state.y - HEAD.height, side = wrapAngle(Math.atan2(dx, dz) - heading) / RAD;
        if (Math.abs(side) < 130) { wantedTurn = clamp(side, -HEAD.turn, HEAD.turn); wantedTilt = clamp(-Math.atan2(dy, Math.max(.35, Math.hypot(dx, dz))) / RAD, -HEAD.up, HEAD.down) - lean * .8; }
      } else if (state.mood === 'sad') wantedTilt = 20;
      const ease = 1 - Math.exp(-dt * 11); head.turn += (wantedTurn - head.turn) * ease; head.tilt += (clamp(wantedTilt, state.emote ? HEAD.dance : HEAD.back, 45) - head.tilt) * ease;
    }
    function stepIn(state) {
      if (!state.move?.point) return;
      const { kind, time: at, point: ball } = state.move, grip = GRIP[frameOf(kind, at).family], weight = stepOf(at);
      if (weight < .01) return;
      const sin = Math.sin(heading), cos = Math.cos(heading), loose = state.y > .05 || fallen > .3; let worst = 0;
      for (const [tag, side] of [['l', 1], ['r', -1]]) {
        const hold = grip.both ?? (tag === 'r' ? grip.right : null); if (!hold) continue;
        spot.set(side * hold.side * cos + hold.ahead * sin, hold.up, -side * hold.side * sin + hold.ahead * cos).add(ball).sub(model.bones[`arm_${tag}`].getWorldPosition(shoulder));
        const lack = spot.length() - ARM; if (lack > worst) { worst = lack; point.copy(spot).setLength(lack); }
      }
      if (!worst) return;
      point.y = clamp(point.y, loose ? -.35 : -.03, loose ? .5 : .1); holder.position.addScaledVector(point, weight * Math.min(1, STEP / worst)); holder.updateMatrixWorld(true);
    }
    function holdBall(state) {
      if (!state.move?.point) return;
      const { kind, time: at, point: ball } = state.move, { family } = frameOf(kind, at), grip = GRIP[family], weight = holdOf(at);
      if (weight < .01) return;
      const sin = Math.sin(heading), cos = Math.cos(heading), place = (out, side, up, ahead) => out.set(side * cos + ahead * sin, up, -side * sin + ahead * cos);
      model.root.updateMatrixWorld(true);
      for (const [tag, side] of [['l', 1], ['r', -1]]) {
        const hold = grip.both ?? (tag === 'r' ? grip.right : null); if (!hold) continue;
        place(spot, side * hold.side, hold.up, hold.ahead).add(ball);
        place(point, side * hold.point[0], hold.point[1], hold.point[2]); place(face, -side * hold.face[0], hold.face[1], -hold.face[2]);
        reachFor(model, tag, spot, weight, point, face);
      }
    }
    return {
      holder,
      say(text) { hush(); speech = makeSpeech(text); speechLeft = SPEECH; holder.add(speech); },
      reveal(on) { for (const material of hidden) material.colorWrite = material.depthWrite = on; },
      update(dt, state) {
        time += dt;
        holder.position.set(state.x, state.y, state.z);
        holder.visible = ghost || (state.away ?? 6) > .55;
        if (tag) { tag.visible = (state.away ?? 6) > 2; const size = Math.max(.8, (state.away ?? 6) / 6.5); tag.scale.set(1.5 * size, .3 * size, 1); tag.position.y = 1.98 + size * .15; }
        if (speech) { if ((speechLeft -= dt) <= 0) hush(); else { const size = clamp((state.away ?? 6) / 6, .8, 2.4); speech.scale.set(1.7 * size, .5 * size, 1); speech.position.y = 2.1 + size * .5; } }
        const speed = Math.hypot(state.vx, state.vz), airborne = state.y > .05;
        if (heading === null) heading = state.facing;
        let wanted = state.facing;
        if (state.diving && speed > .5) wanted = Math.atan2(state.vx, state.vz);
        else if (state.mood === 'play' && state.ball) { const bearing = wrapAngle(Math.atan2(state.ball.x - state.x, state.ball.z - state.z) - state.facing), near = Math.hypot(state.ball.x - state.x, state.ball.z - state.z); wanted += clamp(bearing, -1.05, 1.05) * clamp(near - .6, 0, 1) * (airborne ? .3 : .8); }
        heading = wrapAngle(heading + wrapAngle(wanted - heading) * Math.min(1, dt * (state.diving ? 22 : 8))); holder.rotation.y = heading;
        const ahead = state.vx * Math.sin(heading) + state.vz * Math.cos(heading), aside = state.vx * Math.cos(heading) - state.vz * Math.sin(heading);
        const ease = 1 - Math.exp(-dt * 7); push += (clamp((ahead - lastAhead) / Math.max(dt, .004), -22, 22) - push) * ease; bank += (clamp((aside - lastSide) / Math.max(dt, .004), -22, 22) - bank) * ease; lastAhead = ahead; lastSide = aside;
        if (flying && !airborne) landing = 1;
        flying = airborne; landing = Math.max(0, landing - dt * 3.4);
        const wasDown = fallen > .5; fallen += ((state.diving ? 1 : 0) - fallen) * Math.min(1, dt * (state.diving ? 12 : 7));
        if (wasDown && fallen <= .5) rising = .5; rising = state.diving ? 0 : Math.max(0, rising - dt);
        choosePose(state, airborne);
        dancing += ((state.emote ? 1 : 0) - dancing) * (1 - Math.exp(-dt * 12));
        const rate = 1 - Math.exp(-dt * (state.move ? 34 : state.emote ? 11 + dancing * 23 : 11));
        for (const key of KEYS) now[key] += (target[key] - now[key]) * rate;
        const shown = { ...now, stepL: 0, stepR: 0 }, breath = Math.sin(time * 2.1), running = Math.min(1, speed / 3.6), grounded = !airborne && fallen < .3;
        shown.lean += breath * .8; shown.armL += breath * 1.2; shown.armR += breath * 1.2;
        model.sway = 0;
        if (grounded) {
          const settle = Math.sin(landing * Math.PI) * landing; shown.crouchL += settle * 30; shown.crouchR += settle * 26; shown.kneeL += settle * 52; shown.kneeR += settle * 48; shown.lean += settle * 14;
          if (state.mood === 'play' && running < .1 && !state.move && !state.emote) { const shift = Math.sin(time * 3.1 + seed); model.sway = shift * 1.6; shown.kneeL += shift * 5; shown.crouchL += shift * 3; shown.kneeR -= shift * 5; shown.crouchR -= shift * 3; }
        }
        stride += speed * dt * (2.5 + 1.1 / (1 + speed * .4));
        if (running > .04 && grounded) {
          const total = speed || 1, forward = ahead / total * running, sideways = aside / total * running, swingNow = Math.sin(stride), liftL = Math.max(0, Math.cos(stride)) * running, liftR = Math.max(0, -Math.cos(stride)) * running, low = state.move ? .55 : 1;
          shown.crouchL += swingNow * 42 * forward * low + liftL * 16 - running * 14 * low; shown.crouchR += -swingNow * 42 * forward * low + liftR * 16 - running * 14 * low;
          shown.kneeL = Math.max(6, shown.kneeL + liftL * 58 - running * 26 * low); shown.kneeR = Math.max(6, shown.kneeR + liftR * 58 - running * 26 * low);
          shown.stepL = swingNow * 17 * sideways; shown.stepR = -swingNow * 17 * sideways; model.sway = -Math.cos(stride) * 3.2 * running;
          shown.drop -= Math.abs(Math.cos(stride)) * .035 * running;
          if (!state.move) { shown.twist -= swingNow * 13 * forward; shown.armL += -swingNow * 40 * forward - running * 14; shown.armR += swingNow * 40 * forward - running * 14; shown.bendL += running * 16; shown.bendR += running * 16; }
        }
        const sideways = dance ? dance.shift * dancing : 0; model.swivel = (dance?.swivel ?? 0) * dancing; model.pelvis = (dance?.pelvis ?? 0) * dancing; holder.rotation.y = heading + (dance?.spin ?? 0) * RAD * dancing;
        if (dance) { model.sway += dance.sway * dancing; shown.stepL += dance.stepL * dancing; shown.stepR += dance.stepR * dancing; }
        tilt.rotation.set(fallen * 1.42 + (grounded ? push * .0075 : 0), 0, grounded ? -bank * .0075 : 0); tilt.position.set(sideways, fallen * .2, -fallen * .75);
        model.point = airborne || fallen > .4 ? 36 : 0;
        watch(state, dt, shown.lean); if (fallen > .3) head.tilt = Math.max(-60, head.tilt - fallen * 30);
        apply(model, shown, head); holder.updateMatrixWorld(true); stepIn(state); holdBall(state);
      },
      remove() { hush(); scene.remove(holder); for (const m of [...model.painted.values(), ...hidden]) m.dispose(); }
    };
  };
}
