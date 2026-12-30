import * as THREE from 'three';
import { copyOf, recolor } from './stage.js';
import { bake } from './road.js';
import { bakeVehicle } from './crash.js';

// Online ride, client side: the connection, the other riders on the road and the traffic the server sends.
export function onlineRide({ scene, assets, traffic, things, on }) {
  const SIZE = .55, PIVOT = 1.05; // model scale, and how far behind the centre the rear wheel touches the road
  const tints = [0xd9a12b, 0x2557a7, 0xece7dc, 0xb01822, 0x2f7a55, 0x7a3fb0, 0xe06a1f, 0x1f9bb0, 0xd6457a, 0x8b9099];
  const bikeModel = bake(copyOf(assets.garage, 'moto')), pilots = new Map(), riders = new Map(), cars = new Map();
  let socket, latest = null, since = 0, road;
  // turns a sender's clock into ours: the quickest packet seen is the reference, the slower ones were just late
  const clock = () => { let offset = Infinity, last = 0; return (stamp, now = performance.now()) => { if (stamp !== last) { last = stamp; offset = Math.min(offset + .4, now - stamp); } return Math.max(0, Math.min(.4, (now - stamp - offset) / 1000)); }; };
  // a shown position keeps moving at its own speed and only leans towards what the network says
  function follow(state, target, v, dt) {
    if (state.d === undefined || Math.abs(target - state.d) > 12) return (state.d = target);
    state.d += v * dt;
    return (state.d += (target - state.d) * Math.min(1, dt * 4));
  }

  function pilot(tint) {
    if (!pilots.has(tint)) { const o = copyOf(assets.games, 'racer'); recolor(o, 'suit', tint); recolor(o, 'helmet', tint); pilots.set(tint, bakeVehicle(o)); }
    return pilots.get(tint).clone();
  }
  function tag(name) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 56; const x = c.getContext('2d');
    x.font = '600 30px Sora, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 6; x.strokeStyle = 'rgba(0,0,0,.75)'; x.strokeText(name, 128, 28); x.fillStyle = '#fff'; x.fillText(name, 128, 28);
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, fog: false })); s.scale.set(2.3, .5, 1); s.position.y = 2.75; return s;
  }
  // root on the road, lean around the tyres, pitch around the rear wheel
  function build(id, name) {
    const root = new THREE.Group(), lean = new THREE.Group(), pitch = new THREE.Group(), body = new THREE.Group(), turn = new THREE.Group();
    turn.rotation.y = Math.PI / 2; const bike = bikeModel.clone(); bike.position.set(4.3, 0, -3); const holder = new THREE.Group(); holder.add(bike);
    turn.add(holder, pilot(tints[id % tints.length])); body.add(turn); body.scale.setScalar(SIZE); body.position.z = -PIVOT; pitch.add(body); pitch.position.z = PIVOT; lean.add(pitch); root.add(lean, tag(name)); scene.add(root);
    return { root, lean, pitch };
  }
  function clearCars() { for (const t of cars.values()) { scene.remove(t.o); const i = things.indexOf(t); if (i >= 0) things.splice(i, 1); } cars.clear(); }
  function leave() {
    if (socket) { socket.onclose = null; socket.close(); socket = null; }
    for (const r of riders.values()) scene.remove(r.model.root);
    riders.clear(); clearCars(); latest = null;
  }
  return {
    get active() { return !!socket; },
    get count() { return latest?.count ?? 1; },
    available: location.protocol.startsWith('http'),
    join(name) {
      leave();
      socket = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
      road = clock();
      socket.onopen = () => socket.send(JSON.stringify({ t: 'join', name }));
      socket.onclose = () => { leave(); on.lost(); };
      socket.onmessage = e => {
        const m = JSON.parse(e.data);
        if (m.t === 'world') latest = m;
        else if (m.t === 'spawn') { clearCars(); latest = null; on.spawn(m.x, m.d); }
        else if (m.t === 'full') { socket.onclose = null; leave(); on.full(m.max); }
        else if (m.t === 'bump') on.bump(m.side, m.push);
        else if (m.t === 'hit') on.hit(riders.get(m.id)?.model.root, m.name);
      };
    },
    leave,
    again() { socket?.send('{"t":"spawn"}'); },
    down() { socket?.send('{"t":"down"}'); },
    send(dt, me) { since += dt; if (since < .032 || socket?.readyState !== 1) return; since = 0; socket.send(JSON.stringify({ t: 'state', ts: Math.round(performance.now()), ...me })); },
    // move everyone to where they should be by now; `victim` is left alone while the crash shoves it
    sync(meters, dt, victim) {
      if (!latest) return;
      const age = road(latest.time), ease = Math.min(1, dt * 10), seen = new Set();
      for (const [id, kind, color, x, d, v, braking, blink] of latest.cars) {
        seen.add(id);
        let t = cars.get(id);
        if (!t) { t = traffic.spawn(kind, 0, -(d - meters), color); t.o.position.x = x; t.net = {}; cars.set(id, t); things.push(t); }
        const z = -(follow(t.net, d + v * age, v, dt) - meters);
        t.v = v; t.braking = !!braking; t.blink = blink; t.lane = Math.max(0, Math.min(3, Math.round((x + 4.5) / 3)));
        if (t === victim) continue;
        const drift = x - t.o.position.x; t.o.position.x += drift * ease; t.o.position.z = z; t.o.rotation.y = Math.PI / 2 - Math.max(-.1, Math.min(.1, drift * .25));
      }
      for (const [id, t] of cars) if (!seen.has(id) && t !== victim) { scene.remove(t.o); const i = things.indexOf(t); if (i >= 0) things.splice(i, 1); cars.delete(id); }
      const here = new Set();
      for (const [id, name, x, d, v, lift, lean, alive, stamp] of latest.riders) {
        here.add(id);
        let r = riders.get(id);
        if (!r) { r = { model: build(id, name), x, z: -(d - meters), net: {}, age: clock(), lift: 0, lean: 0 }; riders.set(id, r); }
        r.x += (x - r.x) * ease; r.z = -(follow(r.net, alive ? d + v * r.age(stamp) : d, alive ? v : 0, dt) - meters); r.name = name; r.lift += (lift - r.lift) * ease; r.lean += (lean - r.lean) * ease;
        const { root, lean: roll, pitch } = r.model;
        root.position.set(r.x, 0, r.z); root.visible = r.z < 12 && r.z > -230;
        roll.rotation.z = alive ? -r.lean * .35 : -1.35; pitch.rotation.x = alive ? r.lift : 0;
      }
      for (const [id, r] of riders) if (!here.has(id)) { scene.remove(r.model.root); riders.delete(id); }
    },
    others: () => [...riders.values()].map(r => ({ name: r.name, x: +r.x.toFixed(2), z: +r.z.toFixed(1) })),
  };
}
