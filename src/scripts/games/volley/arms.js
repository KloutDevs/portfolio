import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { GRIP, frameOf, holdOf } from './moves.js';

const vec = (x, y, z) => new THREE.Vector3(x, y, z), UP = vec(0, 1, 0), UPPER = .29, FORE = .26, SHRUG = .24;
const SHAPES = {
  rest: { r: [[.27, -.31, -.38], [-.3, .4, -1], [.55, .8, .2], .6, .1] },
  gather: { r: [[.33, -.52, -.08], [.05, -.75, -.5], [.9, .1, .2], .5, .08] },
  float: { r: [[.3, -.16, -.4], [-.15, .7, -1], [.5, .5, .4], .5, .14] },
  hold: { r: [[.27, -.24, -.42], [-.3, .45, -1], [.6, .7, .3], .45, .14], l: [[.165, -.43, -.46], [.02, .12, -1], [-.05, -1, -.1], .22, .2] },
  offer: { r: [[.3, -.08, -.26], [.05, 1, -.1], [.2, -.1, 1], .35, .16], l: [[.13, -.02, -.52], [-.05, .5, -1], [-.05, -1, -.5], .16, .22] },
  joy: { r: [[.24, .06, -.42], [-.05, 1, -.1], [.9, .1, .4], 1.5, 0] },
  slide: { r: [[.11, .0, -.54], [-.1, .1, -1], [.35, 1, .1], .14, .16] },
  push: { r: [[.2, -.36, -.36], [-.05, -.5, -1], [.3, .8, -.4], .3, .16] },
  bump: {
    platform: { r: [[.05, -.33, -.45], [-.1, -.2, -1], [.92, .38, 0], 1.25, 0] }, load: { r: [[.05, -.37, -.44], [-.1, -.24, -1], [.92, .38, 0], 1.25, 0] },
    hit: { r: [[.05, -.28, -.48], [-.1, -.1, -1], [.92, .38, 0], 1.25, 0] }, lift: { r: [[.05, -.11, -.5], [-.1, .22, -1], [.92, .38, 0], 1.2, 0] }
  },
  finger: {
    raise: { r: [[.18, -.04, -.36], [-.3, 1, -.25], [.45, .15, 1], .5, .34] }, load: { r: [[.175, .0, -.3], [-.34, 1, -.05], [.45, .1, 1], .56, .4] },
    hit: { r: [[.165, .05, -.36], [-.36, 1, -.3], [.4, .2, 1], .42, .38] }, push: { r: [[.16, .17, -.47], [.05, .75, -.85], [.1, .9, .6], .1, .3] }
  },
  spike: {
    rise: { r: [[.29, .02, -.36], [.0, 1, -.15], [.1, -.1, 1], .3, .16], l: [[.2, .04, -.48], [-.1, 1, -.5], [.4, .4, 1], .22, .14] },
    cock: { r: [[.36, .1, -.1], [.15, 1, .55], [.1, -.45, 1], .28, .18], l: [[.13, .14, -.5], [-.05, 1, -.6], [.4, .5, 1], .15, .14] },
    whip: { r: [[.25, .2, -.2], [.05, .8, .5], [.0, -.4, 1], .2, .2], l: [[.22, -.1, -.42], [-.2, .5, -1], [.6, .8, .2], .5, .1] },
    hit: { r: [[.08, .2, -.46], [0, .8, -.75], [0, .75, .75], .1, .2], l: [[.24, -.24, -.36], [-.3, .3, -1], [.6, .8, .2], .7, .1] },
    snap: { r: [[-.02, -.08, -.53], [-.12, -.55, -1], [.08, 1, -.55], .2, .12], l: [[.27, -.34, -.3], [-.3, .2, -1], [.6, .8, .2], .7, .1] },
    wrap: { r: [[-.17, -.36, -.36], [-.55, -.7, -.7], [.3, .9, -.5], .4, .1], l: [[.29, -.36, -.3], [-.2, .2, -1], [.6, .8, .2], .65, .1] }
  },
  block: {
    squat: { r: [[.2, -.12, -.32], [-.05, 1, -.25], [.1, .25, 1], .3, .24] }, wall: { r: [[.15, .19, -.44], [-.06, 1, -.2], [.1, .2, 1], .06, .36] },
    hit: { r: [[.13, .2, -.5], [-.06, 1, -.4], [.05, .4, 1], .05, .38] }, press: { r: [[.13, .14, -.54], [-.06, .7, -.95], [.05, .9, .65], .1, .34] }
  }
};
SHAPES.serve = { ...SHAPES.spike, hold: SHAPES.hold, offer: SHAPES.offer };
SHAPES.tip = { ...SHAPES.spike, hit: { r: [[.08, .17, -.44], [0, 1, -.35], [0, .3, 1], .3, .3], l: SHAPES.spike.hit.l }, flick: { r: [[.06, .15, -.52], [0, .5, -1], [0, 1, .4], .14, .26], l: SHAPES.spike.hit.l } };
SHAPES.dive = { reach: SHAPES.slide, hit: { r: [[.07, -.06, -.54], [-.1, .05, -1], [.6, .8, 0], .7, .04] }, scoop: { r: [[.08, .06, -.54], [-.1, .4, -1], [.6, .8, 0], .6, .06] } };

