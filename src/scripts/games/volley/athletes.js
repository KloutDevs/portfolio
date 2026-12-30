import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

const RAD = Math.PI / 180, X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const KEYS = ['lean', 'twist', 'look', 'crouchL', 'crouchR', 'kneeL', 'kneeR', 'splay', 'armL', 'outL', 'rollL', 'bendL', 'wristL', 'armR', 'outR', 'rollR', 'bendR', 'wristR'];
const pose = (base, values) => ({ ...base, ...values });
const NEUTRAL = Object.fromEntries(KEYS.map(key => [key, 0]));
const POSES = {
  stand: pose(NEUTRAL, { lean: 4, crouchL: 6, crouchR: 6, kneeL: 12, kneeR: 12, splay: 5, armL: 8, armR: 8, outL: 10, outR: 10, bendL: 18, bendR: 18 }),
  ready: pose(NEUTRAL, { lean: 26, look: -18, crouchL: 44, crouchR: 40, kneeL: 66, kneeR: 62, splay: 12, armL: 42, armR: 42, outL: 14, outR: 14, bendL: 62, bendR: 62 }),
  bump: pose(NEUTRAL, { lean: 24, look: -14, crouchL: 52, crouchR: 44, kneeL: 78, kneeR: 72, splay: 12, armL: 66, armR: 66, outL: -19, outR: -19, rollL: -70, rollR: -70, bendL: 2, bendR: 2, wristL: 12, wristR: 12 }),
  bumpEnd: pose(NEUTRAL, { lean: 8, look: -22, crouchL: 18, crouchR: 14, kneeL: 30, kneeR: 26, splay: 10, armL: 96, armR: 96, outL: -18, outR: -18, rollL: -70, rollR: -70, wristL: 6, wristR: 6 }),
  set: pose(NEUTRAL, { lean: -4, look: -38, crouchL: 24, crouchR: 18, kneeL: 42, kneeR: 36, splay: 8, armL: 142, armR: 142, outL: 26, outR: 26, bendL: 78, bendR: 78, wristL: -42, wristR: -42 }),
  setEnd: pose(NEUTRAL, { lean: -2, look: -36, crouchL: 4, crouchR: 4, kneeL: 8, kneeR: 8, splay: 6, armL: 166, armR: 166, outL: 10, outR: 10, bendL: 14, bendR: 14, wristL: 18, wristR: 18 }),
  leap: pose(NEUTRAL, { lean: -14, twist: -34, look: -24, crouchL: 4, crouchR: -16, kneeL: 48, kneeR: 74, splay: 6, armL: 148, outL: 10, bendL: 16, armR: 128, outR: 58, bendR: 104, wristR: -28 }),
  smash: pose(NEUTRAL, { lean: 26, twist: 26, look: -10, crouchL: 26, crouchR: 22, kneeL: 34, kneeR: 40, splay: 5, armL: 40, outL: 18, bendL: 74, armR: 150, outR: 4, bendR: 8, wristR: 52 }),
  smashEnd: pose(NEUTRAL, { lean: 34, twist: 34, look: -14, crouchL: 30, crouchR: 24, kneeL: 30, kneeR: 36, splay: 6, armL: 10, outL: 30, bendL: 60, armR: 44, outR: -18, bendR: 26, wristR: 30 }),
  hold: pose(NEUTRAL, { lean: 6, twist: -8, look: -2, crouchL: 10, crouchR: 4, kneeL: 16, kneeR: 14, splay: 7, armL: 52, outL: 2, rollL: -80, bendL: 50, armR: 18, outR: 14, bendR: 40 }),
  serveBack: pose(NEUTRAL, { lean: -10, twist: -34, look: -26, crouchL: 8, crouchR: 2, kneeL: 12, kneeR: 18, splay: 8, armL: 138, outL: 6, bendL: 10, armR: 122, outR: 56, bendR: 100, wristR: -20 }),
  block: pose(NEUTRAL, { lean: 6, look: -18, crouchL: 4, crouchR: 4, kneeL: 20, kneeR: 20, splay: 5, armL: 170, armR: 170, outL: 6, outR: 6, bendL: 4, bendR: 4, wristL: 24, wristR: 24 }),
  dive: pose(NEUTRAL, { lean: -8, look: -40, crouchL: -8, crouchR: 6, kneeL: 16, kneeR: 34, splay: 9, armL: 164, armR: 164, outL: 6, outR: 6, bendL: 4, bendR: 4, wristL: 16, wristR: 16 }),
  tip: pose(NEUTRAL, { lean: 6, twist: 10, look: -26, crouchL: 10, crouchR: 4, kneeL: 40, kneeR: 58, splay: 6, armL: 62, outL: 20, bendL: 60, armR: 162, outR: 6, bendR: 22, wristR: 30 }),
  cheerUp: pose(NEUTRAL, { lean: -8, look: -16, crouchL: 6, crouchR: 6, kneeL: 14, kneeR: 14, splay: 9, armL: 158, armR: 158, outL: 30, outR: 30, bendL: 26, bendR: 26 }),
  cheerDown: pose(NEUTRAL, { lean: 6, look: -8, crouchL: 28, crouchR: 28, kneeL: 50, kneeR: 50, splay: 9, armL: 120, armR: 120, outL: 34, outR: 34, bendL: 92, bendR: 92 }),
  sad: pose(NEUTRAL, { lean: 20, look: 26, crouchL: 10, crouchR: 8, kneeL: 20, kneeR: 16, splay: 6, armL: 6, armR: 6, outL: 7, outR: 7, bendL: 12, bendR: 12 })
};
const ACTIONS = {
  bump: [[0, 'bump'], [.05, 'bumpEnd'], [.3, 'bumpEnd']], dig: [[0, 'bump'], [.05, 'bumpEnd'], [.34, 'bumpEnd']],
  finger: [[0, 'set'], [.04, 'setEnd'], [.3, 'setEnd']], set: [[0, 'set'], [.04, 'setEnd'], [.34, 'setEnd']],
  spike: [[0, 'smash'], [.12, 'smashEnd'], [.38, 'smashEnd']], block: [[0, 'block'], [.35, 'block']], tip: [[0, 'tip'], [.34, 'tip']], dive: [[0, 'dive'], [.2, 'dive']], serve: [[0, 'smash'], [.14, 'smashEnd'], [.42, 'smashEnd']]
};
const SKINS = [0xc68a62, 0x8f5a3c, 0xe3b08a, 0xa9714b, 0x6b4229], HAIRS = [0x2a1a12, 0x14100e, 0x6b4426, 0x9a6b32, 0x3a2418], STYLES = [['hair_short'], ['hair_tail'], ['hair_cap', 'hair_cap_under']];

