import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { AHEAD, BALL_RADIUS, BLOCK, CONTACT, COURT, DIVE, GRAVITY, JUMP_SERVE, LOB, PLAYER, SERVE, clamp, contactAt, inReach, isInside, meterAt, movePlayer, predictFall, tossPose } from './volley/rules.js';
import { beachWorld } from './volley/beach.js';
import { makeAthletes } from './volley/athletes.js';
import { makeArms } from './volley/arms.js';
import { makeInput } from './volley/input.js';
import { makeHud } from './volley/hud.js';
import { makeSounds } from './volley/sounds.js';
import { lessonSession, onlineSession, soloSession } from './volley/session.js';
import { makeReplay } from './volley/replay.js';
import { hourOf, makeSettings } from './volley/settings.js';
import { REASONS, makeTexts } from './volley/texts.js';
import { PREPARE, lastsFor, stepOf } from './volley/moves.js';
import modelsUrl from '../../assets/models/volley.glb?url';
import '../../styles/volley.css';

const BLUE = 0x1f6fb5, RED = 0xd9482f, NAVY = 0x1b2440, CHARCOAL = 0x2b2320, EYE = 1.7;
const LOOK_SPEED = .0024, LOOK_LIMIT = { down: -1.1, up: 1.3 }, AIM_YAW = 1.3, GLANCE = { up: .34, down: .3, most: .75 }, LUNGE = { reach: { dive: .72, bump: .82, dig: .82, other: .74 }, most: .9, room: .56, back: .6 }, ASSIST = { time: .6, distance: 1.5, ground: 7, air: 2.6 }, AIM_PITCH = { short: -.45, deep: .1, start: -.12 }, ARC_STEPS = 32;
const TOSS_PITCH = .95, FOLLOW = { share: .35, yaw: .34, pitch: .26 }, CUE = { ahead: 1, spread: 2.6 }, STREAK = 3;
let loading;
const loadModels = () => (loading ??= new GLTFLoader().loadAsync(modelsUrl).then(file => file.scene).catch(error => { loading = undefined; throw error; }));