export function makeArms(models, camera, tint) {
  const painted = {};
  const body = new THREE.Group(), basis = new THREE.Matrix4(), side = vec(0, 0, 0), lift = vec(0, 0, 0), back = vec(0, 0, 0);
  camera.add(body);
  const facing = (direction, up) => { back.copy(direction).normalize().negate(); side.crossVectors(up, back).normalize(); lift.crossVectors(back, side); return new THREE.Quaternion().setFromRotationMatrix(basis.makeBasis(side, lift, back)); };

  function build(tag, sign) {
    const root = cloneSkinned(models.getObjectByName(`view_arm_${tag}`)), bones = {}, rest = {};
    root.position.set(0, 0, 0); root.updateMatrixWorld(true);
    root.traverse(o => { if (o.isBone) bones[o.name.slice(5, -2)] = o; if (o.isMesh) { o.frustumCulled = false; o.castShadow = o.receiveShadow = false; if (o.material.name in tint) o.material = painted[o.material.name] ??= o.material.clone(); } });
    for (const [name, bone] of Object.entries(bones)) rest[name] = { before: bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert(), after: bone.getWorldQuaternion(new THREE.Quaternion()) };
    root.position.set(sign * .2, -.31, .04); body.add(root);
    const home = root.position.clone();
    const start = SHAPES.rest.r;
    return { root, home, bones, rest, sign, spot: vec(sign * start[0][0], start[0][1], start[0][2]), direction: vec(...start[1]), up: vec(...start[2]), curl: .5, spread: .1 };
  }
  const arms = [build('r', 1), build('l', -1)];
  const set = (arm, name, q) => arm.bones[name].quaternion.copy(arm.rest[name].before).multiply(q).multiply(arm.rest[name].after);
  const axis = { x: vec(1, 0, 0), y: vec(0, 1, 0) }, spin = (a, angle) => new THREE.Quaternion().setFromAxisAngle(axis[a], angle);

  function solve(arm) {
    const need = arm.spot.clone().sub(arm.home), short = Math.max(0, need.length() - UPPER - FORE + .02); arm.root.position.copy(arm.home).addScaledVector(need.normalize(), Math.min(short, SHRUG));
    const reach = arm.spot.clone().sub(arm.root.position), length = Math.min(UPPER + FORE - .012, Math.max(.12, reach.length())); reach.setLength(length);
    const along = reach.clone().normalize(), bend = (UPPER ** 2 + length ** 2 - FORE ** 2) / (2 * UPPER * length), hint = vec(arm.sign * .75, -1, .1);
    hint.addScaledVector(along, -hint.dot(along)).normalize();
    const upper = along.clone().multiplyScalar(bend).addScaledVector(hint, Math.sqrt(Math.max(0, 1 - bend * bend))), fore = reach.clone().addScaledVector(upper, -UPPER).normalize();
    const q1 = facing(upper, vec(0, 1, .2)), q2 = facing(fore, arm.up), q3 = facing(arm.direction, arm.up);
    set(arm, 'upper', q1); set(arm, 'fore', q1.clone().invert().multiply(q2)); set(arm, 'hand', q2.clone().invert().multiply(q3));
    for (let i = 0; i < 4; i++) { const fan = arm.sign * (1.5 - i) * arm.spread * .32; set(arm, `finger${i}_a`, spin('y', fan).multiply(spin('x', -arm.curl * .85))); set(arm, `finger${i}_b`, spin('x', -arm.curl * 1.15)); }
    set(arm, 'thumb_a', spin('y', arm.sign * (arm.spread - arm.curl * .3)).multiply(spin('x', -arm.curl * .25))); set(arm, 'thumb_b', spin('y', -arm.sign * arm.curl * .4));
  }

  let step = 0, clock = 0;
  const local = vec(0, 0, 0), goal = vec(0, 0, 0), direction = vec(0, 0, 0), up = vec(0, 0, 0), grip = vec(0, 0, 0), turn = new THREE.Quaternion();
  const paint = colors => { for (const [name, color] of Object.entries(colors)) if (color !== undefined) painted[name]?.color.set(color); };
  paint(tint);
  const partOf = (shape, sign) => (sign < 0 && shape.l) || shape.r;
  return {
    body, paint,
    update(dt, state) {
      clock += dt; step += state.speed * dt * 2.3;
      const { move } = state, stance = SHAPES[state.stance] ?? SHAPES.rest, pace = Math.min(1, state.speed / 5);
      let first = stance, second = stance, blend = 0, hold = null, weight = 0;
      if (move) {
        const frame = frameOf(move.kind, move.time), pick = part => SHAPES[frame.family][part] ?? SHAPES[part === 'gather' ? 'gather' : 'rest'];
        first = pick(frame.first); second = pick(frame.second); blend = frame.blend;
        if (move.point) { hold = GRIP[frame.family]; weight = holdOf(move.time); camera.worldToLocal(local.copy(move.point)); turn.copy(camera.getWorldQuaternion(turn)).invert(); }
      }
      const rate = 1 - Math.exp(-dt * (move ? 30 + weight * 60 : 11));
      for (const arm of arms) {
        const a = partOf(first, arm.sign), b = partOf(second, arm.sign), mixed = (part, axis) => a[part][axis] + (b[part][axis] - a[part][axis]) * blend;
        goal.set(arm.sign * mixed(0, 0), mixed(0, 1), mixed(0, 2)); direction.set(arm.sign * mixed(1, 0), mixed(1, 1), mixed(1, 2)).normalize(); up.set(arm.sign * mixed(2, 0), mixed(2, 1), mixed(2, 2)).normalize();
        goal.x += Math.sin(step) * .016 * pace; goal.y += Math.sin(step * 2 + (arm.sign > 0 ? 0 : .6)) * .02 * pace + Math.sin(clock * 1.5) * .005;
        const own = hold?.both ?? (arm.sign > 0 ? hold?.right : null);
        if (own && weight > 0) {
          grip.set(arm.sign * own.side, own.up, -own.ahead).applyAxisAngle(UP, state.yaw).applyQuaternion(turn).add(local); goal.lerp(grip, weight);
          grip.set(arm.sign * own.point[0], own.point[1], -own.point[2]).normalize().applyAxisAngle(UP, state.yaw).applyQuaternion(turn); direction.lerp(grip, weight * .85);
        }
        arm.spot.lerp(goal, rate); arm.direction.lerp(direction, rate); arm.up.lerp(up, rate);
        arm.curl += (a[3] + (b[3] - a[3]) * blend - arm.curl) * rate; arm.spread += (a[4] + (b[4] - a[4]) * blend - arm.spread) * rate;
        solve(arm);
      }
    }
  };
}
