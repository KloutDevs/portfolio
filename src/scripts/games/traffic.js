import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { copyOf, recolor } from './stage.js';
import { bakeVehicle } from './crash.js';

// Traffic that behaves: it follows, brakes, signals before changing lane, and its wheels turn.
// Wheels and lamps of every vehicle are two instanced draw calls plus one for the glow.
export function makeTraffic(scene, assets, LANES) {
  // half length, half width, wheels and lamp positions, in the vehicle's own space (it faces +x)
  const SPEC = {
    car: { half: 2.2, width: .92, r: .34, axles: [-1.35, 1.38], track: .81, rear: [-2.21, .82, .5], amber: [-2.21, .69, .56], front: [2.21, .62, .5], cruise: [15, 20] },
    suv: { half: 2.15, width: .96, r: .4, axles: [-1.35, 1.35], track: .86, rear: [-2.17, 1.0, .53], amber: [-2.17, .87, .58], front: [2.17, .8, .53], cruise: [14, 19] },
    pickup: { half: 2.55, width: .96, r: .42, axles: [-1.6, 1.7], track: .86, rear: [-2.57, .97, .53], amber: [-2.57, .84, .58], front: [2.57, .8, .53], cruise: [14, 19] },
    truck: { half: 3.2, width: 1.1, r: .5, axles: [-2.25, -1.25, 2.15], track: .96, rear: [-3.21, .93, .68], amber: [-3.21, .93, .94], front: [2.97, .98, .68], cruise: [11, 14] }
  };
  const colors = [0xd9a12b, 0x2557a7, 0xece7dc, 0xb01822, 0x2f7a55, 0x8b9099, 0x1c1d22];
  const models = Object.fromEntries(Object.keys(SPEC).map(kind => [kind, colors.map(c => { const o = copyOf(assets.games, kind); recolor(o, 'carpaint', c); return { color: c, mesh: bakeVehicle(o) }; })]));

  const wheelParts = []; { const w = copyOf(assets.games, 'wheel'); w.position.set(0, 0, 0); w.updateMatrixWorld(true);
    w.traverse(m => { if (!m.isMesh) return; const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'normal') g.deleteAttribute(a); g.applyMatrix4(m.matrixWorld);
      const c = m.material.color, list = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < list.length; i += 3) list.set([c.r, c.g, c.b], i); g.setAttribute('color', new THREE.BufferAttribute(list, 3)); wheelParts.push(g); }); }
  const instanced = (geometry, material, count) => { const m = new THREE.InstancedMesh(geometry, material, count); m.frustumCulled = false; m.count = 0; scene.add(m); return m; };
  const wheels = instanced(mergeGeometries(wheelParts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .42, metalness: .45, envMapIntensity: 1.3 }), 260);
  wheels.castShadow = true;
  const lamps = instanced(new THREE.BoxGeometry(.07, .14, .2), new THREE.MeshBasicMaterial({ toneMapped: false }), 240);
  const d = document.createElement('canvas'); d.width = d.height = 64; const g = d.getContext('2d'), f = g.createRadialGradient(32, 32, 2, 32, 32, 31); f.addColorStop(0, '#fff'); f.addColorStop(.25, 'rgba(255,255,255,.5)'); f.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = f; g.fillRect(0, 0, 64, 64);
  const glows = instanced(new THREE.PlaneGeometry(.75, .75), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(d), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), 240);
  for (const m of [lamps, glows]) m.setColorAt(0, new THREE.Color());

  const RED = new THREE.Color(0xff2014), AMBER = new THREE.Color(0xffa51a), pick = (a, b) => a + Math.random() * (b - a);
  const base = new THREE.Object3D(), part = new THREE.Object3D(), out = new THREE.Matrix4(); let clock = 0, wallCheck = 0;
  const lanesOf = t => t.change ? [t.lane, t.change.from] : [t.lane];
  const gapBetween = (a, b) => Math.abs(a.o.position.z - b.o.position.z) - a.half - b.half;
  const clear = (list, t, lane, room) => list.every(o => o === t || !lanesOf(o).includes(lane) || gapBetween(t, o) > room);
  // would moving or stopping here close all four lanes at once?
  const lanesBusy = (list, z, extra) => new Set([...list.filter(o => Math.abs(o.o.position.z - z) < 10).flatMap(lanesOf), ...extra]).size;

  return {
    SPEC,
    spawn(kind, lane, z, color) {
      const spec = SPEC[kind], model = models[kind][color ?? Math.random() * colors.length | 0], o = model.mesh.clone(), cruise = pick(...spec.cruise);
      o.rotation.y = Math.PI / 2; o.position.set(LANES[lane], 0, z); scene.add(o);
      return { kind, o, lane, half: spec.half, width: spec.width, color: model.color, v: cruise, cruise, brake: 0, braking: false, blink: 0, wait: 0, change: null, spin: Math.random() * 6 };
    },
    // decisions and movement along the lanes; the caller moves z with t.v
    think(list, dt, riderX) {
      clock += dt;
      for (const t of list) {
        const z = t.o.position.z; let leader = null;
        for (const o of list) if (o !== t && o.o.position.z < z && lanesOf(o).some(l => lanesOf(t).includes(l)) && (!leader || o.o.position.z > leader.o.position.z)) leader = o;
        const gap = leader ? gapBetween(t, leader) : 999, safe = 5 + t.v * .55;
        let goal = t.cruise;
        if (t.brake > 0) { t.brake -= dt; goal = 7; }
        if (gap < safe) goal = Math.min(goal, gap < 3 ? Math.max(0, leader.v - 4) : leader.v);
        t.braking = t.brake > 0 || t.v - goal > .7;
        t.v += goal < t.v ? -Math.min(t.v - goal, (gap < 3 ? 14 : 7) * dt) : Math.min(goal - t.v, 2.5 * dt);
        if (t.brake <= 0 && z < -55 && z > -170 && Math.random() < .045 * dt && lanesBusy(list, z, [t.lane]) < 3) t.brake = pick(1, 2.2);
        if (t.change) {
          const c = t.change; c.t = Math.min(1, c.t + dt / 1.3);
          const e = c.t * c.t * (3 - 2 * c.t), side = Math.sign(t.lane - c.from);
          t.o.position.x = LANES[c.from] + (LANES[t.lane] - LANES[c.from]) * e; t.o.rotation.y = Math.PI / 2 - side * Math.sin(Math.PI * c.t) * .1;
          if (c.t === 1) { t.change = null; t.blink = 0; t.o.rotation.y = Math.PI / 2; }
        } else if (t.blink) {
          if ((t.wait -= dt) > 0) continue;
          const lane = t.lane + t.blink;
          // never cut in right in front of the rider
          if (clear(list, t, lane, 6) && (z < -28 || Math.abs(LANES[lane] - riderX) > 2)) { t.change = { from: t.lane, t: 0 }; t.lane = lane; } else t.blink = 0;
        } else if (z < -45 && z > -190 && Math.random() < (leader && gap < safe + 6 ? 1.2 : .07) * dt) {
          const side = Math.random() < .5 ? -1 : 1, lane = [t.lane + side, t.lane - side].find(l => l >= 0 && l < 4 && clear(list, t, l, 9) && lanesBusy(list, z, [t.lane, l]) < 4);
          if (lane !== undefined) { t.blink = lane - t.lane; t.wait = 1.1; }
        }
      }
      // traffic drifts at different speeds: break up any wall before the rider reaches it
      if ((wallCheck -= dt) <= 0) {
        wallCheck = .25;
        for (const t of list) {
          const z = t.o.position.z; if (z > -45 || lanesBusy(list, z, []) < 4) continue;
          const near = list.filter(o => Math.abs(o.o.position.z - z) < 10).sort((a, b) => a.o.position.z - b.o.position.z);
          near[0].cruise = Math.min(24, near[0].cruise + 4); near[0].brake = 0; near.at(-1).brake = Math.max(near.at(-1).brake, .8);
        }
      }
    },
    // wheels turn and lamps light; also used while the crash plays
    draw(list, dt) {
      let nw = 0, nl = 0, ng = 0; const on = (clock * 2.6) % 1 < .55;
      for (const t of list) {
        const spec = SPEC[t.kind]; base.position.copy(t.o.position); base.rotation.copy(t.o.rotation); base.updateMatrix();
        // capped so the spokes are seen turning forwards instead of strobing
        t.spin += Math.min(t.v / spec.r, 13) * dt;
        for (const x of spec.axles) for (const side of [-1, 1]) {
          part.position.set(x, spec.r, side * spec.track); part.rotation.set(0, side < 0 ? Math.PI : 0, -side * t.spin); part.scale.setScalar(spec.r); part.updateMatrix();
          wheels.setMatrixAt(nw++, out.multiplyMatrices(base.matrix, part.matrix));
        }
        const light = (at, side, color, halo) => {
          part.position.set(at[0], at[1], side * at[2]); part.rotation.set(0, 0, 0); part.scale.setScalar(1); part.updateMatrix(); out.multiplyMatrices(base.matrix, part.matrix);
          lamps.setMatrixAt(nl, out); lamps.setColorAt(nl++, color);
          if (halo) { part.position.setFromMatrixPosition(out); part.position.z += .06; part.rotation.set(0, 0, 0); part.scale.setScalar(halo); part.updateMatrix(); glows.setMatrixAt(ng, part.matrix); glows.setColorAt(ng++, color); }
        };
        for (const side of [-1, 1]) {
          if (t.braking) light(spec.rear, side, RED, 1);
          // local +z is the vehicle's right hand side
          if (on && t.blink === side) { light(spec.amber, side, AMBER, 1.15); light(spec.front, side, AMBER, 0); }
        }
      }
      wheels.count = nw; lamps.count = nl; glows.count = ng;
      for (const m of [wheels, lamps, glows]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    }
  };
}