export function volleyGame(hud, assets) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(74, 1, .04, 1200), sounds = makeSounds(), settings = makeSettings(), replay = makeReplay(camera);
  scene.background = new THREE.Color(0xbfe0ee); scene.add(camera);
  const sun = new THREE.DirectionalLight(), fill = new THREE.HemisphereLight(); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0004; sun.shadow.normalBias = .025;
  Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 60 });
  scene.add(sun, fill);

  let world, add, arms, ballModel, session = null, phase = 'loading', disposed = false, flip = 1, view = null, clock = 0, shake = 0, over = 0;
  const me = { x: 0, y: 0, z: 5, vx: 0, vy: 0, vz: 0 }, aim = { x: 0, z: -5.4 }, look = { yaw: 0, pitch: AIM_PITCH.start }, cast = new Map(), ball = new THREE.Vector3(0, BALL_RADIUS, 2), flight = new THREE.Vector3(), lookAt = new THREE.Vector3();
  let toss = null, wish = null, seats = [], rallyTouches = 0, armed = null, contact = null, lobAt = null, myMove = null; const lunge = new THREE.Vector3(), wanted = new THREE.Vector3(); const struck = new Map(), wrapAngle = angle => Math.atan2(Math.sin(angle), Math.cos(angle));
  let paused = false; const drift = { yaw: 0, pitch: 0 };
  let round = -1, glide = null, charge = null, stepDistance = 0, crouch = 0;

  const screen = makeHud(hud, settings, {
    onSolo: () => begin('solo'), onTrain: () => begin('lesson'), onOnline: options => begin('online', options), onStart: startOnline, onTeam: team => session?.pickTeam(team), onFormat: duos => session?.pickFormat(duos), onLeaveLobby: leaveLobby, onAgain: again, onMute: () => sounds.toggle(),
    onSettings: toggleSettings, onChange: changeSetting, onLeaveLesson: () => leaveLesson(''), onSkipReplay: skipReplay
  });
  const input = makeInput(hud, { onPress: press, onRelease: release }), texts = makeTexts(screen.touchScreen);
  input.setSensitivity(settings.values.sensitivity);
  input.enable(false); screen.menu(true, 'Preparando la cancha…');

  const ring = (inner, outer, color, opacity) => { const mesh = new THREE.Mesh(new THREE.RingGeometry(inner, outer, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, toneMapped: false })); mesh.position.y = .035; mesh.visible = false; scene.add(mesh); return mesh; };
  const landing = ring(.3, .38, 0xffd451, .95), closing = ring(.94, 1, 0xffd451, .8), target = ring(.42, .5, 0x2f8fff, .95);
  for (const turn of [0, Math.PI / 2]) { const bar = new THREE.Mesh(new THREE.PlaneGeometry(.5, .06).rotateX(-Math.PI / 2).rotateY(turn), target.material); target.add(bar); }
  const halo = new THREE.Mesh(new THREE.RingGeometry(BALL_RADIUS * 1.35, BALL_RADIUS * 1.62, 40), new THREE.MeshBasicMaterial({ color: 0x5dff7a, transparent: true, opacity: .95, depthTest: false, toneMapped: false })); halo.visible = false; halo.renderOrder = 5; scene.add(halo);

  const cue = new THREE.Mesh(new THREE.RingGeometry(BALL_RADIUS * 1.44, BALL_RADIUS * 1.62, 48), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .95, depthTest: false, toneMapped: false })); cue.visible = false; cue.renderOrder = 6; scene.add(cue);
  const markers = [landing, closing, target, halo, cue];

  const arc = new THREE.Line(new THREE.BufferGeometry().setFromPoints(Array.from({ length: ARC_STEPS + 1 }, () => new THREE.Vector3())), new THREE.LineDashedMaterial({ color: 0x0b3f8a, dashSize: .32, gapSize: .2, transparent: true, opacity: .9, toneMapped: false }));
  arc.visible = false; arc.frustumCulled = false; scene.add(arc);
  const seen = new THREE.Vector3();
  function drawArc(from) {
    const points = arc.geometry.attributes.position, apex = Math.max(1.1, 3.6 - from.y);
    for (let i = 0; i <= ARC_STEPS; i++) { const k = i / ARC_STEPS; points.setXYZ(i, from.x + (aim.x - from.x) * k, from.y * (1 - k) + .05 * k + apex * 4 * k * (1 - k), from.z + (aim.z - from.z) * k); }
    points.needsUpdate = true; arc.computeLineDistances();
  }
  function ballBearing() {
    seen.copy(ball).applyMatrix4(camera.matrixWorldInverse);
    const behind = seen.z > 0, limit = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), depth = Math.max(.001, Math.abs(seen.z));
    let x = seen.x / (depth * limit * camera.aspect), y = seen.y / (depth * limit);
    if (!behind && Math.abs(x) < .94 && Math.abs(y) < .9) return null;
    const stretch = Math.max(Math.abs(x) / .86, Math.abs(y) / .72, .001);
    if (behind || stretch > 1) { x /= stretch; y /= stretch; }
    return { x: (x + 1) * 50, y: (1 - y) * 50 };
  }

  const puffArt = document.createElement('canvas'); puffArt.width = puffArt.height = 64;
  { const g = puffArt.getContext('2d'), fade = g.createRadialGradient(32, 32, 2, 32, 32, 31); fade.addColorStop(0, 'rgba(240,215,170,.9)'); fade.addColorStop(1, 'rgba(240,215,170,0)'); g.fillStyle = fade; g.fillRect(0, 0, 64, 64); }
  const puffMap = new THREE.CanvasTexture(puffArt); puffMap.colorSpace = THREE.SRGBColorSpace;
  const puffs = Array.from({ length: 36 }, () => { const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffMap, transparent: true, depthWrite: false })); sprite.visible = false; scene.add(sprite); return { sprite, velocity: new THREE.Vector3(), life: 0, size: .2 }; });
  let nextPuff = 0;
  function kickSand(x, z, count, power) {
    for (let i = 0; i < count; i++) {
      const puff = puffs[nextPuff++ % puffs.length], angle = Math.random() * 6.28, speed = power * (.4 + Math.random() * .8);
      puff.sprite.position.set(x, .06, z); puff.velocity.set(Math.cos(angle) * speed, power * (.5 + Math.random()), Math.sin(angle) * speed); puff.life = .55; puff.size = .1 + Math.random() * .16 * power; puff.sprite.visible = true;
    }
  }

  loadModels().then(models => {
    if (disposed) return;
    world = beachWorld(assets.renderer, models); scene.add(world.root);
    applyHour();
    ballModel = models.getObjectByName('match_ball').clone(true); ballModel.traverse(m => { m.castShadow = true; }); scene.add(ballModel);
    add = makeAthletes(models, scene); arms = makeArms(models, camera, BLUE); arms.body.visible = false;
    phase = 'menu'; screen.menu(true); showCast();
  }).catch(error => { if (!disposed) screen.menu(true, 'No se pudo cargar la cancha. Vuelve al garaje y entra de nuevo.'); console.error(error); });

  function applyHour() {
    if (!world) return;
    const hour = world.setHour(hourOf(settings.values.hour));
    scene.background = hour.sky; scene.environment = hour.environment; scene.environmentIntensity = hour.environmentStrength; scene.fog = new THREE.Fog(hour.haze, ...hour.fog);
    sun.color.set(hour.sun.color); sun.intensity = hour.sun.strength; sun.position.set(...hour.sun.from); fill.color.set(hour.fill.sky); fill.groundColor.set(hour.fill.ground); fill.intensity = hour.fill.strength; arc.material.color.set(hour.arc);
  }
  function changeSetting(key, value) {
    settings.change(key, value);
    if (key === 'sensitivity') input.setSensitivity(value); else if (key === 'hour') applyHour();
  }
  function toggleSettings() {
    paused = !paused; screen.panel(paused);
    if (phase === 'play') { input.enable(!paused); if (!paused) input.lock(); }
  }

  function clearCast() { for (const athlete of cast.values()) athlete.model.remove(); cast.clear(); }
  function showCast() {
    clearCast();
    [[2, -1.6, 4.4, BLUE, NAVY], [4, 1.8, 5.2, BLUE, NAVY], [3, -1.4, -4.6, RED, CHARCOAL], [6, 1.6, -3.8, RED, CHARCOAL]].forEach(([id, x, z, jersey, shorts]) => cast.set(id, { model: add({ id, name: '', jersey, shorts }), demo: { x, y: 0, z, vx: 0, vz: 0, facing: z > 0 ? Math.PI : 0, mood: 'play' } }));
  }
  function begin(mode, options) {
    if (phase !== 'menu') return;
    sounds.start(); if (mode !== 'online') input.lock();
    if (mode === 'solo') { session = soloSession('Tú', onEvent, settings.values); return enter(); }
    if (mode === 'lesson') { enter(); session = lessonSession('Tú', onEvent, onLesson); return; }
    phase = 'joining'; screen.menu(true, 'Conectando…');
    const back = text => { closeSession(); phase = 'menu'; screen.menu(true, text); showCast(); };
    let waiting = false;
    const onLobby = lobby => { waiting = true; screen.lobby({ ...lobby, self: session.id }); };
    session = onlineSession(options, { onLobby, onReady: enter, onEvent, onRefused: reason => back(refusal(reason)), onLost: () => back(view || waiting ? 'Se perdió la conexión.' : 'No se pudo conectar. Puedes jugar contra el bot.') });
  }
  function startOnline() { if (phase !== 'joining') return; input.lock(); session?.start(); }
  function leaveLobby() { if (phase !== 'joining') return; closeSession(); phase = 'menu'; screen.menu(true); showCast(); }
  function refusal({ t, max, room }) {
    if (t === 'missing') return `No hay ninguna sala con el código ${room}. Revísalo o crea una sala.`;
    if (t === 'busy') return 'Ahora no se pueden crear más salas. Prueba en un rato.';
    return `La sala está llena: ya hay ${max} personas. Prueba en un rato.`;
  }
  function onLesson({ step, state }) {
    if (state === 'started') screen.lesson(texts.lessons[step]);
    else if (state === 'finished') { settings.change('trained', true); leaveLesson(texts.finished); }
    else { screen.praise(state === 'passed' ? texts.passed : ''); if (state === 'failed') screen.say(texts.failed, 1.5); }
  }
  function leaveLesson(text) { if (session?.lesson) { closeSession(); phase = 'menu'; screen.menu(true, text); showCast(); } }
  function enter() { clearCast(); phase = 'play'; round = -1; over = 0; rallyTouches = 0; replay.clear(); screen.menu(false); input.enable(true); arms.body.visible = true; if (session?.room) screen.say(`Sala ${session.room}: pasa el código a tus amigos.`, 6); }
  function closeSession() { session?.close(); session = null; view = null; clearCast(); input.enable(false); arms.body.visible = false; charge = toss = wish = null; me.dive = 0; if (replay.active) endReplay(); replay.clear(); hideMarkers(); if (paused) { paused = false; screen.panel(false); } }
  function hideMarkers() { for (const part of [...markers, arc]) part.visible = false; screen.sight(false); screen.ballMark(null); screen.meter(null); }
  function again() { if (view?.phase === 'over' && session && !session.online && over > 1) { session.restart(); input.lock(); } }

  const myServe = () => view?.phase === 'serve' && view.server === session?.id;
  function press(kind) {
    if (kind === 'settings') return void (phase === 'play' && toggleSettings());
    if (kind === 'leave') return leaveLesson('');
    if (phase !== 'play' || !view || paused) return;
    if (replay.active) return skipReplay();
    if (kind === 'enter' || (kind === 'hit' && view.phase === 'over')) return again();
    if (myServe()) return pressServe(kind);
    if (kind === 'jump') return;
    if (kind === 'dive') return startDive();
    session.press(kind); armed = { kind, at: clock };
  }
  function pressServe(kind) {
    if (toss) { if (kind === 'hit') strikeToss(); return; }
    if (glide || charge !== null) return;
    if (kind === 'jump') { if (!session.lesson) { toss = { at: clock, struck: null }; session.press('jump'); sounds.play('finger', .5); } } else if (kind !== 'dive') { charge = clock; session.press('hit'); }
  }
  function strikeToss() {
    const age = clock - toss.at;
    if (toss.struck !== null || age < JUMP_SERVE.earliest) return;
    toss.struck = age; sendReport(1); session.release(clamp(.5 + age - JUMP_SERVE.strike, 0, 1));
  }
  function startDive() {
    if (view.phase !== 'rally' || me.y > 0 || me.dive > 0 || glide) return;
    const move = turned(input.move()), meet = predictFall({ x: ball.x, y: ball.y, z: ball.z, vx: flight.x, vy: flight.y, vz: flight.z }, .5), near = Math.hypot(meet.x - me.x, meet.z - me.z);
    wish = Math.hypot(move.x, move.z) > .2 && !(meet.z > 0 && near < 4) ? move : meet.z > 0 && near < 6 ? { x: meet.x - me.x, z: meet.z - me.z } : Math.hypot(move.x, move.z) > .2 ? move : { x: -Math.sin(look.yaw), z: -Math.cos(look.yaw) };
    session.press('dive'); sounds.play('step', .9, .7);
  }
  const blocking = () => me.y > .12 && me.z < BLOCK.near && view.phase === 'rally' && !view.served && !view.touches[teamOfMe()];
  function release(kind) {
    if (phase !== 'play' || !session || (kind !== 'hit' && kind !== 'set') || toss) return;
    if (charge !== null) { const held = clock - charge; charge = null; sendReport(1); return session.release(held < SERVE.tap ? SERVE.sweet : meterAt(held)); }
    session.release(0);
  }
  function sendReport(dt) { session.report({ dt, round, x: me.x * flip, y: me.y, z: me.z * flip, vx: me.vx * flip, vz: me.vz * flip, aimX: aim.x * flip, aimZ: aim.z * flip }); }

  const nameOf = id => view?.players.find(p => p[0] === id)?.[1] ?? '', teamOfMe = () => (flip > 0 ? 0 : 1), crowded = () => view.players.length > 2;
  const praises = { block: '¡Bloqueo!', dive: '¡Qué salvada!' };
  const verdict = won => (crowded() ? (won ? '¡Tu equipo ganó el partido!' : 'Ganaron los rivales.') : won ? '¡Ganaste el partido!' : 'Perdiste el partido.');
  function onEvent(event) {
    const own = event.id === session?.id, pan = clamp((ball.x - me.x) * .12, -1, 1);
    if (event.t === 'touch') {
      const hard = event.kind === 'spike' || event.kind === 'block' || event.kind === 'serve', gain = own ? 1 : clamp(1 - Math.abs(ball.z - me.z) * .035, .35, 1);
      sounds.play(hard ? 'spike' : event.kind === 'finger' || event.kind === 'set' ? 'finger' : 'bump', gain, .94 + Math.random() * .12, own ? 0 : pan);
      struck.set(event.id, { kind: event.kind, at: clock, point: new THREE.Vector3(event.at[0] * flip, event.at[1], event.at[2] * flip) });
      if (own) { armed = null; shake = hard ? .5 : .2; if (!session.lesson && (praises[event.kind] || (event.perfect && (event.kind !== 'serve' || event.jumped)))) screen.praise(praises[event.kind] ?? (event.jumped ? '¡Qué saque!' : '¡Perfecto!')); }
      replay.note({ id: event.id, kind: event.kind, hard });
      rallyTouches = event.kind === 'serve' ? 1 : rallyTouches + 1; reactToRally(event.kind);
    } else if (event.t === 'net') { sounds.play('net', .8, 1, pan); world.net.strike(event.x * flip, event.y, Math.sign(ball.z) || 1); }
    else if (event.t === 'ground') { sounds.play('sand', .8, 1, pan); kickSand(event.x * flip, event.z * flip, 12, 1.1); }
    else if (event.t === 'dive') { if (!own) kickSand((cast.get(event.id)?.place.x ?? 0), (cast.get(event.id)?.place.z ?? 0), 10, .9); sounds.play('sand', own ? .7 : .4, 1.2, own ? 0 : pan); }
    else if (event.t === 'serve') { rallyTouches = 0; world.crowd.tense(0); if (!session?.lesson) sounds.play('whistle', .35); }
    else if (event.t === 'point' && view) {
      const won = event.team === teamOfMe(), whose = won ? (crowded() ? 'Punto para tu equipo.' : 'Punto tuyo.') : crowded() ? 'Punto para los rivales.' : `Punto para ${view.players.find(p => p[2] !== teamOfMe())?.[1] ?? 'el rival'}.`;
      screen.say(event.done ? verdict(won) : `${REASONS[event.reason]} ${whose}`, event.done ? 8 : 2.3);
      sounds.play('whistle', .45, 1.04); sounds.play(won ? 'cheer' : 'sigh', won ? .75 : .6); world.crowd.cheer(won ? 1 : .35);
      world.crowd.tense(0);
      if (event.streak >= STREAK) { world.crowd.wave(); sounds.play('clap', won ? .7 : .4); }
      if (event.highlight) replay.plan(clock);
      if (event.done && !session.online && document.pointerLockElement) document.exitPointerLock();
    } else if (event.t === 'join' && session?.online && !own && view) screen.say(`${event.name} entró a la partida.`);
    else if (event.t === 'leave' && !own) screen.say(`${event.name} salió de la partida.`);
    else if (event.t === 'team' && own) screen.say('Cambiaste de equipo para emparejar.');
  }

  function reactToRally(kind) {
    const heat = Math.min(1, rallyTouches / 14);
    world.crowd.tense(heat);
    if (kind === 'spike' || kind === 'block' || kind === 'tip') world.crowd.cheer(.2 + heat * .2);
    if (kind === 'dive' || (rallyTouches > 5 && rallyTouches % 5 === 0)) { sounds.play('gasp', .3 + heat * .4, .95 + Math.random() * .1); world.crowd.cheer(.25 + heat * .3); }
  }
  function endReplay() { replay.end(); seats.forEach(seat => cast.get(seat.id)?.model.reveal(false)); screen.replay(false); arms.body.visible = true; camera.fov = fovFor(); camera.updateProjectionMatrix(); }
  function skipReplay() { if (replay.active) { session.skip(); endReplay(); } }
  function startReplay() {
    if (!replay.begin(ball)) return;
    screen.replay(true); hideMarkers(); arms.body.visible = false; camera.fov = camera.aspect < 1 ? 74 : 50; camera.updateProjectionMatrix();
    for (const seat of cast.values()) seat.model.reveal(true);
  }
  function watchReplay(dt) {
    const latest = session.state(), running = replay.play(dt, ball, {
      onFrame: (shown, pace) => { for (const { id, state } of shown) cast.get(id)?.model.update(pace, { ...state, away: 6 }); },
      onNote: note => { sounds.play(note.hard ? 'spike' : 'bump', .5, .62); }
    });
    if (!running || latest.round !== round) endReplay();
  }

  const turned = ({ x, z }) => ({ x: x * Math.cos(look.yaw) + z * Math.sin(look.yaw), z: -x * Math.sin(look.yaw) + z * Math.cos(look.yaw) });
  const ballState = () => ({ x: ball.x, y: ball.y, z: ball.z, vx: flight.x, vy: flight.y, vz: flight.z });
  function receiverOf(landing, bodies) {
    const gap = body => Math.hypot(body.x - landing.x, body.z - landing.z) + (struck.get(body.id)?.at > clock - .5 ? 3 : 0);
    return bodies.filter(body => Math.sign(body.z) === Math.sign(landing.z)).sort((a, b) => gap(a) - gap(b))[0]?.id;
  }
  function comingContact(body, touches) {
    const state = ballState(), meet = contactAt({ ...body, vy: body.vy ?? 0 }, state);
    if (body.y > 0 || !touches || Math.abs(body.z) > 3.6) return meet && { ...meet, kind: { air: 'spike', finger: 'finger', bump: 'bump' }[meet.technique] };
    const high = predictFall(state, .9 + CONTACT.air);
    return high.y > 2 && high.time < PREPARE ? { ...high, kind: 'spike' } : meet && { ...meet, kind: meet.technique === 'bump' ? 'bump' : 'finger' };
  }
  function moveOf(body, team, own, acting, receiving) {
    const last = struck.get(body.id), age = last ? clock - last.at : Infinity;
    if (last && age < lastsFor(last.kind)) return { kind: last.kind, time: age, point: last.point };
    if (view.phase === 'serve' && view.server === body.id) {
      const side = body.z > 0 ? 1 : -1, tossAge = own ? toss && clock - toss.at : view.toss >= 0 ? view.toss : null;
      if (tossAge !== null && tossAge !== undefined) return { kind: 'serve', time: Math.max(-PREPARE, tossAge - JUMP_SERVE.strike), point: new THREE.Vector3(body.x - .17 * side, JUMP_SERVE.height, tossPose(JUMP_SERVE.strike).ballZ * side) };
      if (lobAt !== null) return { kind: 'serve', time: Math.min(0, clock - lobAt - LOB.time), point: new THREE.Vector3(body.x - .12 * side, LOB.height, body.z - LOB.ahead * side) };
      return null;
    }
    if (view.phase !== 'rally' || !receiving) return null;
    const meet = own ? contact : comingContact(body, view.touches[team]);
    if (!meet || meet.time > PREPARE || Math.hypot(meet.x - body.x, meet.z - body.z) > 2.2) return null;
    return { kind: meet.kind, time: acting ? -meet.time : Math.min(-.13, -meet.time), point: new THREE.Vector3(meet.x, meet.y, meet.z) };
  }
  function readView(dt) {
    view = session.state();
    const self = view.players.find(p => p[0] === session.id);
    if (!self) return false;
    flip = self[2] === 0 ? 1 : -1;
    const [x, y, z, vx, vy, vz] = view.ball; ball.set(x * flip, y, z * flip); flight.set(vx * flip, vy, vz * flip);
    if (toss && view.phase !== 'serve') { if (me.y > 0) me.vy = PLAYER.jump - GRAVITY * (clock - toss.at - JUMP_SERVE.takeoff); toss = null; }
    if (toss) { const pose = tossPose(toss.struck ?? clock - toss.at); ball.set(me.x - .17, pose.ballY, pose.ballZ); }
    if (view.round !== round) { round = view.round; glide = { x: me.x, z: Math.max(.4, me.z), toX: self[10] * flip, toZ: self[11] * flip, time: 0 }; charge = toss = wish = armed = null; struck.clear(); me.y = me.vy = me.vx = me.vz = me.dive = 0; glide.yaw = look.yaw; glide.turn = wrapAngle(Math.atan2(glide.toX, glide.toZ + 4.5) - look.yaw); glide.pitch = look.pitch; }
    if (view.lob >= 0) lobAt ??= clock - view.lob; else lobAt = null;
    if (armed && clock - armed.at > CONTACT.keep && !input.held[armed.kind]) armed = null;
    const mine = view.players.find(p => p[0] === session.id)[2], bodies = view.players.map(p => (p[0] === session.id ? { ...me, id: p[0] } : { id: p[0], x: p[4] * flip, y: p[5], z: p[6] * flip }));
    const falling = view.phase === 'rally' ? predictFall(ballState()) : null, receiver = falling && !view.served ? receiverOf(falling, bodies) : falling && Math.sign(falling.z) === Math.sign(flight.z) ? receiverOf(falling, bodies) : null, ready = falling && falling.z > 0 && !(view.served && flight.z < 0);
    contact = ready ? comingContact(me, view.touches[mine]) : null;
    if (contact && me.dive > 0) contact.kind = 'dive';
    if (contact?.kind === 'spike' && armed?.kind === 'set') contact.kind = 'tip';
    const here = new Set(); seats = [];
    for (const [id, name, team, bot, px, py, pz, pvx, pvz, action, , , down] of view.players) {
      const own = id === session.id, ally = team === self[2]; here.add(id);
      let seat = cast.get(id);
      if (seat && seat.ally !== ally) { seat.model.remove(); cast.delete(id); seat = null; }
      if (!seat) { seat = { ally, model: add({ id, name, jersey: ally ? BLUE : RED, shorts: ally ? NAVY : CHARCOAL, ghost: own }) }; cast.set(id, seat); }
      const body = own ? me : { x: px * flip, y: py, z: pz * flip, vx: pvx * flip, vz: pvz * flip }, facing = body.z > 0 ? Math.PI : 0, lift = body.y - (seat.height ?? 0), serving = view.phase === 'serve' && view.server === id, ended = view.phase === 'point' || view.phase === 'over';
      seat.team = team; seat.bot = bot; seat.place = { x: body.x, z: body.z, self: own, mate: ally };
      seat.height = body.y;
      const move = moveOf({ ...body, id }, team, own, own ? !!armed : bot || action, own ? !!contact : id === receiver);
      if (own) myMove = move;
      const inAir = body.y > .12 && Math.abs(body.z) < BLOCK.near && view.phase === 'rally' && !view.served && !view.touches[team];
      const state = { x: body.x, y: body.y, z: body.z, vx: body.vx, vz: body.vz, facing: own && !serving ? look.yaw + Math.PI : facing, mood: serving ? 'serve' : ended ? (team === view.lastWinner ? 'cheer' : 'sad') : 'play', charging: !!action, blocking: inAir, rising: lift > .002, diving: own ? me.dive > .2 : !!down, away: Math.hypot(body.x - me.x, body.z - me.z), move, ball: { x: ball.x, y: ball.y, z: ball.z } };
      seat.model.update(dt, state); seats.push({ id, state });
    }
    for (const [id, seat] of cast) if (!here.has(id)) { seat.model.remove(); cast.delete(id); }
    replay.record(clock, ball, seats);
    return true;
  }

  function moveMe(dt) {
    const taken = input.takeAim(dt);
    look.yaw = wrapAngle(look.yaw - taken.x * LOOK_SPEED);
    look.pitch = clamp(look.pitch - taken.z * LOOK_SPEED, LOOK_LIMIT.down, LOOK_LIMIT.up);
    if (glide) {
      glide.time += dt; const k = Math.min(1, glide.time / .5), ease = k * k * (3 - 2 * k);
      me.x = glide.x + (glide.toX - glide.x) * ease; me.z = glide.z + (glide.toZ - glide.z) * ease; look.yaw = wrapAngle(glide.yaw + glide.turn * ease); look.pitch = glide.pitch + (AIM_PITCH.start - glide.pitch) * ease; me.vx = (glide.toX - glide.x) * (1 - k) * 2; me.vz = (glide.toZ - glide.z) * (1 - k) * 2;
      if (k === 1) { glide = null; me.vx = me.vz = 0; }
      return;
    }
    const pushed = input.move(), move = view.phase === 'over' ? { x: 0, z: 0 } : turned(pushed), serving = myServe();
    if (serving && toss) { const pose = tossPose(clock - toss.at); me.y = pose.y; me.z = pose.z; me.vx = 0; me.vz = pose.y > 0 ? -.4 : -JUMP_SERVE.run; return; }
    if (serving) move.z = 0; else if (armed || Math.hypot(pushed.x, pushed.z) < .2) meetBall(move, dt);
    const event = movePlayer(me, { x: move.x * (serving ? .5 : 1), z: move.z, jump: input.held.jump && !serving, dive: wish }, dt);
    if (wish) { wish = null; kickSand(me.x, me.z, 12, 1); shake = .4; }
    if (serving) { me.x = clamp(me.x, -3.6, 3.6); me.z = SERVE.spot; }
    if (event === 'landed') { kickSand(me.x, me.z - .35, 8, .7); sounds.play('step', .8, .8); shake = Math.max(shake, .22); }
    for (const { place } of cast.values()) if (place && !place.self) { const dx = me.x - place.x, dz = me.z - place.z, gap = Math.hypot(dx, dz) || .01; if (gap < .8) { me.x += dx / gap * (.8 - gap) * .3; if (!serving) me.z = Math.max(.4, me.z + dz / gap * (.8 - gap) * .3); } }
    const speed = Math.hypot(me.vx, me.vz);
    if (me.y === 0 && speed > 1 && (stepDistance += speed * dt) > 1.35) { stepDistance = 0; sounds.play('step', .35 + Math.random() * .2, .9 + Math.random() * .3); kickSand(me.x, me.z, 2, .35); }
  }

  function meetBall(move, dt) {
    if (!contact || contact.time > ASSIST.time || me.dive > 0 || contact.kind === 'spike' && me.y === 0) return;
    const ahead = AHEAD[{ bump: 'bump', finger: 'finger' }[contact.kind] ?? 'air'], dx = contact.x + Math.sin(look.yaw) * ahead - me.x, dz = Math.max(.4, contact.z + Math.cos(look.yaw) * ahead) - me.z, away = Math.hypot(dx, dz);
    if (away > ASSIST.distance) return;
    const pace = Math.min(away / Math.max(contact.time, .05), me.y > 0 ? ASSIST.air : ASSIST.ground), ease = Math.min(1, dt * 16);
    move.x = dx / (away || 1) * pace / PLAYER.speed; move.z = dz / (away || 1) * pace / PLAYER.speed;
    me.vx += (move.x * PLAYER.speed - me.vx) * ease; me.vz += (move.z * PLAYER.speed - me.vz) * ease;
  }

  function moveCamera(dt) {
    const speed = Math.hypot(me.vx, me.vz), eyeY = me.y + EYE - crouch + Math.abs(Math.sin(stepDistance / 1.35 * Math.PI)) * .045 * Math.min(1, speed / 4);
    shake = Math.max(0, shake - dt * 2.4);
    leanIn(dt, eyeY);
    camera.position.set(me.x + lunge.x + Math.sin(clock * 71) * shake * .03, eyeY + lunge.y + Math.sin(clock * 57) * shake * .035, me.z + lunge.z);
    followBall(dt, eyeY);
    camera.rotation.set(look.pitch + drift.pitch, look.yaw + drift.yaw, -me.vx * (me.dive > .2 ? .02 : .0035), 'YXZ'); camera.updateMatrixWorld(true);
    pointAim();
  }
  function leanIn(dt, eyeY) {
    wanted.set(0, 0, 0);
    if (myMove?.point && !toss) {
      wanted.set(myMove.point.x - me.x, clamp(myMove.point.y - eyeY, -.7, .7), myMove.point.z - me.z);
      const away = wanted.length(), reach = LUNGE.reach[myMove.kind] ?? LUNGE.reach.other;
      wanted.setLength(clamp(away - reach, 0, LUNGE.most) * stepOf(myMove.time)); wanted.y *= me.dive > 0 ? .3 : .15;
      const ahead = -(myMove.point.x - me.x) * Math.sin(look.yaw) - (myMove.point.z - me.z) * Math.cos(look.yaw), low = myMove.kind === 'bump' || myMove.kind === 'dig';
      const back = low ? clamp(LUNGE.room - ahead, 0, LUNGE.back) * stepOf(myMove.time) : 0;
      wanted.x += Math.sin(look.yaw) * back; wanted.z += Math.cos(look.yaw) * back;
    }
    lunge.lerp(wanted, 1 - Math.exp(-dt * 22));
  }
  const glancing = () => myMove?.point && myMove.kind !== 'serve' && Math.abs(look.yaw) < AIM_YAW && myMove.time > -.45 && myMove.time < .1;
  function followBall(dt, eyeY) {
    let yaw = 0, pitch = 0;
    if (toss) pitch = clamp(Math.atan2(ball.y - eyeY, Math.max(.3, me.z - ball.z)) - .12, 0, TOSS_PITCH) - look.pitch;
    else if (glancing()) { const angle = Math.atan2(myMove.point.y - eyeY - lunge.y, Math.max(.35, Math.hypot(myMove.point.x - me.x - lunge.x, myMove.point.z - me.z - lunge.z))) - look.pitch; pitch = clamp(angle - clamp(angle, -GLANCE.down, GLANCE.up), -GLANCE.most, GLANCE.most); }
    else if (settings.values.follow && view.phase === 'rally') {
      const dx = ball.x - me.x, dz = ball.z - me.z, away = Math.max(1, Math.hypot(dx, dz)), turn = Math.atan2(-dx, -dz) - look.yaw;
      yaw = clamp(Math.atan2(Math.sin(turn), Math.cos(turn)) * FOLLOW.share, -FOLLOW.yaw, FOLLOW.yaw); pitch = clamp((Math.atan2(ball.y - eyeY, away) - look.pitch) * FOLLOW.share, -FOLLOW.pitch, FOLLOW.pitch);
    }
    const ease = 1 - Math.exp(-dt * (toss || glancing() ? 9 : 5)); drift.yaw += (yaw - drift.yaw) * ease; drift.pitch += (pitch - drift.pitch) * ease;
  }
  function sightPlace() {
    if (Math.abs(drift.yaw) + Math.abs(drift.pitch) < .002) return null;
    seen.set(-Math.sin(look.yaw) * Math.cos(look.pitch), Math.sin(look.pitch), -Math.cos(look.yaw) * Math.cos(look.pitch)).multiplyScalar(10).add(camera.position).project(camera);
    return { x: (seen.x + 1) * 50, y: (1 - seen.y) * 50 };
  }
  function pointAim() {
    if (Math.abs(look.yaw) > AIM_YAW) return;
    const depth = clamp((look.pitch - AIM_PITCH.short) / (AIM_PITCH.deep - AIM_PITCH.short), 0, 1);
    aim.z = -1.4 + (-COURT.halfLength + .3 + 1.4) * depth;
    aim.x = clamp(me.x - Math.tan(look.yaw) * (me.z - aim.z), -COURT.halfWidth + .15, COURT.halfWidth - .15);
  }

  function showCue(time, exact) {
    cue.visible = time !== null; if (time === null) return;
    cue.position.copy(ball); cue.quaternion.copy(camera.quaternion); cue.scale.setScalar(1 + Math.max(0, time) * CUE.spread); cue.material.color.set(exact ? 0x5dff7a : 0xffffff);
  }

  function guide(dt) {
    const rally = view.phase === 'rally', body = { x: me.x, y: me.y, z: me.z }, state = { x: ball.x, y: ball.y, z: ball.z, vx: flight.x, vy: flight.y, vz: flight.z };
    const fall = rally ? predictFall(state) : null, mine = fall && fall.z > 0, meet = mine ? predictFall(state, 1.2) : null, inside = fall && isInside(fall.x, fall.z), served = view.served && flight.z < 0;
    const reach = rally && ball.z > (me.y > .2 ? -.25 : 0) && inReach(body, ball) && !served && (view.touches[teamOfMe()] === 0 || flight.y < 0), distance = meet ? Math.hypot(meet.x - me.x, meet.z - me.z) : 0;
    landing.visible = closing.visible = !!fall;
    if (fall) {
      const color = !inside ? 0xff5a3c : mine ? (distance < 1 ? 0x5dff7a : 0xffd451) : 0xffffff;
      landing.position.x = closing.position.x = fall.x; landing.position.z = closing.position.z = fall.z; landing.material.color.set(color); closing.material.color.set(color); closing.scale.setScalar(.38 + fall.time * 1.1);
    }
    const tossLeft = toss && toss.struck === null ? JUMP_SERVE.strike - (clock - toss.at) : null, near = contact && contact.time < CUE.ahead && Math.hypot(contact.x - me.x, contact.z - me.z) < 2.4 ? contact.time : null, good = reach && near !== null && near < CONTACT.sharp;
    showCue(tossLeft ?? near, tossLeft === null ? good : Math.abs(tossLeft) <= JUMP_SERVE.window);
    target.visible = view.phase !== 'over' && view.phase !== 'point'; target.position.x = aim.x; target.position.z = aim.z;
    const playing = view.phase === 'rally' || (view.phase === 'serve' && myServe());
    arc.visible = playing; if (playing) drawArc(reach || view.phase === 'serve' ? ball : { x: me.x, y: me.y + 2.1, z: me.z - .5 });
    screen.sight(view.phase !== 'over', sightPlace()); screen.ballMark(rally ? ballBearing() : null);
    halo.visible = good || (tossLeft !== null && Math.abs(tossLeft) <= JUMP_SERVE.window); if (halo.visible) { halo.position.copy(ball); halo.quaternion.copy(camera.quaternion); }
    const stance = me.dive > .2 ? 'slide' : me.dive > 0 ? 'push' : view.phase === 'serve' && myServe() ? 'hold' : view.phase === 'point' && view.lastWinner === teamOfMe() ? 'joy' : me.y > .12 && !myMove ? 'float' : 'rest';
    const move = blocking() && myMove?.kind !== 'block' ? { kind: 'block', time: -.12 } : myMove, bend = move?.time < 0 ? { bump: .3, finger: .14 }[move.kind] ?? 0 : 0;
    crouch += ((me.dive > .2 ? 1.15 : bend) - crouch) * Math.min(1, dt * (me.dive > .2 ? 12 : 10));
    arms.update(dt, { stance, move, yaw: look.yaw, speed: Math.hypot(me.vx, me.vz) });
    input.setAirborne(me.y > .22 && view.phase === 'rally');
    screen.meter(charge === null ? null : meterAt(Math.max(0, clock - charge)));
    screen.arrow(rally && mine && inside && !served && !reach && distance > 1.1 ? Math.atan2(meet.x - me.x, me.z - meet.z) + look.yaw : null);
    screen.hint(hintFor({ rally, mine, inside, distance, served, reach: good, fall }));
    screen.radar({ ball, aim, landing: fall, players: [...cast.values()].map(seat => seat.place) });
  }
  function hintFor({ rally, mine, inside, distance, served, reach, fall }) {
    const touches = view.touches[teamOfMe()];
    if (view.phase === 'serve') return !myServe() || (session.lesson && charge === null) ? '' : toss ? texts.toss : charge === null ? texts.serve : texts.charging;
    if (me.dive > 0) return touches ? '' : texts.down;
    if (rally && !mine && !served && me.z < BLOCK.near && !touches && view.touches[1 - teamOfMe()] > 0 && me.y === 0) return texts.block;
    if (!rally || !mine || served) return '';
    if (!inside && touches === 0) return texts.leave;
    if (reach) return me.y > .22 && ball.y > 2.3 ? texts.air : texts.now;
    if (touches === 0 && me.y === 0 && fall.time < .75 && distance - PLAYER.reach > PLAYER.speed * fall.time * .8 && distance < DIVE.reach + 3) return texts.dive;
    if (distance > 1.1) return texts.run;
    return touches === 0 ? texts.first : me.y > .1 ? texts.air : texts.approach;
  }
  function score() {
    const team = teamOfMe(), rivals = view.players.filter(p => p[2] !== team), mates = view.players.filter(p => p[2] === team), server = view.server === session.id ? 'Sacas tú' : `Saca ${nameOf(view.server)}`, humans = view.players.filter(p => !p[3]).length;
    const touches = view.phase === 'rally' && !view.served ? view.touches[ball.z > 0 ? team : 1 - team] : 0, detail = view.phase === 'serve' ? server : view.phase === 'rally' ? (view.served ? 'Saque en juego' : touches ? `Toque ${Math.min(3, touches)} de 3` : 'Punto en juego') : view.phase === 'over' ? 'Partido terminado' : 'Punto';
    screen.score({ names: [mates.length > 1 ? 'Tu equipo' : 'Tú', rivals.length > 1 ? 'Rivales' : rivals[0]?.[1] ?? 'Rival'], score: [view.score[team], view.score[1 - team]], streaks: [team, 1 - team].map(side => (view.streak[0] === side ? view.streak[1] : 0)), serving: view.players.find(p => p[0] === view.server)?.[2] === team ? 0 : 1, info: session.online ? `${detail}, ${session.room ? `sala ${session.room}` : 'en línea'}, ${humans} de 10` : detail });
    over = view.phase === 'over' ? over + 1 / 60 : 0; screen.again(view.phase === 'over' && !session.online && over > 1);
  }

  function menuView(dt) {
    const angle = Math.sin(clock * .09) * .5 + .35, narrow = camera.aspect < 1;
    camera.position.set(Math.sin(angle) * 11.5, 3.1 + Math.sin(clock * .13) * .5, Math.cos(angle) * (narrow ? 15 : 12.5)); camera.lookAt(lookAt.set(-.5, 1.5, -1.5));
    for (const { model, demo } of cast.values()) if (demo) model.update(dt, demo);
    ball.set(0, 3.6 + Math.sin(clock * .8) * .25, .1);
  }
  const fovFor = () => (camera.aspect < 1 ? 84 : 72);
  return {
    scene, camera,
    update(dt) {
      clock += dt; screen.update(dt);
      if (!world) return;
      world.update(dt);
      for (const puff of puffs) if (puff.life > 0) { puff.life -= dt; puff.velocity.y -= 4.5 * dt; puff.sprite.position.addScaledVector(puff.velocity, dt); puff.sprite.scale.setScalar(puff.size * (1.8 - puff.life * 1.6)); puff.sprite.material.opacity = Math.max(0, puff.life * 1.5); puff.sprite.visible = puff.life > 0; }
      if (phase === 'play') {
        if (paused && !session.online) return;
        session.update(dt);
        if (!session) return;
        if (replay.active) watchReplay(dt);
        else { if (!readView(dt)) return; moveMe(dt); moveCamera(dt); sendReport(dt); guide(dt); score(); if (replay.isDue(clock)) startReplay(); }
      } else { menuView(dt); if (phase === 'joining') session?.update(dt); }
      ballModel.position.copy(ball);
      if (view && view.phase !== 'serve') { const spin = flight.length() * dt; if (spin > .001) ballModel.rotateOnWorldAxis(lookAt.set(flight.z, 0, -flight.x).normalize(), spin * 1.6); }
    },
    resize(w, h) { camera.aspect = w / h; camera.fov = fovFor(); camera.updateProjectionMatrix(); },
    dispose() { disposed = true; session?.close(); clearCast(); input.dispose(); screen.dispose(); sounds.close(); if (world) scene.remove(world.root); },
    debug: () => ({ phase, match: view?.phase, round, id: session?.id, online: session?.online, delay: session?.delay, score: view?.score, touches: view?.touches, server: view?.server, me: { ...me }, aim: { ...aim }, ball: ball.toArray(), flight: flight.toArray(), players: view?.players, charge, look: { ...look }, drift: { ...drift }, toss, paused, replaying: replay.active, streak: view?.streak, highlight: view?.highlight, room: session?.room, lesson: !!session?.lesson, contact: contact && { time: contact.time, kind: contact.kind }, moves: seats.map(({ id, state }) => state.move && [id, state.move.kind, state.move.time, state.move.point?.toArray()]).filter(Boolean), cue: cue.visible ? cue.scale.x : null, dive: me.dive, calls: assets.renderer.info.render.calls, triangles: assets.renderer.info.render.triangles })
  };
}
