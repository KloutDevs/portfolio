import * as THREE from 'three';
import { makeStage, shadows, copyOf, makeControls } from './stage.js';
import { roadWorld, bake } from './road.js';
import { makeCrash } from './crash.js';
import { makeTraffic } from './traffic.js';
import { onlineRide } from './online.js';
import SOUNDS from './sounds.js';

// First person motorbike through highway traffic.
export function rideGame(hud, assets) {
  const LANES = [-4.5, -1.5, 1.5, 4.5], FAR = 220, TRAFFIC = 16, TOP = 55, EYE = 2.1, RUSH = 1.35;
  const world = roadWorld(assets.renderer);
  const scene = makeStage(world.horizon, 70, 300), camera = new THREE.PerspectiveCamera(62, 1, .1, 800); scene.add(camera);
  scene.background = world.sky; scene.environment = world.environment; scene.environmentIntensity = .55; scene.add(world.root);
  // low side sun; only the vehicles cast shadows, in a tight box around the rider
  const [fill_, sun] = [scene.children.find(o => o.isHemisphereLight), scene.children.find(o => o.isDirectionalLight)];
  fill_.intensity = .75; sun.color.set(0xffd9a8); sun.intensity = 2.9; sun.position.set(-14, 12, -8); sun.target.position.set(0, 0, -26); scene.add(sun.target); sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 80 });
  // cockpit is fixed to the camera
  const cockpit = assets.games.getObjectByName('cockpit').clone(true); cockpit.traverse(m => { if (m.isMesh) { m.castShadow = m.receiveShadow = false; } }); camera.add(cockpit);
  const bars = cockpit.getObjectByName('bars');
  const lamp = new THREE.PointLight(0xfff1dc, 2.6, 5); lamp.position.set(0, .3, -.4); camera.add(lamp);
  const traffic = makeTraffic(scene, assets, LANES), vehicles = () => things.filter(t => t.kind !== 'mate');
  const mateModel = bake(copyOf(assets.games, 'mate'));
  const crash_ = makeCrash(scene, camera, assets, vehicles, TRAFFIC);
  const flash = document.createElement('div'); flash.className = 'flash';
  const vignette = document.createElement('div'); vignette.className = 'vignette';
  // TFT dashboard, painted only when a value changes
  const tft = document.createElement('canvas'); tft.width = 512; tft.height = 232; const ink = tft.getContext('2d'), tftMap = new THREE.CanvasTexture(tft); tftMap.colorSpace = THREE.SRGBColorSpace; tftMap.anisotropy = 8;
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(.44, .2), new THREE.MeshBasicMaterial({ map: tftMap, toneMapped: false })); panel.position.set(0, -.502, -1.357); panel.rotation.x = -.3; cockpit.add(panel);
  // top speed of each gear in m/s at the 11.500 rpm limit
  const RATIOS = [22, 30, 37.5, 44.5, 51, 57], LIMIT = 11500, IDLE = 1300; let shown = '', gear = 1, rpm = IDLE, cut = 0;
  function drivetrain(dt, throttle) {
    if (state === 'run') {
      if (rpm > (throttle ? 10400 : 8800) && gear < 6 && cut <= 0 && lift < .1) { gear++; cut = .16; }
      else if (rpm < (throttle ? 5200 : 3600) && gear > 1 && cut <= 0) { gear--; cut = .09; }
      if (speed < 4) gear = 1;
    } else if (state !== 'over') gear = 1;
    cut -= dt;
    const idle = IDLE + Math.sin(performance.now() / 90) * 60, wheels = speed / RATIOS[gear - 1] * LIMIT;
    let goal = state !== 'run' ? idle : throttle ? Math.max(4200, wheels + 600) : speed < 6 ? idle : Math.max(idle, wheels * .92); // under 6 m/s the clutch is in
    if (lift > .05 && controls.held.wheelie) goal += 1800;
    rpm += (Math.min(LIMIT, goal) - rpm) * Math.min(1, dt * (cut > 0 ? 7 : 14));
  }
  function dashboard(kmh, km) {
    const lit = Math.round(rpm / LIMIT * 28), revs = Math.round(rpm / 100) * 100, key = [Math.round(kmh), revs, gear, km, speed < .5].join();
    if (key === shown) return; shown = key;
    const back = ink.createLinearGradient(0, 0, 0, 232); back.addColorStop(0, '#131a26'); back.addColorStop(1, '#05070b'); ink.fillStyle = back; ink.fillRect(0, 0, 512, 232);
    for (let i = 0; i < 32; i++) { ink.fillStyle = i < Math.round(rpm / LIMIT * 32) ? (i > 27 ? '#ff453a' : i > 22 ? '#ffb63d' : '#7fd8ff') : '#232c3b'; ink.fillRect(16 + i * 15.1, 14, 11, 26); }
    ink.fillStyle = '#2b3649'; ink.fillRect(16, 52, 480, 2); ink.fillRect(128, 66, 2, 116); ink.fillRect(382, 66, 2, 116); ink.fillRect(16, 192, 480, 2);
    const text = (value, x, y, size, color, weight = 700, align = 'center') => { ink.textAlign = align; ink.fillStyle = color; ink.font = `${weight} ${size}px Sora, sans-serif`; ink.fillText(value, x, y); };
    ink.textBaseline = 'alphabetic';
    text(speed < .5 ? 'N' : gear, 70, 148, 82, '#ffb63d'); text('marcha', 70, 180, 22, '#9fb0c8', 600);
    text(Math.round(kmh), 256, 150, 104, '#fff'); text('km/h', 256, 180, 24, '#9fb0c8', 600);
    text(revs.toLocaleString('es'), 440, 132, 34, rpm > 10200 ? '#ff453a' : '#fff'); text('rpm', 440, 180, 22, '#9fb0c8', 600);
    text(`${km} km recorridos`, 256, 219, 22, '#9fb0c8', 600);
    tftMap.needsUpdate = true;
  }
  // grain for leather and fabric, weave for carbon; real clear coat only on the tank
  function grain(repeat, weave) {
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
    for (let j = 0; j < 128; j += weave ? 8 : 2) for (let i = 0; i < 128; i += weave ? 8 : 2) { const v = weave ? ((i + j) / 8 % 2 ? 150 : 95) + Math.random() * 20 : 90 + Math.random() * 110; x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(i, j, weave ? 8 : 2, weave ? 8 : 2); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); return t;
  }
  const leatherGrain = grain(2), fabricGrain = grain(3, true), made = new Map();
  cockpit.traverse(m => {
    if (!m.isMesh || m === panel) return;
    const name = m.material.name;
    if (!made.has(name)) {
      let material = m.material.clone();
      if (name === 'tankpaint' || name === 'stripe') material = new THREE.MeshPhysicalMaterial({ color: material.color, roughness: .32, metalness: .45, clearcoat: 1, clearcoatRoughness: .04, envMapIntensity: 2 });
      else if (name === 'windscreen') Object.assign(material, { transparent: true, opacity: .2, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 2.5 });
      else if (name === 'glove') Object.assign(material, { bumpMap: leatherGrain, bumpScale: 1.6, envMapIntensity: 1.4 });
      else if (name === 'jacket') Object.assign(material, { bumpMap: fabricGrain, bumpScale: 1.4 });
      else if (name === 'carbon') Object.assign(material, { map: fabricGrain, color: new THREE.Color(0x3a3d44), envMapIntensity: 1.8 });
      else material.envMapIntensity = 2;
      made.set(name, material);
    }
    m.material = made.get(name);
  });
  const sunGlint = new THREE.DirectionalLight(0xffe2bd, 1.1); sunGlint.position.set(-2, 1.5, -1); camera.add(sunGlint, sunGlint.target); sunGlint.target.position.set(0, -.6, -1.3);

  let things = [], x, speed, meters, points, mates, combo, comboLeft, state, edge, safe, steerSmooth, shake, pull = 0, told = false, behind = 1, lift = 0, liftV = 0, air = 0, pending = 0;
  const tilt = document.createElement('div'); tilt.className = 'tilt'; tilt.innerHTML = '<i></i>'; tilt.hidden = true;
  const top = document.createElement('div'); top.className = 'score';
  const msg = document.createElement('p'); msg.className = 'msg'; msg.setAttribute('role', 'status');
  const again = document.createElement('button'); again.className = 'again';
  const mute = document.createElement('button'); mute.className = 'mute';
  const help = document.createElement('p'); help.className = 'help'; help.textContent = 'Arriba o W para acelerar, abajo para frenar, izquierda y derecha para girar. Barra espaciadora para hacer wheelie: tócala seguido para mantener el equilibrio. Sobre 100 km/h sumas doble, y pasar rozando un auto da puntos extra.';
  help.style.top = '64px'; help.style.bottom = 'auto';
  // online: the server owns the traffic, this side owns the bike
  const lobby = document.createElement('div'); lobby.className = 'ride-lobby';
  const nick = document.createElement('input'); nick.maxLength = 14; nick.placeholder = 'Tu nombre'; nick.setAttribute('aria-label', 'Tu nombre');
  try { nick.value = localStorage.getItem('rideName') || ''; } catch {}
  const join = document.createElement('button'); join.textContent = 'Jugar en línea'; lobby.append(nick, join);
  const online = onlineRide({ scene, assets, traffic, things: { push: t => things.push(t), indexOf: t => things.indexOf(t), splice: (i, n) => things.splice(i, n) }, on: {
    spawn(at, d) { reset(); things.forEach(t => scene.remove(t.o)); things = []; x = at; meters = d; go(); lobby.hidden = true; },
    bump(side, push) { if (state !== 'run') return; x = Math.max(-5.6, Math.min(5.6, x + side * .7)); speed = Math.max(0, speed + push * 2.5); shake = .5; play('landing', .9, 1.1); },
    hit(other, name) { if (state !== 'run') return; const o = new THREE.Object3D(); o.position.set(other?.position.x ?? x, 0, Math.min(-1, other?.position.z ?? -1)); crash({ o, half: 1.2, kind: 'car', color: 0x2557a7, v: 0, rival: name }); },
    full(max) { msg.textContent = `La carretera está llena: ya hay ${max} jugadores.`; },
    lost() { reset(); msg.textContent = 'Se perdió la conexión. Puedes seguir en solitario.'; }
  } });
  lobby.hidden = !online.available;
  join.onclick = () => { try { localStorage.setItem('rideName', nick.value); } catch {} join.blur(); sound(); msg.textContent = 'Conectando…'; online.join(nick.value); };
  hud.append(vignette, tilt, flash, top, msg, again, lobby, mute, help);

  // recorded sounds: three engine loops blended by rpm, wind, and one-shots
  const LAYERS = [['engine_low', 2600, .75, 1.5], ['engine_mid', 5600, .7, 1.4], ['engine_high', 9000, .72, 1.3]];
  let audio, master, engine, wind, buffers, muted = false;
  // fold the tail of a loop over its start so it repeats without a click
  function seamless(buffer, seconds) {
    const fade = Math.floor(seconds * buffer.sampleRate), from = buffer.getChannelData(0), length = from.length - fade;
    const out = audio.createBuffer(1, length, buffer.sampleRate), to = out.getChannelData(0);
    to.set(from.subarray(0, length));
    for (let i = 0; i < fade; i++) { const k = i / fade * Math.PI / 2; to[i] = from[i] * Math.sin(k) + from[length + i] * Math.cos(k); }
    return out;
  }
  function voice(buffer) {
    const source = audio.createBufferSource(), level = audio.createGain(); source.buffer = buffer; source.loop = true; level.gain.value = 0;
    source.connect(level).connect(master); source.start(0, Math.random() * buffer.duration); return { source, level };
  }
  function sound() {
    if (audio) return void audio.resume().catch(() => {});
    audio = new AudioContext(); master = audio.createGain(); master.gain.value = muted ? 0 : 1; master.connect(audio.destination);
    const own = audio;
    Promise.all(Object.entries(SOUNDS).map(async ([name, data]) => [name, await own.decodeAudioData(await (await fetch(data)).arrayBuffer())])).then(all => {
      if (own.state === 'closed') return;
      buffers = Object.fromEntries(all);
      engine = LAYERS.map(([name]) => voice(seamless(buffers[name], 1.2))); wind = voice(seamless(buffers.wind, 1.5));
    }).catch(error => { if (own.state !== 'closed') throw error; }); // left the game while loading
  }
  function play(name, volume = 1, rate = 1) {
    if (!buffers || muted) return;
    const source = audio.createBufferSource(), level = audio.createGain(); source.buffer = buffers[name]; source.playbackRate.value = rate; level.gain.value = volume;
    source.connect(level).connect(master); source.start();
  }
  function hum(on, rush) {
    if (!engine) return;
    const t = audio.currentTime, at = Math.max(0, Math.min(2, rpm < 5600 ? (rpm - 2600) / 3000 : 1 + (rpm - 5600) / 3400));
    engine.forEach((v, i) => {
      const [, centre, lowest, highest] = LAYERS[i], share = Math.cos(Math.min(1, Math.abs(at - i)) * Math.PI / 2);
      v.source.playbackRate.setTargetAtTime(Math.max(lowest, Math.min(highest, rpm / centre)), t, .04);
      v.level.gain.setTargetAtTime(on ? share * (.22 + .2 * rpm / LIMIT) * (cut > 0 ? .35 : 1) : 0, t, .03);
    });
    wind.level.gain.setTargetAtTime(on ? rush * rush * .55 : 0, t, .1);
  }
  mute.textContent = 'Silenciar'; mute.onclick = () => { muted = !muted; if (master) master.gain.value = muted ? 0 : 1; mute.textContent = muted ? 'Activar sonido' : 'Silenciar'; mute.blur(); };

  const readBest = () => { try { return +localStorage.getItem('rideBest') || 0; } catch { return 0; } };
  let best = readBest();
  const total = () => Math.floor(points);
  function reset() {
    things.forEach(t => scene.remove(t.o)); things = []; crash_.stop(); cockpit.visible = true; flash.classList.remove('hit'); x = 1.5; speed = 0; meters = 0; points = 0; mates = 0; combo = 0; comboLeft = 0; steerSmooth = 0; shake = 0; safe = 2; state = 'ready'; lift = liftV = air = pending = 0; tilt.hidden = true;
    msg.textContent = 'Presiona Arrancar.'; again.textContent = 'Arrancar'; again.hidden = false; lobby.hidden = !online.available || online.active;
    edge = -35; if (!online.active) fill();
  }
  function go() { if (state === 'over') { if (crash_.time < .5) return; if (online.active) return online.again(); reset(); } state = 'run'; lobby.hidden = true; help.hidden = true; speed = Math.max(speed, 18); msg.textContent = ''; again.hidden = true; again.blur(); sound(); }
  again.onclick = () => { again.blur(); go(); };
  function add(kind, lane, z) {
    if (kind !== 'mate') return void things.push(traffic.spawn(kind, lane, z));
    const o = mateModel.clone(); o.position.set(LANES[lane], 1, z); scene.add(o); things.push({ kind, o, lane, v: TRAFFIC });
  }
  // the free lane moves at most one step per row, so there is always a way through
  function row(z) {
    safe = Math.max(0, Math.min(3, safe + Math.floor(Math.random() * 3) - 1));
    const free = [0, 1, 2, 3].filter(l => l !== safe).sort(() => Math.random() - .5), count = 1 + (Math.random() < Math.min(.75, .35 + meters / 4000) ? 1 : 0);
    free.slice(0, count).forEach(l => { const n = Math.random(); add(n < .36 ? 'car' : n < .6 ? 'suv' : n < .82 ? 'pickup' : 'truck', l, z); });
    if (Math.random() < .3) add('mate', safe, z);
  }
  function fill() { while (edge > -FAR + 30) { edge -= 26 + Math.random() * 10; row(edge); } }
  function step(dt) {
    const k = controls.held, steer = state === 'run' ? (k.right ? 1 : 0) - (k.left ? 1 : 0) : 0;
    steerSmooth += (steer - steerSmooth) * Math.min(1, dt * 8);
    if (state !== 'run') return;
    const change = k.down ? -24 : k.up ? 17 * (1 - speed / (TOP + 8)) : speed > 0 ? -4 : 0; speed += (cut > 0 && change > 0 ? 0 : change) * dt; pull += (change - pull) * Math.min(1, dt * 5);
    speed = Math.max(0, Math.min(TOP, speed));
    x = Math.max(-5.6, Math.min(5.6, x + steerSmooth * Math.min(1, speed / 7) * (6 + Math.min(speed, 40) * .14) * (lift > .15 ? .55 : 1) * dt));
    wheelie(dt, k); if (state !== 'run') return;
    if (online.active) return ride(dt);
    const d = speed * dt, rel = (speed - TRAFFIC) * dt * RUSH, fast = speed * 3.6 >= 100;
    meters += d; points += d * (fast ? 2 : 1);
    world.scroll(d * RUSH);
    edge = Math.max(-FAR - 40, edge + rel); fill();
    traffic.think(vehicles(), dt, x);
    if (speed < TRAFFIC - 3 && (behind -= dt) <= 0) {
      behind = .9 + Math.random() * 1.6;
      const lane = [0, 1, 2, 3].filter(l => Math.abs(LANES[l] - x) > 2.4 && vehicles().every(v => v.lane !== l || v.o.position.z < 22 || v.o.position.z > 52))[Math.random() * 3 | 0];
      if (lane !== undefined) add(['car', 'suv', 'pickup', 'truck'][Math.random() * 4 | 0], lane, 38);
    }
    encounters(dt);
  }
  // online the cars are moved by sync(); mates are still local
  let nextMate = 0;
  function ride(dt) {
    const d = speed * dt; meters += d; points += d * (speed * 3.6 >= 100 ? 2 : 1); world.scroll(d * RUSH);
    if ((nextMate -= d) <= 0) { nextMate = 90 + Math.random() * 90; add('mate', Math.random() * 4 | 0, -FAR + 40); }
    encounters(dt);
  }
  function encounters(dt) {
    const fast = speed * 3.6 >= 100;
    if ((comboLeft -= dt) <= 0) combo = 0;
    for (const t of [...things]) {
      const synced = online.active && t.kind !== 'mate', before = synced ? t.before ?? t.o.position.z : t.o.position.z; if (online.active && !synced) t.o.position.z += speed * dt; else if (!synced) t.o.position.z += (speed - t.v) * dt * RUSH; t.before = t.o.position.z; const z = t.o.position.z, dx = Math.abs(t.o.position.x - x);
      const drop = () => { scene.remove(t.o); things.splice(things.indexOf(t), 1); };
      if (t.kind === 'mate') { t.o.rotation.y += dt * 2.5; if (dx < 1.1 && Math.abs(z) < 1.8) { mates++; points += 150; play('points', .7); msg.textContent = 'Mate: +150'; comboLeft = Math.max(comboLeft, 1); drop(); continue; } }
      else {
        const { half, width } = t;
        if (dx < width + .32 && z > -half - 1.1 && z < half + .4) return crash(t);
        if (before < 0 && z >= 0 && dx < 2.3 && fast) { combo++; comboLeft = 3; const bonus = 100 * combo; points += bonus; msg.textContent = `Pasada rozando x${combo}: +${bonus}`; shake = .25; play('pass', .8, .92 + Math.random() * .2); if (dx < width + .7) play('horn', .55); }
      }
      if (!synced && (z > 60 || (z > 8 && (t.v ?? 0) <= speed) || z < -FAR - 80)) drop();
    }
    if (comboLeft <= 0 && lift < .15) msg.textContent = '';
  }
  // hold to lift the front wheel, tap to balance it: past the balance point the bike goes over
  const BALANCE = .85, FLIP = 1.12, MAX_WHEELIE = 160 / 3.6, NO_RETURN = 1;
  function wheelie(dt, k) {
    // works up to 160 km/h; it only stops lifting above that
    const pulling = k.wheelie && speed > 4 && speed < MAX_WHEELIE + .3, power = 1;
    // on one wheel the bike tops out at 160, even with the throttle wide open
    if (pulling && !k.down) speed = Math.min(MAX_WHEELIE, speed + 3 * dt);
    if (lift > .05 && speed > MAX_WHEELIE && speed < MAX_WHEELIE + 2.5) speed = MAX_WHEELIE; // stays at 160 while the wheel is up
    if (pulling) {
      const weight = lift > 0 ? (lift < BALANCE ? -3.6 - 4 * (1 - lift / BALANCE) : lift < NO_RETURN ? -1.8 : (lift - NO_RETURN) * 22) : 0;
      liftV += (10 + weight - (k.down ? 9 : 0)) * dt;
      if (lift > .12) liftV += (Math.random() - .5) * (5 + speed * .12) * dt; // bumps and wind: it never sits still
      liftV *= Math.exp(-2.8 * dt);
    } else if (lift > 0) {
      // like a real bike: it floats near the balance point and drops faster the lower it gets
      if (liftV > 0 && lift < NO_RETURN) liftV = 0;
      const gravity = lift < BALANCE ? -.33 - 2.5 * Math.sin(BALANCE - lift) : lift < NO_RETURN ? -.33 : (lift - NO_RETURN) * 22;
      liftV += (gravity - (k.down ? 9 : 0)) * dt;
    }
    lift += liftV * dt;
    if (lift > FLIP) return flip();
    if (lift <= 0) {
      if (lift < 0 && liftV < -.6) play('landing', Math.min(1, -liftV * .55));
      if (lift < 0 && liftV < -1) shake = Math.max(shake, Math.min(.6, -liftV * .12));
      if (lift < 0 && air > .7) { const won = Math.round(pending); points += won; play('points', .7); msg.textContent = `Wheelie de ${air.toFixed(1)} s: +${won}`; comboLeft = 2.5; shake = .2; }
      lift = 0; liftV = Math.max(0, liftV); air = 0; pending = 0;
    } else if (lift > .15) {
      air += dt; pending += dt * 130 * (lift > .7 ? 2 : 1) * (1 + air / 3);
      msg.textContent = lift > BALANCE ? 'Te vas de espalda, suelta' : `Wheelie ${air.toFixed(1)} s   +${Math.round(pending)}`;
    }
  }
  function flip() {
    const ghost = new THREE.Object3D(); ghost.position.set(x, 0, -40);
    crash({ o: ghost, half: 2, kind: 'car', color: 0xb01822, v: 0, ghost: true });
  }
  // the main hit is the recorded crash; later bounces are thuds
  function bang(strength) { play('landing', Math.max(.2, Math.min(1, strength)), .7 + Math.random() * .3); }
  function crash(hit) {
    state = 'over'; told = false; online.down();
    const record = total() > best; if (record) { best = total(); try { localStorage.setItem('rideBest', best); } catch {} }
    msg.textContent = ''; const what = hit.rival ? `Chocaste con ${hit.rival}.` : 'Chocaste.';
    msg.dataset.end = record ? `${what} Nuevo récord: ${total()} puntos.` : `${what} Sumaste ${total()} puntos.`;
    cockpit.visible = false; flash.classList.remove('hit'); void flash.offsetWidth; flash.classList.add('hit');
    crash_.start(hit, x, speed, EYE, hit.color, bang); play('crash');
    hum(false, 0);
    speed = 0; lift = 0; tilt.hidden = true; vignette.style.opacity = 0; gusts.visible = false;
  }
  hud.classList.add('riding');
  const controls = makeControls(hud, [['left', 'Izquierda'], ['right', 'Derecha'], ['down', 'Frenar'], ['wheelie', 'Wheelie'], ['up', 'Acelerar']], k => { if (state !== 'run' && (k === 'enter' || (state === 'ready' && (k === 'up' || k === 'wheelie')))) go(); }, { Space: 'wheelie' });
  // the lens widens with speed; the cockpit is scaled by the same amount so it does not shrink
  let lens = 0;
  function view(rush) {
    const narrow = camera.aspect < 1, base = narrow ? 76 : 60, goal = base + rush * rush * (narrow ? 16 : 30);
    lens = lens ? lens + (goal - lens) * .06 : goal; camera.fov = lens; camera.updateProjectionMatrix();
    const s = Math.min(1, camera.aspect / 1.45), grow = Math.tan(lens * Math.PI / 360) / Math.tan(base * Math.PI / 360), half = Math.tan(base * Math.PI / 360) * 1.3;
    cockpit.scale.set(s * grow, s * grow, 1); cockpit.position.y = (.78 * s - half + (narrow ? .3 : 0)) * grow;
    vignette.style.opacity = rush;
  }
  // air streaks at the edges of the view
  const STREAKS = 70, ends = new Float32Array(STREAKS * 6), lines = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(ends, 3));
  const gusts = new THREE.LineSegments(lines, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, fog: false })); gusts.frustumCulled = false; camera.add(gusts);
  const drops = Array.from({ length: STREAKS }, () => ({ a: Math.random() * 7, r: 2.2 + Math.random() * 4, z: -Math.random() * 30 }));
  function streaks(dt, rush) {
    gusts.material.opacity = Math.max(0, rush - .2) * .5; gusts.visible = gusts.material.opacity > 0; if (!gusts.visible) return;
    drops.forEach((q, i) => { q.z += dt * 75 * (.5 + rush); if (q.z > -2) { q.z = -30; q.a = Math.random() * 7; } const x = Math.cos(q.a) * q.r, y = Math.sin(q.a) * q.r * .7; ends.set([x, y, q.z, x, y, q.z - .6 - rush * 2.2], i * 6); });
    lines.attributes.position.needsUpdate = true;
  }
  reset();
  let acc = 0, time = 0;
  return {
    scene, camera,
    update(dt) {
      for (acc += dt; acc >= 1 / 90; acc -= 1 / 90) step(1 / 90);
      if (online.active) {
        const smooth = meters + (state === 'run' ? speed * acc : 0);
        online.sync(smooth, dt, state === 'over' ? crash_.victim : null);
        if (state === 'run') online.send(dt, { x, d: smooth, v: speed, lift, lean: steerSmooth });
      }
      time += dt;
      const rush = Math.max(0, Math.min(1, (speed * 3.6 - 70) / 128));
      if (state === 'over') {
        crash_.update(dt);
        if (!told && crash_.time > 1.05) { told = true; msg.textContent = msg.dataset.end; again.textContent = 'Jugar otra vez'; again.hidden = false; help.hidden = false; }
      } else {
        shake = Math.max(0, shake - dt * 1.6);
        const buzz = state === 'run' ? speed / TOP * .006 + rush * rush * .022 : 0, dive = Math.max(-.035, Math.min(.02, pull * .0012));
        view(rush);
        camera.position.set(x + Math.sin(time * 61) * shake * .12 + Math.sin(time * 37) * buzz * .5, EYE - rush * .28 + Math.sin(time * 47) * (buzz + shake * .1), 0);
        camera.rotation.set(-.14 + (state === 'run' ? dive : 0) + lift * .34, -steerSmooth * .025, -steerSmooth * .13, 'XYZ');
        camera.position.y += lift * .45; cockpit.rotation.x = lift * .13;
        tilt.hidden = lift < .02; tilt.firstChild.style.width = Math.min(100, lift / FLIP * 100) + '%'; tilt.firstChild.style.background = lift > BALANCE ? '#ff453a' : lift > .7 ? '#ffb63d' : '#7fd8ff';
        cockpit.rotation.z = -steerSmooth * .06; cockpit.position.z = state === 'run' ? Math.max(-.05, Math.min(.05, -pull * .002)) : 0; bars.rotation.y = -steerSmooth * .1;
      }
      drivetrain(dt, controls.held.up || controls.held.wheelie);
      const kmh = speed * 3.6;
      streaks(dt, state === 'run' ? rush : 0);
      dashboard(kmh, (meters / 1000).toFixed(1));
      traffic.draw(vehicles(), state === 'over' ? dt * .4 : state === 'run' ? dt : 0);
      if (state !== 'over') hum(state === 'run', rush);
      top.textContent = `${total()} puntos   ·   ${Math.round(kmh)} km/h   ·   ${(meters / 1000).toFixed(2)} km   ·   mejor ${best}${online.active ? `   ·   en línea ${online.count} de 20` : ''}`;
    },
    resize(w, h) { camera.aspect = w / h; lens = 0; view(0); },
    dispose() { online.leave(); controls.dispose(); hud.classList.remove('riding'); audio?.close().catch(() => {}); scene.remove(world.root); },
    crashTime: () => crash_.time,
    debug: () => ({ online: online.active, riders: online.others(), count: online.count, rpm: Math.round(rpm), gear, fov: camera.fov, buildMs: world.buildMs, calls: assets.renderer.info.render.calls, triangles: assets.renderer.info.render.triangles, state, x, meters, mates, speed, points: total(), combo, lift, traffic: vehicles().map(v => ({ z: v.o.position.z, x: v.o.position.x, blink: v.blink, changing: !!v.change, braking: v.braking, spin: v.spin })), things: things.map(t => [t.kind, t.lane, Math.round(t.o.position.z)]) })
  };
}
