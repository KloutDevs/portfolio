import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

const vec = (x, y, z) => new THREE.Vector3(x, y, z), UPPER = .29, FORE = .26;
const SHAPES = {
  rest: { r: [[.29, -.3, -.4], [-.3, .35, -1], [.55, .8, .2], .55, .1] },
  hidden: { r: [[.34, -.62, -.3], [-.2, .1, -1], [.55, .8, .2], .5, .1] },
  low: { r: [[.05, -.25, -.47], [-.12, -.12, -1], [.95, .28, 0], 1.25, 0] },
  lowEnd: { r: [[.05, -.13, -.5], [-.12, .16, -1], [.95, .28, 0], 1.25, 0] },
  high: { r: [[.14, .03, -.47], [-.34, 1, -.2], [.3, .15, 1], .38, .3] },
  highEnd: { r: [[.12, .12, -.52], [-.12, 1, -.5], [.15, .5, 1], .12, .22] },
  wind: { r: [[.27, .06, -.34], [.1, 1, .35], [.1, -.3, 1], .22, .16], l: [[.2, .0, -.5], [-.1, 1, -.55], [.4, .4, 1], .2, .12] },
  swing: { r: [[.07, .13, -.52], [-.05, .55, -1], [0, 1, .5], .1, .18], l: [[.24, -.22, -.4], [-.2, .4, -1], [.6, .8, .2], .6, .1] },
  swingEnd: { r: [[-.12, -.27, -.42], [-.45, -.6, -1], [.2, 1, -.4], .25, .1], l: [[.27, -.32, -.36], [-.2, .3, -1], [.6, .8, .2], .6, .1] },
  hold: { r: [[.25, -.22, -.44], [-.3, .4, -1], [.6, .7, .3], .4, .14], l: [[.165, -.43, -.46], [.02, .12, -1], [-.05, -1, -.1], .22, .2] },
  charge: { r: [[.27, .06, -.34], [.1, 1, .35], [.1, -.3, 1], .22, .16], l: [[.165, -.43, -.46], [.02, .12, -1], [-.05, -1, -.1], .22, .2] },
  block: { r: [[.17, .2, -.44], [-.06, 1, -.16], [.1, .1, 1], .06, .34] },
  dive: { r: [[.1, .02, -.54], [-.1, .1, -1], [.35, 1, .1], .12, .16] },
  joy: { r: [[.24, .06, -.42], [-.05, 1, -.1], [.9, .1, .4], 1.5, 0] }
};
const ACTIONS = {
  bump: [[0, 'low'], [.02, 'lowEnd'], [.26, 'lowEnd']], dig: [[0, 'low'], [.02, 'lowEnd'], [.26, 'lowEnd']],
  finger: [[0, 'high'], [.02, 'highEnd'], [.24, 'highEnd']], set: [[0, 'high'], [.02, 'highEnd'], [.28, 'highEnd']],
  spike: [[0, 'swing'], [.11, 'swingEnd'], [.34, 'swingEnd']], serve: [[0, 'swing'], [.13, 'swingEnd'], [.38, 'swingEnd']], block: [[0, 'block'], [.34, 'block']], dive: [[0, 'dive'], [.3, 'dive']], tip: [[0, 'highEnd'], [.08, 'high'], [.3, 'high']],
  miss: [[0, 'swing'], [.1, 'swingEnd'], [.24, 'swingEnd']]
};