export function makeAthletes(models, scene) {
  const source = models.getObjectByName('athlete'), spare = new THREE.Quaternion(), turn = new THREE.Quaternion();

  function build(look) {
    const root = cloneSkinned(source); root.position.set(0, 0, 0); root.updateMatrixWorld(true);
    const bones = {}, rest = {}, painted = new Map();
    root.traverse(o => {
      if (o.isBone) bones[o.name] = o;
      if (!o.isMesh) return;
      const mesh = o; mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
      const { name } = mesh.material, tint = { skin: look.skin, hair: look.hair, jersey: look.jersey, shorts: look.shorts, cap: look.cap }[name];
      if (tint === undefined) return;
      if (!painted.has(name)) { const m = mesh.material.clone(); m.color.set(tint); painted.set(name, m); }
      mesh.material = painted.get(name);
    });
    for (const styles of STYLES) for (const name of styles) { const part = root.getObjectByName(name); if (part) part.visible = styles === look.style; }
    const own = root.getWorldQuaternion(new THREE.Quaternion()).invert();
    for (const [name, bone] of Object.entries(bones)) {
      const world = own.clone().multiply(bone.getWorldQuaternion(new THREE.Quaternion())), parent = own.clone().multiply(bone.parent.getWorldQuaternion(new THREE.Quaternion()));
      rest[name] = { before: parent.invert(), after: world, position: bone.position.clone() };
    }
    return { root, bones, rest, painted };
  }
  const drops = { l: new THREE.Quaternion().setFromAxisAngle(Z, -45 * RAD), r: new THREE.Quaternion().setFromAxisAngle(Z, 45 * RAD) };

  function apply(model, now) {
    const { bones, rest } = model, set = (name, q) => bones[name].quaternion.copy(rest[name].before).multiply(q).multiply(rest[name].after);
    const rotate = (...steps) => { turn.identity(); for (const [axis, degrees] of steps) turn.multiply(spare.setFromAxisAngle(axis, degrees * RAD)); return turn; };
    const legL = .43 * (1 - Math.cos(now.crouchL * RAD)) + .415 * (1 - Math.cos((now.kneeL - now.crouchL) * RAD)), legR = .43 * (1 - Math.cos(now.crouchR * RAD)) + .415 * (1 - Math.cos((now.kneeR - now.crouchR) * RAD));
    bones.hips.position.copy(rest.hips.position); bones.hips.position.y -= Math.min(legL, legR);
    set('hips', rotate([Y, now.twist * .25]));
    set('spine', rotate([X, now.lean * .5], [Y, now.twist * .35]));
    set('chest', rotate([X, now.lean * .5], [Y, now.twist * .4]));
    set('neck', rotate([X, now.look * .4], [Y, -now.twist * .4])); set('head', rotate([X, now.look * .6], [Y, -now.twist * .5]));
    for (const [tag, key, side] of [['l', 'L', 1], ['r', 'R', -1]]) {
      const drop = drops[tag], raise = drop.clone().invert();
      set(`arm_${tag}`, rotate([X, -now[`arm${key}`]], [Z, side * now[`out${key}`]], [Y, side * now[`roll${key}`]]).multiply(drop));
      set(`fore_${tag}`, raise.clone().multiply(rotate([X, -now[`bend${key}`]])).multiply(drop));
      set(`hand_${tag}`, raise.clone().multiply(rotate([X, -now[`wrist${key}`] * .4], [Z, -side * now[`wrist${key}`] * .5])).multiply(drop));
      set(`thigh_${tag}`, rotate([Z, side * now.splay], [X, -now[`crouch${key}`]])); set(`shin_${tag}`, rotate([X, now[`knee${key}`]]));
      set(`foot_${tag}`, rotate([X, now[`crouch${key}`] - now[`knee${key}`] + (model.air ? 38 : 0)], [Z, -side * now.splay]));
    }
  }

  function makeTag(name) {
    const c = document.createElement('canvas'); c.width = 320; c.height = 64;
    const g = c.getContext('2d'); g.font = '700 36px Sora, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 8; g.strokeStyle = 'rgba(0,0,0,.75)'; g.strokeText(name, 160, 32); g.fillStyle = '#fff'; g.fillText(name, 160, 32);
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
    const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false })); tag.scale.set(1.5, .3, 1); tag.position.y = 2.1;
    return tag;
  }

  return function add({ id, name, jersey, shorts, ghost }) {
    const seed = Math.abs(id * 7 + 3), look = { jersey, shorts, skin: SKINS[seed % 5], hair: HAIRS[(seed * 3) % 5], cap: shorts, style: STYLES[seed % 3] };
    const model = build(look), holder = new THREE.Group(), tilt = new THREE.Group(), now = { ...POSES.stand }, hidden = [];
    tilt.add(model.root); holder.add(tilt); scene.add(holder);
    if (ghost) model.root.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.colorWrite = false; o.material.depthWrite = false; hidden.push(o.material); } });
    const tag = ghost ? null : makeTag(name); if (tag) holder.add(tag);
    let action = null, elapsed = 0, stride = 0, heading = 0, time = seed, fallen = 0;
    return {
      holder,
      reveal(on) { for (const material of hidden) material.colorWrite = material.depthWrite = on; },
      play(kind) { if (ACTIONS[kind]) { action = ACTIONS[kind]; elapsed = 0; } },
      update(dt, state) {
        time += dt; elapsed += dt;
        holder.position.set(state.x, state.y, state.z);
        holder.visible = ghost || (state.away ?? 6) > .55;
        if (tag) { tag.visible = (state.away ?? 6) > 2; const size = Math.max(.8, (state.away ?? 6) / 6.5); tag.scale.set(1.5 * size, .3 * size, 1); tag.position.y = 1.98 + size * .15; }
        const speed = Math.hypot(state.vx, state.vz), running = Math.min(1, speed / 4.5), airborne = state.y > .05, wanted = state.diving && speed > .5 ? Math.atan2(state.vx, state.vz) : state.facing + (speed > 1.2 && state.mood === 'play' && !state.near ? Math.atan2(Math.sin(Math.atan2(state.vx, state.vz) - state.facing), Math.cos(Math.atan2(state.vx, state.vz) - state.facing)) * .55 : 0);
        heading += Math.atan2(Math.sin(wanted - heading), Math.cos(wanted - heading)) * Math.min(1, dt * (state.diving ? 22 : 10)); holder.rotation.y = heading;
        fallen += ((state.diving ? 1 : 0) - fallen) * Math.min(1, dt * (state.diving ? 13 : 6)); tilt.rotation.x = fallen * 1.42; tilt.position.set(0, fallen * .2, -fallen * .75);
        if (action && elapsed > action.at(-1)[0]) action = null;
        let target;
        if (state.diving) target = POSES.dive;
        else if (action) target = POSES[action.findLast(([at]) => elapsed >= at)[1]];
        else if (state.mood === 'serve') target = state.charging ? POSES.serveBack : POSES.hold;
        else if (state.mood === 'cheer') target = Math.sin(time * 9) > 0 ? POSES.cheerUp : POSES.cheerDown;
        else if (state.mood === 'sad') target = POSES.sad;
        else if (airborne) target = state.blocking ? POSES.block : POSES.leap;
        else if (state.near === 'high') target = POSES.set;
        else if (state.near === 'low') target = POSES.bump;
        else target = state.mood === 'play' ? POSES.ready : POSES.stand;
        stride += speed * dt * 3.1;
        const swing = Math.sin(stride) * running, rate = Math.min(1, dt * (action ? 26 : 12)), breath = Math.sin(time * 2.1) * 1.4;
        for (const key of KEYS) now[key] += (target[key] - now[key]) * rate;
        const shown = { ...now, lean: now.lean + breath * .5 };
        if (running > .05 && !airborne && fallen < .3) {
          const lift = Math.cos(stride) * running;
          shown.crouchL += swing * 40 - running * 12; shown.crouchR -= swing * 40 + running * 12; shown.kneeL += Math.max(0, lift) * 62 - running * 26; shown.kneeR += Math.max(0, -lift) * 62 - running * 26; shown.kneeL = Math.max(shown.crouchL * .4, shown.kneeL, 4); shown.kneeR = Math.max(shown.crouchR * .4, shown.kneeR, 4);
          if (!action && !state.near) { shown.armL -= swing * 34; shown.armR += swing * 34; }
        }
        model.air = airborne || fallen > .4; apply(model, shown);
      },
      remove() { scene.remove(holder); for (const m of [...model.painted.values(), ...hidden]) m.dispose(); }
    };
  };
}
