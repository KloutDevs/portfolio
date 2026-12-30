import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { copyOf } from './stage.js';
import { bake } from './road.js';

// The fall: rider thrown (the camera), bike tumbling, the hit vehicle shoved, debris, sparks and smoke.
// Everything here is measured against the road, which stops scrolling on impact.
export function makeCrash(scene, camera, assets, traffic, TRAFFIC) {
  const GRAVITY = 22, rand = (a, b) => a + Math.random() * (b - a), V = () => new THREE.Vector3();
  const root = new THREE.Group(); scene.add(root);
  function dot() { const d = document.createElement('canvas'); d.width = d.height = 32; const x = d.getContext('2d'), f = x.createRadialGradient(16, 16, 1, 16, 16, 15); f.addColorStop(0, '#fff'); f.addColorStop(.35, 'rgba(255,220,160,.9)'); f.addColorStop(1, 'rgba(255,160,60,0)'); x.fillStyle = f; x.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(d); }
  const bikeModel = bake(copyOf(assets.garage, 'moto'));
  const bike = new THREE.Group(), lean = new THREE.Group(), heading = new THREE.Group();
  bikeModel.position.set(4.3, -1.05, -3); heading.add(bikeModel); heading.rotation.y = Math.PI / 2; lean.add(heading); bike.add(lean); bike.scale.setScalar(.66); root.add(bike);

  const COUNT = 90, debris = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(.065).scale(1.5, .35, 1), new THREE.MeshStandardMaterial({ roughness: .3, metalness: .5 }), COUNT); debris.frustumCulled = false; debris.castShadow = true; root.add(debris);
  const bits = Array.from({ length: COUNT }, () => ({ p: V(), v: V(), r: V(), w: V(), s: 1 }));
  const SPARKS = 260, sparkAt = new Float32Array(SPARKS * 3), sparkGeometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(sparkAt, 3));
  const sparks = new THREE.Points(sparkGeometry, new THREE.PointsMaterial({ color: 0xffb245, size: .08, map: dot(), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false })); sparks.frustumCulled = false; root.add(sparks);
  const flying = Array.from({ length: SPARKS }, () => ({ v: V(), life: 0 })); let nextSpark = 0;
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), fade = g.createRadialGradient(64, 64, 4, 64, 64, 62); fade.addColorStop(0, 'rgba(120,112,106,.8)'); fade.addColorStop(1, 'rgba(120,112,106,0)'); g.fillStyle = fade; g.fillRect(0, 0, 128, 128);
  const smokeMap = new THREE.CanvasTexture(c);
  const puffs = Array.from({ length: 16 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeMap, transparent: true, depthWrite: false })); root.add(s); return s; });

  function emit(at, n, spread, forward) {
    for (let i = 0; i < n; i++) { const k = nextSpark++ % SPARKS, f = flying[k]; sparkAt.set([at.x, at.y, at.z], k * 3); f.v.set(rand(-spread, spread), rand(1, spread), rand(-spread, spread) - forward); f.life = rand(.2, .7); }
  }
  let t = 0, rider, wreck, victim, side, rest, onBounce;
  const eye = V(), euler = new THREE.Euler(0, 0, 0, 'YXZ'), look = new THREE.Matrix4(), goal = new THREE.Quaternion(), tilt = new THREE.Quaternion();
  root.visible = false;
  return {
    start(hit, x, speed, height, color, bounce) {
      t = 0; victim = hit; onBounce = bounce; rest = 0; root.visible = true;
      side = Math.sign(x - hit.o.position.x) || (x > 0 ? -1 : 1);
      const ghost = !!hit.ghost;
      const tall = hit.kind === 'truck', fast = Math.max(18, speed);
      rider = { p: new THREE.Vector3(x, height, 0), v: new THREE.Vector3(side * (tall ? 8 : 6), 4.5 + fast * .05, tall ? -7 : -fast * .62), spin: new THREE.Vector3(-5.6, -side * 1.6, -side * 4.2) };
      euler.copy(camera.rotation).reorder('YXZ');
      wreck = { p: new THREE.Vector3(x, .9, -1.6), v: new THREE.Vector3(-side * 2 + side * 3.5, 4.5, -fast * .5), spin: rand(5, 9) * side, yaw: rand(-4, 4), a: 0 };
      bike.position.copy(wreck.p); lean.rotation.set(0, 0, 0); heading.rotation.y = Math.PI / 2;
      Object.assign(hit, { v: ghost ? 0 : hit.v + fast * .22, yaw: 0, wy: side * rand(.7, 1.5), hop: 1.6 });
      if (ghost) { rider.v.set(side * 2, 6, -fast * .45); rider.spin.x = 6; }
      const palette = [color, color, 0x141418, 0xc9ced6, 0x9fc4dd, 0xb01822];
      const at = new THREE.Vector3(x, 1, ghost ? -1 : hit.o.position.z + hit.half);
      bits.forEach((b, i) => { b.p.copy(at).add(V().set(rand(-.6, .6), rand(-.4, .6), rand(-.3, .3))); b.v.set(rand(-7, 7), rand(2, 9), rand(-fast * .75, 3)); b.r.set(rand(0, 6), rand(0, 6), 0); b.w.set(rand(-12, 12), rand(-12, 12), rand(-12, 12)); b.s = rand(.4, 1.7); debris.setColorAt(i, new THREE.Color(palette[i % palette.length])); });
      debris.instanceColor.needsUpdate = true;
      flying.forEach(f => f.life = 0); emit(at, 150, 9, fast * .3);
      puffs.forEach((s, i) => { s.userData = { delay: i * .12, x: rand(-.8, .8), z: rand(-.5, .5) }; s.material.opacity = 0; });
    },
    stop() { root.visible = false; },
    get time() { return t; },
    get victim() { return victim; },
    update(real) {
      // a moment of slow motion on impact
      t += real; const dt = real * (t < .2 ? .45 : Math.min(1.25, .45 + (t - .2) * 4));
      // rider and camera
      rider.v.y -= GRAVITY * dt; rider.p.addScaledVector(rider.v, dt);
      if (rider.p.y < .42) {
        rider.p.y = .42;
        if (rider.v.y < -1.5) { onBounce(Math.min(1, -rider.v.y / 8)); rider.v.y *= -.32; rider.v.x *= .7; rider.v.z *= .7; rider.spin.multiplyScalar(.5); } else rider.v.y = 0;
        const flat = Math.hypot(rider.v.x, rider.v.z), slow = Math.max(0, flat - 13 * dt) / (flat || 1); rider.v.x *= slow; rider.v.z *= slow; rider.spin.multiplyScalar(Math.exp(-2.2 * dt));
        rest += dt;
      }
      if (Math.abs(rider.p.x) > 7.9) { rider.p.x = Math.sign(rider.p.x) * 7.9; rider.v.x *= -.4; }
      // never come to rest inside or right against the vehicle
      const clear = 3.1 - Math.abs(rider.p.x - victim.o.position.x);
      if (rest > 0 && clear > 0 && Math.abs(rider.p.z - victim.o.position.z) < victim.half + 1.5) rider.p.x += (Math.sign(rider.p.x - victim.o.position.x) || side) * Math.min(clear, 6 * dt);
      camera.position.copy(rider.p);
      euler.x += rider.spin.x * dt; euler.y += rider.spin.y * dt; euler.z += rider.spin.z * dt; camera.quaternion.setFromEuler(euler);
      // once down, the head turns towards what is left of the bike and stays tipped over
      const settle = Math.min(1, Math.max(0, rest - .05) * 3);
      if (settle > 0) {
        eye.copy(bike.position).lerp(victim.o.position, .35); eye.y = .9;
        look.lookAt(camera.position, eye, camera.up); goal.setFromRotationMatrix(look).multiply(tilt.setFromAxisAngle(V().set(0, 0, 1), side * .42));
        camera.quaternion.slerp(goal, settle);
      }
      // bike: tumbles, lands on its side and grinds to a stop
      wreck.v.y -= GRAVITY * dt; wreck.p.addScaledVector(wreck.v, dt); wreck.a += wreck.spin * dt;
      const down = wreck.p.y <= .42;
      if (down) {
        wreck.p.y = .42;
        if (wreck.v.y < -2) { onBounce(.6); wreck.v.y *= -.34; wreck.spin *= .6; emit(wreck.p, 40, 5, 0); } else wreck.v.y = 0;
        const flat = Math.hypot(wreck.v.x, wreck.v.z), slow = Math.max(0, flat - 9 * dt) / (flat || 1); wreck.v.x *= slow; wreck.v.z *= slow;
        if (flat > 2) emit(wreck.p, 5, 3, -wreck.v.z * .2);
        const flatSide = Math.round((wreck.a - Math.PI / 2) / Math.PI) * Math.PI + Math.PI / 2; wreck.a += (flatSide - wreck.a) * Math.min(1, dt * 6); wreck.spin *= Math.exp(-6 * dt); wreck.yaw *= Math.exp(-2 * dt);
      }
      if (Math.abs(wreck.p.x) > 7.8) { wreck.p.x = Math.sign(wreck.p.x) * 7.8; wreck.v.x *= -.5; emit(wreck.p, 20, 4, 0); }
      bike.position.copy(wreck.p); lean.rotation.z = wreck.a; bike.rotation.y += wreck.yaw * dt;
      // vehicles: the hit one is shoved, twists and brakes; the rest brake
      for (const o of traffic()) {
        o.v = Math.max(0, (o.v ?? TRAFFIC) - (o === victim ? 10 : 7) * dt); o.o.position.z -= o.v * dt;
        if (o === victim) { o.yaw += o.wy * dt; o.wy *= Math.exp(-2 * dt); o.hop -= GRAVITY * dt; o.o.position.y = Math.max(0, o.o.position.y + o.hop * dt); o.o.position.x = Math.max(-5.6, Math.min(5.6, o.o.position.x - side * o.v * .05 * dt)); o.o.rotation.y = Math.PI / 2 + o.yaw; }
      }
      const q = new THREE.Object3D();
      bits.forEach((b, i) => {
        b.v.y -= GRAVITY * dt; b.p.addScaledVector(b.v, dt);
        if (b.p.y < .06) { b.p.y = .06; b.v.y *= -.3; b.v.x *= .8; b.v.z *= .8; b.w.multiplyScalar(.6); }
        b.r.addScaledVector(b.w, dt); q.position.copy(b.p); q.rotation.set(b.r.x, b.r.y, b.r.z); q.scale.setScalar(b.s); q.updateMatrix(); debris.setMatrixAt(i, q.matrix);
      });
      debris.instanceMatrix.needsUpdate = true;
      flying.forEach((f, i) => {
        if ((f.life -= dt) <= 0) { sparkAt[i * 3 + 1] = -5; return; }
        f.v.y -= GRAVITY * dt; sparkAt[i * 3] += f.v.x * dt; sparkAt[i * 3 + 1] = Math.max(.05, sparkAt[i * 3 + 1] + f.v.y * dt); sparkAt[i * 3 + 2] += f.v.z * dt;
      });
      sparkGeometry.attributes.position.needsUpdate = true;
      for (const s of puffs) {
        const age = t - .2 - s.userData.delay; if (age < 0 || victim.ghost) continue;
        const k = age % 1.9; s.position.set(victim.o.position.x + s.userData.x, 1 + k * 1.3, victim.o.position.z + victim.half * .8 + s.userData.z); s.scale.setScalar(.7 + k * 1.7); s.material.opacity = .65 * Math.sin(Math.PI * k / 1.9);
      }
    }
  };
}
// vehicles keep their colours as vertex colours, so each one is three draw calls
const vehicleMaterials = {};
export function bakeVehicle(model) {
  vehicleMaterials.gloss ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .2, metalness: .5, envMapIntensity: 1.8 });
  vehicleMaterials.matte ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .7, metalness: .1 });
  vehicleMaterials.light ||= new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  const parts = { gloss: [], matte: [], light: [] }; model.position.set(0, 0, 0); model.updateMatrixWorld(true);
  model.traverse(m => {
    if (!m.isMesh) return;
    const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(), name = m.material.name;
    for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'normal') g.deleteAttribute(a);
    g.applyMatrix4(m.matrixWorld);
    const color = m.material.color, colors = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < colors.length; i += 3) colors.set([color.r, color.g, color.b], i);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    parts[/carlight|cartail|amber/.test(name) ? 'light' : /carpaint|glass|chrome|mirror/.test(name) ? 'gloss' : 'matte'].push(g);
  });
  const group = new THREE.Group();
  for (const [key, list] of Object.entries(parts)) if (list.length) { const m = new THREE.Mesh(mergeGeometries(list), vehicleMaterials[key]); m.castShadow = key !== 'light'; group.add(m); }
  return group;
}