export function makeArms(models, camera, tint) {
  const body = new THREE.Group(), basis = new THREE.Matrix4(), side = vec(0, 0, 0), lift = vec(0, 0, 0), back = vec(0, 0, 0);
  camera.add(body);
  const facing = (direction, up) => { back.copy(direction).normalize().negate(); side.crossVectors(up, back).normalize(); lift.crossVectors(back, side); return new THREE.Quaternion().setFromRotationMatrix(basis.makeBasis(side, lift, back)); };

  function build(tag, sign) {
    const root = cloneSkinned(models.getObjectByName(`view_arm_${tag}`)), bones = {}, rest = {};
    root.position.set(0, 0, 0); root.updateMatrixWorld(true);
    root.traverse(o => { if (o.isBone) bones[o.name.slice(5, -2)] = o; if (o.isMesh) { o.frustumCulled = false; o.castShadow = o.receiveShadow = false; if (o.material.name === 'jersey') { o.material = o.material.clone(); o.material.color.set(tint); } } });
    for (const [name, bone] of Object.entries(bones)) rest[name] = { before: bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert(), after: bone.getWorldQuaternion(new THREE.Quaternion()) };
    root.position.set(sign * .2, -.31, .04); body.add(root);
    const start = SHAPES.hidden.r;
    return { root, bones, rest, sign, spot: vec(sign * start[0][0], start[0][1], start[0][2]), direction: vec(...start[1]), up: vec(...start[2]), curl: .5, spread: .1 };
  }
  const arms = [build('r', 1), build('l', -1)];
  const set = (arm, name, q) => arm.bones[name].quaternion.copy(arm.rest[name].before).multiply(q).multiply(arm.rest[name].after);
  const axis = { x: vec(1, 0, 0), y: vec(0, 1, 0) }, spin = (a, angle) => new THREE.Quaternion().setFromAxisAngle(axis[a], angle);

  function solve(arm) {
    const reach = arm.spot.clone().sub(arm.root.position), length = Math.min(UPPER + FORE - .012, Math.max(.12, reach.length())); reach.setLength(length);
    const along = reach.clone().normalize(), bend = (UPPER ** 2 + length ** 2 - FORE ** 2) / (2 * UPPER * length), hint = vec(arm.sign * .75, -1, .1);
    hint.addScaledVector(along, -hint.dot(along)).normalize();
    const upper = along.clone().multiplyScalar(bend).addScaledVector(hint, Math.sqrt(Math.max(0, 1 - bend * bend))), fore = reach.clone().addScaledVector(upper, -UPPER).normalize();
    const q1 = facing(upper, vec(0, 1, .2)), q2 = facing(fore, arm.up), q3 = facing(arm.direction, arm.up);
    set(arm, 'upper', q1); set(arm, 'fore', q1.clone().invert().multiply(q2)); set(arm, 'hand', q2.clone().invert().multiply(q3));
    for (let i = 0; i < 4; i++) { const fan = arm.sign * (1.5 - i) * arm.spread * .32; set(arm, `finger${i}_a`, spin('y', fan).multiply(spin('x', -arm.curl * .85))); set(arm, `finger${i}_b`, spin('x', -arm.curl * 1.15)); }
    set(arm, 'thumb_a', spin('y', arm.sign * (arm.spread - arm.curl * .3)).multiply(spin('x', -arm.curl * .25))); set(arm, 'thumb_b', spin('y', -arm.sign * arm.curl * .4));
  }

  let action = null, elapsed = 0, step = 0;
  const local = vec(0, 0, 0), goal = vec(0, 0, 0);
  return {
    body,
    play(kind) { if (ACTIONS[kind]) { action = ACTIONS[kind]; elapsed = 0; } },
    update(dt, state) {
      elapsed += dt; step += state.speed * dt * 2.3;
      if (action && elapsed > action.at(-1)[0]) action = null;
      const shape = SHAPES[action ? action.findLast(([at]) => elapsed >= at)[1] : state.stance], rate = Math.min(1, dt * (action ? 30 : 13)), pace = Math.min(1, state.speed / 5);
      let pull = 0;
      if (state.ball && (state.stance === 'low' || state.stance === 'high')) { local.copy(state.ball); camera.worldToLocal(local); pull = Math.max(0, 1 - local.length() / 1.7) * .42; local.clampLength(0, .62); }
      for (const arm of arms) {
        const [spot, direction, up, curl, spread] = (arm.sign < 0 && shape.l) || shape.r;
        goal.set(arm.sign * spot[0], spot[1], spot[2]);
        if (pull) goal.lerp(vec(local.x + arm.sign * spot[0], local.y - (state.stance === 'low' ? .1 : .16), local.z), pull);
        goal.x += Math.sin(step) * .012 * pace; goal.y += Math.sin(step * 2 + (arm.sign > 0 ? 0 : .6)) * .016 * pace + Math.sin(performance.now() / 700) * .004;
        arm.spot.lerp(goal, rate); arm.direction.lerp(vec(arm.sign * direction[0], direction[1], direction[2]), rate); arm.up.lerp(vec(arm.sign * up[0], up[1], up[2]), rate);
        arm.curl += (curl - arm.curl) * rate; arm.spread += (spread - arm.spread) * rate;
        solve(arm);
      }
    }
  };
}
