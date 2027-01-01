import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { AHEAD, BALL_RADIUS, BLOCK, CONTACT, COURT, DIVE, GRAVITY, JUMP_SERVE, LOB, PLAYER, SERVE, clamp, contactAt, inReach, isInside, meterAt, movePlayer, predictFall, tossPose } from './volley/rules.js';
import { beachWorld } from './volley/beach.js';
import { makeAthletes } from './volley/athletes.js';
import { makeArms } from './volley/arms.js';
import { makeInput } from './volley/input.js';
import { makeHud } from './volley/hud.js';
import { makeSounds } from './volley/sounds.js';
import { lessonSession, onlineSession, practiceSession, soloSession } from './volley/session.js';
import { makeReplay } from './volley/replay.js';
import { hourOf, makeSettings } from './volley/settings.js';
import { DRILLS, MASTERY, REASONS, SKILL_OF, makeTexts } from './volley/texts.js';
import { CUP, CUP_POINTS } from './volley/cup.js';
import { BALLS, readLook } from './volley/look.js';
import { GESTURES } from './volley/gestures.js';
import { CAN_EMOTE, EMOTES } from './volley/emotes.js';
import { keyName } from './volley/keys.js';
import { PREPARE, lastsFor, stepOf } from './volley/moves.js';
import modelsUrl from '../../assets/models/volley.glb?url';
import '../../styles/volley.css';

const NAVY = 0x1b2440, CHARCOAL = 0x2b2320, EYE = 1.7, SUMMARY_DELAY = 1.6, OWN_EXTRA = 2, ROOM_LINK = /(?:^#|,)room-([A-Z0-9]{4})(?:,|$)/;
const PALETTES = {
  standard: { mate: 0x1f6fb5, rival: 0xd9482f, good: 0x5dff7a, warn: 0xffd451, bad: 0xff5a3c, radar: { mate: '#2f7fd0', rival: '#d9482f' } },
  clear: { mate: 0x0b6fb8, rival: 0xe08a00, good: 0x59b8ff, warn: 0xffffff, bad: 0xff9a1f, radar: { mate: '#0b6fb8', rival: '#e08a00' } }
};
const LOOK_SPEED = .0024, LOOK_LIMIT = { down: -1.1, up: 1.3 }, AIM_YAW = 1.3, GLANCE = { up: .34, down: .3, most: .75 }, LUNGE = { reach: { dive: .72, bump: .82, dig: .82, other: .74 }, most: .9, room: .56, back: .6 }, ASSIST = { time: .6, distance: 1.5, ground: 7, air: 2.6 }, AIM_PITCH = { short: -.45, deep: .1, start: -.12 }, ARC_STEPS = 32;
const TOSS_PITCH = .95, FOLLOW = { share: .35, yaw: .34, pitch: .26 }, CUE = { ahead: 1, spread: 2.6 }, STREAK = 3, STAGE = { angle: .45, most: 1.5, room: .8, height: 1.45, glide: .75, stray: .6, groove: .5, far: 16 };
let loading;
const loadModels = () => (loading ??= new GLTFLoader().loadAsync(modelsUrl).then(file => file.scene).catch(error => { loading = undefined; throw error; }));

export function volleyGame(hud, assets) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(74, 1, .04, 1200), settings = makeSettings(), { values } = settings, sounds = makeSounds(values), replay = makeReplay(camera);
  scene.background = new THREE.Color(0xbfe0ee); scene.add(camera);
  const sun = new THREE.DirectionalLight(), fill = new THREE.HemisphereLight(); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0004; sun.shadow.normalBias = .025;
  Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 60 });
  scene.add(sun, fill);

  let world, add, arms, ballModel, session = null, phase = 'loading', disposed = false, flip = 1, view = null, clock = 0, shake = 0, over = 0;
  const me = { x: 0, y: 0, z: 5, vx: 0, vy: 0, vz: 0 }, aim = { x: 0, z: -5.4 }, look = { yaw: 0, pitch: AIM_PITCH.start }, cast = new Map(), ball = new THREE.Vector3(0, BALL_RADIUS, 2), flight = new THREE.Vector3(), lookAt = new THREE.Vector3();
  let toss = null, wish = null, seats = [], rallyTouches = 0, armed = null, contact = null, lobAt = null, myMove = null; const lunge = new THREE.Vector3(), wanted = new THREE.Vector3(); const struck = new Map(), wrapAngle = angle => Math.atan2(Math.sin(angle), Math.cos(angle));
  let behind = null, mode = null, tab = 'play', doll = null, result = null, tray = null, preview = null, stage = null, roundAt = 0; const emotes = new Map(), drift = { yaw: 0, pitch: 0 };
  let round = -1, glide = null, charge = null, stepDistance = 0, crouch = 0;

  const palette = () => PALETTES[values.clearColors ? 'clear' : 'standard'], isPaused = () => phase === 'play' && (screen.sheet === 'pause' || screen.sheet === 'settings' || screen.upright);
  const screen = makeHud(hud, settings, {
    onSolo: () => begin('solo'), onCup: () => begin('cup'), onTrain: () => begin('lesson'), onPractice: drill => begin('practice', drill), onOnline: options => begin('online', options), onTab: openTab,
    onTurn: turnScreen, onPause: togglePause, onSettings: toggleSettings, onMute: () => changeSetting('muted', !values.muted), onChange: changeSetting, onRestart: restart, onMenu: () => toMenu(), onLeave: () => assets.quit(), onNext: playNext,
    onLeaveLesson: () => toMenu(), onSkipReplay: skipReplay, onTeam: team => session?.choose(team), onReady: on => session?.ready(on), onTray: open => screen.tray(open ? (session?.online ? 'gesture' : 'emote') : null), onGesture: sendGesture, onEmote: sendEmote, onPreview: kind => { preview = { kind, at: clock }; }
  });
  const input = makeInput(hud, values, { onPress: press, onRelease: release, onEscape: escape, onLooked: () => { settings.change('learned', { ...values.learned, look: 1 }); screen.arrange(); } });
  let texts = makeTexts(screen.touchScreen, values.keys);
  screen.apply(texts); screen.menu.open('play'); openMenu('Preparando la cancha…');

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
    ballModel = models.getObjectByName('match_ball').clone(true); ballModel.traverse(m => { m.castShadow = true; if (m.isMesh) m.material = m.material.clone(); }); scene.add(ballModel);
    add = makeAthletes(models, scene); arms = makeArms(models, camera, { skin: undefined, trim: undefined, jersey: palette().mate }); arms.body.visible = false;
    arms.paint(ownPaint()); paintBall(); openMenu(); followLink();
  }).catch(error => { if (!disposed) openMenu('No se pudo cargar la cancha. Vuelve al garaje y entra de nuevo.'); console.error(error); });

  function applyHour() {
    if (!world) return;
    const hour = world.setHour(hourOf(values.hour));
    scene.background = hour.sky; scene.environment = hour.environment; scene.environmentIntensity = hour.environmentStrength; scene.fog = new THREE.Fog(hour.haze, ...hour.fog);
    sun.color.set(hour.sun.color); sun.intensity = hour.sun.strength; sun.position.set(...hour.sun.from); fill.color.set(hour.fill.sky); fill.groundColor.set(hour.fill.ground); fill.intensity = hour.fill.strength; arc.material.color.set(hour.arc);
  }
  const ownPaint = () => { const { skin, trim } = readLook(values.look); return { skin, trim, jersey: palette().mate }; };
  function paintBall() {
    const { colors } = BALLS[values.ball], parts = ['ballyellow', 'ballblue', 'ballwhite'];
    ballModel?.traverse(m => { if (m.isMesh) m.material.color.set(colors[parts.indexOf(m.material.name)]); });
  }
  function repaintCast() {
    if (!add) return;
    arms.paint(ownPaint());
    if (phase === 'play') { clearCast(); readView(0); } else showCast();
  }
  function changeSetting(key, value) {
    settings.change(key, value);
    if (key === 'hour') applyHour(); else if (key === 'effects' || key === 'ambience' || key === 'muted') sounds.mix(); else if (key === 'ball') paintBall(); else if (key === 'look' || key === 'clearColors') repaintCast();
    if (key === 'keys') { input.refresh(); texts = makeTexts(screen.touchScreen, value); }
    screen.apply(texts);
  }
  function cover(name) {
    screen.show(name);
    if (phase !== 'play') return;
    input.enable(!name); if (!name) input.lock();
  }
  function turnScreen() { screen.arrange(); if (phase === 'play') input.enable(!screen.upright && !screen.sheet); }
  function toggleSettings() {
    if (screen.sheet === 'settings') return cover(behind);
    behind = screen.sheet; cover('settings');
  }
  function togglePause() {
    if (phase !== 'play' || replay.active) return;
    if (screen.sheet === 'settings') return toggleSettings();
    if (screen.sheet === 'pause') return cover(null);
    if (screen.sheet) return;
    const drill = session.lesson || session.drill;
    screen.pause({ title: 'Pausa', online: session.online, restart: session.online ? '' : drill ? 'Empezar de nuevo' : 'Reiniciar el partido', note: session.online ? 'El partido en línea sigue mientras tanto.' : drill ? '' : `${scoreText()}. Si sales, el partido se pierde.` });
    cover('pause');
  }
  function escape() {
    if (screen.cancelCapture()) return true;
    if (screen.sheet === 'settings') { toggleSettings(); return true; }
    if (phase === 'menu' || phase === 'loading') return false;
    if (phase !== 'play' || screen.sheet === 'summary') toMenu(); else if (replay.active) skipReplay(); else togglePause();
    return true;
  }
  const scoreText = () => (view ? `${view.score[flip > 0 ? 0 : 1]} a ${view.score[flip > 0 ? 1 : 0]}` : '0 a 0');
  function openMenu(text = '') { if (phase !== 'loading' || add) phase = 'menu'; screen.play(false); screen.menu.refresh(texts); screen.menu.status(text); screen.show('menu'); if (add) showCast(); }
  function toMenu(text = '') { closeSession(); openMenu(text); }
  function openTab(name) { tab = name; screen?.dressing(name === 'outfit'); }
  function followLink() {
    const room = location.hash.match(ROOM_LINK)?.[1];
    if (!room || phase !== 'menu') return;
    history.replaceState(null, '', location.pathname + location.search); screen.menu.invite(room);
  }
  addEventListener('hashchange', followLink);

  function clearCast() { for (const athlete of cast.values()) athlete.model.remove(); cast.clear(); doll?.remove(); doll = null; }
  function showCast() {
    clearCast();
    const { mate, rival } = palette(), dress = readLook(values.look);
    [[OWN_EXTRA, -1.6, 4.4, mate, NAVY, dress], [4, 1.8, 5.2, mate, NAVY], [3, -1.4, -4.6, rival, CHARCOAL], [6, 1.6, -3.8, rival, CHARCOAL]].forEach(([id, x, z, jersey, shorts, own]) => cast.set(id, { model: add({ id, name: '', jersey, shorts, dress: own }), demo: { x, y: 0, z, vx: 0, vz: 0, facing: z > 0 ? Math.PI : 0, mood: 'play' } }));
    doll = add({ id: 1, name: '', jersey: mate, shorts: NAVY, dress });
  }
  function begin(kind, options) {
    if (phase !== 'menu') return;
    sounds.start(); input.lock(); mode = kind;
    const { look, level, duos } = values;
    if (kind === 'solo') { session = soloSession('Tú', onEvent, { look, level, duos }); return enter(); }
    if (kind === 'cup') { const { level: rank, rivals, title } = CUP[values.cupRound]; session = soloSession('Tú', onEvent, { look, duos, level: rank, rivals, ...CUP_POINTS }); enter(); return screen.say(`${title}: a ${CUP_POINTS.points} puntos`, 3); }
    if (kind === 'lesson') { enter(); session = lessonSession('Tú', look, onEvent, onLesson); return; }
    if (kind === 'practice') { enter(); session = practiceSession('Tú', look, options, onEvent, onTry); return showTally(options, { good: 0, tries: 0, run: 0, best: 0 }); }
    phase = 'joining'; screen.menu.status('Conectando…');
    session = onlineSession({ ...options, look }, { onReady: () => (session.phase === 'lobby' ? openLobby() : enter()), onEvent, onRefused: reason => toMenu(refusal(reason)), onLost: () => toMenu(phase === 'joining' ? 'No se pudo conectar. Puedes jugar contra el bot.' : 'Se perdió la conexión.') });
  }
  function refusal({ t, max, room }) {
    if (t === 'missing') return `No hay ninguna sala con el código ${room}. Revísalo o crea una sala.`;
    if (t === 'busy') return 'Ahora no se pueden crear más salas. Prueba en un rato.';
    return `La sala está llena: ya hay ${max} personas. Prueba en un rato.`;
  }
  const leaveText = label => (screen.touchScreen ? label : `${label} (${keyName(values.keys.leave)})`);
  function onLesson({ step, state }) {
    if (state === 'started') screen.lesson({ ...texts.lessons[step], leave: leaveText('Saltar tutorial') });
    else if (state === 'finished') { settings.change('trained', true); toMenu(texts.finished); }
    else { screen.praise(state === 'passed' ? texts.passed : ''); if (state === 'failed') screen.say(texts.failed, 1.5); }
  }
  function showTally(drill, { good, tries, run, best }) {
    const tally = tries ? `Aciertos: ${good} de ${tries}. Racha: ${run}, mejor: ${best}.` : texts.drills[drill];
    screen.lesson({ title: `Práctica: ${DRILLS[drill].toLowerCase()}`, text: tally, leave: leaveText('Terminar') });
  }
  function onTry(tally, good) { showTally(session.drill, tally); if (good !== null) screen.praise(good ? texts.passed : ''); }
  function hideMatch() { clearCast(); input.enable(false); arms.body.visible = false; leaveStage(); emotes.clear(); charge = toss = wish = tray = result = null; me.dive = 0; if (replay.active) endReplay(); replay.clear(); hideMarkers(); }
  function enter() { clearCast(); phase = 'play'; round = -1; over = 0; rallyTouches = 0; view = result = null; replay.clear(); screen.menu.welcome(); screen.play(true, !!session?.online); screen.show(null); input.enable(true); arms.body.visible = true; }
  function openLobby() { hideMatch(); view = null; phase = 'lobby'; screen.play(false); showCast(); updateLobby(); screen.show('lobby'); }
  function updateLobby() {
    const { players, count } = session.state();
    screen.lobby({ room: session.room, count, self: session.id, players: players.map(p => ({ id: p[0], name: p[1], team: p[2], ready: !!p[14] })) });
  }
  function closeSession() { session?.close(); session = null; if (arms) hideMatch(); view = null; }
  function hideMarkers() { for (const part of [...markers, arc]) part.visible = false; screen.sight(false); screen.ballMark(null); screen.meter(null); }
  function restart() { if (replay.active) endReplay(); replay.clear(); result = null; session.restart(); cover(null); }

  const PARTS = [['Saques directos', 2], ['Remates ganadores', 3], ['Colocadas ganadoras', 4], ['Bloqueos ganadores', 5], ['Errores', 6], ['Planchas', 7]];
  function openSummary() {
    const { summary, winner } = result, team = teamOfMe(), won = winner === team, crowd = crowded(), cupWon = mode === 'cup' && won && values.cupRound === CUP.length - 1;
    const sum = (rows, at) => rows.reduce((total, line) => total + line[at], 0), self = summary.players.filter(p => p[0] === session.id), mates = summary.players.filter(p => p[1] === team), rivals = summary.players.filter(p => p[1] !== team);
    const groups = crowd ? [self, mates, rivals] : [self, rivals];
    let title = won ? (crowd ? 'Tu equipo ganó' : 'Ganaste') : 'Perdiste', next = 'Revancha';
    if (mode === 'cup') {
      const { title: stage } = CUP[values.cupRound];
      title = cupWon ? 'Ganaste la Copa del garaje' : won ? `Pasaste: ${stage.toLowerCase()}` : `Perdiste: ${stage.toLowerCase()}`; next = cupWon ? 'Jugar otra copa' : won ? `Jugar ${CUP[values.cupRound + 1].article} ${CUP[values.cupRound + 1].title.toLowerCase()}` : 'Repetir el partido';
      if (won) settings.change('cupRound', (values.cupRound + 1) % CUP.length);
      if (cupWon) settings.change('cups', values.cups + 1);
    }
    screen.summary({ trophy: cupWon, title, next, score: scoreText(), columns: crowd ? ['Tú', 'Tu equipo', 'Rivales'] : ['Tú', nameOf(rivals[0]?.[0]) || 'Rival'], rows: PARTS.map(([label, at]) => [label, ...groups.map(group => sum(group, at))]), longest: summary.longest, seconds: summary.seconds });
    screen.rematch('', false); result.shown = true; result.won = won; cover('summary');
  }
  function updateRematch() {
    const people = view.players.filter(p => !p[3]), voted = people.filter(p => p[14]).length, mine = !!people.find(p => p[0] === session.id)?.[14], after = session.room ? 'Vuelves a la sala' : 'Otro partido';
    screen.rematch(`${people.length > 1 && voted ? `Revancha: ${voted} de ${people.length}. ` : ''}${after} en ${view.count} s.`, mine);
  }
  function playNext() {
    if (session.online) return session.ready(true);
    if (mode !== 'cup' || !result.won) return restart();
    closeSession(); phase = 'menu'; begin('cup');
  }
  function sendEmote(kind) {
    screen.tray(null); tray = null;
    if (phase !== 'play' || !view || replay.active) return;
    if (screen.sheet === 'pause') cover(null);
    if (CAN_EMOTE.has(view.phase) && charge === null && !toss) session.emote(kind); else screen.say('Espera a que termine el punto para bailar.');
  }
  const danceOf = id => { const dance = emotes.get(id); return dance ? { kind: dance.kind, time: clock - dance.at } : null; };
  function takeStage() {
    if (stage) return;
    const base = myServe() ? 0 : look.yaw, away = screen.touchScreen ? 3.9 : 3.3; let angle = STAGE.angle;
    while (angle < STAGE.most && me.z - Math.cos(base + angle) * away < STAGE.room) angle += .05;
    stage = { angle: base + angle, away }; armed = null; hideMarkers(); arms.body.visible = false; camera.fov = camera.aspect < 1 ? 64 : 48; camera.updateProjectionMatrix(); cast.get(session.id)?.model.reveal(true);
  }
  function leaveStage() {
    emotes.delete(session?.id);
    if (!stage) return;
    stage = null; cast.get(session?.id)?.model.reveal(false); arms.body.visible = true; camera.fov = fovFor(); camera.updateProjectionMatrix();
  }
  function endDances() {
    for (const [id, { kind, at }] of emotes) {
      const place = cast.get(id)?.place, strayed = id !== session.id && clock - roundAt > STAGE.glide && place && place.speed > STAGE.stray;
      if (clock - at > EMOTES[kind].seconds || !CAN_EMOTE.has(view.phase) || strayed) { if (id === session.id) leaveStage(); else emotes.delete(id); }
    }
    if (stage && !emotes.has(session.id)) leaveStage();
  }
  function stageView() {
    camera.position.set(me.x - Math.sin(stage.angle) * stage.away, STAGE.height, me.z - Math.cos(stage.angle) * stage.away); camera.lookAt(lookAt.set(me.x, screen.touchScreen ? 1.3 : 1.05, me.z)); camera.updateMatrixWorld(true);
    screen.hint(hintText('dance'));
  }
  function grooveLevel() {
    if (phase === 'menu') return preview && EMOTES[preview.kind].music ? STAGE.groove : 0;
    if (phase !== 'play' || replay.active || (isPaused() && !session.online)) return 0;
    let level = 0;
    for (const [id, { kind }] of emotes) if (EMOTES[kind].music) { const place = cast.get(id)?.place; level = Math.max(level, id === session.id ? STAGE.groove : place ? STAGE.groove * .8 * clamp(1 - Math.hypot(place.x - me.x, place.z - me.z) / STAGE.far, .15, 1) : 0); }
    return level;
  }
  function sendGesture(kind) { screen.tray(null); if (phase !== 'play' || !session?.online) return; session.gesture(kind); if (screen.sheet === 'pause') cover(null); }

  const myServe = () => view?.phase === 'serve' && view.server === session?.id;
  function press(kind) {
    if (kind === 'settings') return void (phase === 'play' && !replay.active && toggleSettings());
    if (kind === 'pause') return togglePause();
    if (kind === 'leave') return void (phase === 'play' && (session?.lesson || session?.drill) && toMenu());
    if (phase !== 'play' || !view || screen.sheet) return;
    if (kind.startsWith('say')) { const picked = Number(kind.slice(3)); if (tray?.mode === 'emote') sendEmote(picked); else if (picked < GESTURES.length) sendGesture(picked); return; }
    if (kind === 'gesture' || kind === 'emote') { if (!tray && !replay.active && (kind === 'emote' || session.online)) { tray = { x: 0, z: 0, kind: null, mode: kind }; screen.tray(kind); } return; }
    if (replay.active) return skipReplay();
    if (stage) leaveStage();
    if (kind === 'enter' || view.phase === 'over') return;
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
    if (tray && kind === tray.mode) { const { kind: picked, mode: chosen } = tray; tray = null; screen.tray(null); if (picked !== null && !screen.sheet) (chosen === 'emote' ? sendEmote : sendGesture)(picked); return; }
    if (phase !== 'play' || !session || (kind !== 'hit' && kind !== 'set') || toss) return;
    if (charge !== null) { const held = clock - charge; charge = null; sendReport(1); return session.release(held < SERVE.tap ? SERVE.sweet : meterAt(held)); }
    session.release(0);
  }
  function sendReport(dt) { session.report({ dt, round, x: me.x * flip, y: me.y, z: me.z * flip, vx: me.vx * flip, vz: me.vz * flip, aimX: aim.x * flip, aimZ: aim.z * flip }); }

  const nameOf = id => view?.players.find(p => p[0] === id)?.[1] ?? '', teamOfMe = () => (flip > 0 ? 0 : 1), crowded = () => view.players.length > 2;
  const praises = { block: '¡Bloqueo!', dive: '¡Qué salvada!' };
  function learn(event) {
    const skills = [SKILL_OF[event.kind], event.jumped && 'jump'].filter(Boolean), learned = { ...values.learned };
    for (const skill of skills) learned[skill] = Math.min(99, (learned[skill] ?? 0) + 1);
    settings.change('learned', learned);
  }
  const verdict = won => (crowded() ? (won ? '¡Tu equipo ganó el partido!' : 'Ganaron los rivales.') : won ? '¡Ganaste el partido!' : 'Perdiste el partido.');
  function onEvent(event) {
    const own = event.id === session?.id, pan = clamp((ball.x - me.x) * .12, -1, 1);
    if (event.t === 'touch') {
      const hard = event.kind === 'spike' || event.kind === 'block' || event.kind === 'serve', gain = own ? 1 : clamp(1 - Math.abs(ball.z - me.z) * .035, .35, 1);
      sounds.play(hard ? 'spike' : event.kind === 'finger' || event.kind === 'set' ? 'finger' : 'bump', gain, .94 + Math.random() * .12, own ? 0 : pan);
      struck.set(event.id, { kind: event.kind, at: clock, point: new THREE.Vector3(event.at[0] * flip, event.at[1], event.at[2] * flip) });
      if (own) { learn(event); armed = null; shake = hard ? .5 : .2; if (!session.lesson && (praises[event.kind] || (event.perfect && (event.kind !== 'serve' || event.jumped)))) screen.praise(praises[event.kind] ?? (event.jumped ? '¡Qué saque!' : '¡Perfecto!')); }
      replay.note({ id: event.id, kind: event.kind, hard });
      rallyTouches = event.kind === 'serve' ? 1 : rallyTouches + 1; reactToRally(event.kind);
    } else if (event.t === 'net') { sounds.play('net', .8, 1, pan); world.net.strike(event.x * flip, event.y, Math.sign(ball.z) || 1); }
    else if (event.t === 'ground') { sounds.play('sand', .8, 1, pan); kickSand(event.x * flip, event.z * flip, 12, 1.1); }
    else if (event.t === 'dive') { if (!own) kickSand((cast.get(event.id)?.place.x ?? 0), (cast.get(event.id)?.place.z ?? 0), 10, .9); sounds.play('sand', own ? .7 : .4, 1.2, own ? 0 : pan); }
    else if (event.t === 'serve') { rallyTouches = 0; world.crowd.tense(0); if (!session?.lesson && !session?.drill) sounds.play('whistle', .35); }
    else if (event.t === 'point' && view) {
      const won = event.team === teamOfMe(), whose = won ? (crowded() ? 'Punto para tu equipo.' : 'Punto tuyo.') : crowded() ? 'Punto para los rivales.' : `Punto para ${view.players.find(p => p[2] !== teamOfMe())?.[1] ?? 'el rival'}.`;
      screen.say(event.done ? verdict(won) : `${REASONS[event.reason]} ${whose}`, event.done ? 3 : 2.3);
      if (event.done) result = { summary: event.summary, winner: event.team, shown: false };
      sounds.play('whistle', .45, 1.04); sounds.play(won ? 'cheer' : 'sigh', won ? .75 : .6); world.crowd.cheer(won ? 1 : .35);
      world.crowd.tense(0);
      if (event.streak >= STREAK) { world.crowd.wave(); sounds.play('clap', won ? .7 : .4); }
      if (event.highlight) replay.plan(clock);
    } else if (event.t === 'join' && session?.online && !own && view) screen.say(`${event.name} entró a la partida.`);
    else if (event.t === 'gesture' && view && phase === 'play') { const text = GESTURES[event.kind]; if (!own) cast.get(event.id)?.model.say(text); screen.say(`${own ? 'Tú' : nameOf(event.id)}: ${text}`, 1.8); }
    else if (event.t === 'emote' && view && phase === 'play' && !(own && replay.active)) {
      emotes.set(event.id, { kind: event.kind, at: clock });
      if (own) { takeStage(); settings.change('learned', { ...values.learned, dance: Math.min(99, (values.learned.dance ?? 0) + 1) }); }
    }
    else if (event.t === 'leave' && !own && phase === 'play') screen.say(`${event.name} salió de la partida.`);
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
    leaveStage();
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
    if (view.round !== round) { round = view.round; roundAt = clock; if (result) { result = null; over = 0; } if (screen.sheet === 'summary') cover(null); glide = { x: me.x, z: Math.max(.4, me.z), toX: self[10] * flip, toZ: self[11] * flip, time: 0 }; charge = toss = wish = armed = null; struck.clear(); me.y = me.vy = me.vx = me.vz = me.dive = 0; glide.yaw = look.yaw; glide.turn = wrapAngle(Math.atan2(glide.toX, glide.toZ + 4.5) - look.yaw); glide.pitch = look.pitch; }
    endDances();
    if (view.phase === 'serve' && emotes.has(view.server)) { const host = view.players.find(p => p[0] === view.server), own = view.server === session.id, side = own ? 1 : Math.sign(host[6] * flip) || 1; ball.set((own ? me.x : host[4] * flip) + .62, BALL_RADIUS, (own ? me.z : host[6] * flip) - .1 * side); }
    if (view.lob >= 0) lobAt ??= clock - view.lob; else lobAt = null;
    if (armed && clock - armed.at > CONTACT.keep && !input.held[armed.kind]) armed = null;
    const mine = view.players.find(p => p[0] === session.id)[2], bodies = view.players.map(p => (p[0] === session.id ? { ...me, id: p[0] } : { id: p[0], x: p[4] * flip, y: p[5], z: p[6] * flip }));
    const falling = view.phase === 'rally' ? predictFall(ballState()) : null, receiver = falling && !view.served ? receiverOf(falling, bodies) : falling && Math.sign(falling.z) === Math.sign(flight.z) ? receiverOf(falling, bodies) : null, ready = falling && falling.z > 0 && !(view.served && flight.z < 0);
    contact = ready ? comingContact(me, view.touches[mine]) : null;
    if (contact && me.dive > 0) contact.kind = 'dive';
    if (contact?.kind === 'spike' && armed?.kind === 'set') contact.kind = 'tip';
    const here = new Set(); seats = [];
    for (const [id, name, team, bot, px, py, pz, pvx, pvz, action, , , down, outfit] of view.players) {
      const own = id === session.id, ally = team === self[2]; here.add(id);
      let seat = cast.get(id);
      if (seat && seat.ally !== ally) { seat.model.remove(); cast.delete(id); seat = null; }
      if (!seat) { seat = { ally, model: add({ id, name, jersey: ally ? palette().mate : palette().rival, shorts: ally ? NAVY : CHARCOAL, ghost: own, dress: readLook(outfit) }) }; cast.set(id, seat); }
      const body = own ? me : { x: px * flip, y: py, z: pz * flip, vx: pvx * flip, vz: pvz * flip }, facing = body.z > 0 ? Math.PI : 0, lift = body.y - (seat.height ?? 0), serving = view.phase === 'serve' && view.server === id, ended = view.phase === 'point' || view.phase === 'over';
      seat.team = team; seat.bot = bot; seat.place = { x: body.x, z: body.z, self: own, mate: ally, speed: Math.hypot(body.vx, body.vz) };
      seat.height = body.y;
      const move = moveOf({ ...body, id }, team, own, own ? !!armed : bot || action, own ? !!contact : id === receiver);
      if (own) myMove = move;
      const inAir = body.y > .12 && Math.abs(body.z) < BLOCK.near && view.phase === 'rally' && !view.served && !view.touches[team];
      const state = { x: body.x, y: body.y, z: body.z, vx: body.vx, vz: body.vz, facing: own && !serving ? look.yaw + Math.PI : facing, mood: serving ? 'serve' : ended ? (team === view.lastWinner ? 'cheer' : 'sad') : 'play', charging: !!action, blocking: inAir, rising: lift > .002, diving: own ? me.dive > .2 : !!down, away: Math.hypot(body.x - me.x, body.z - me.z), move, emote: danceOf(id), ball: { x: ball.x, y: ball.y, z: ball.z } };
      seat.model.update(dt, state); seats.push({ id, state });
    }
    for (const [id, seat] of cast) if (!here.has(id)) { seat.model.remove(); cast.delete(id); }
    replay.record(clock, ball, seats);
    return true;
  }

  function moveMe(dt) {
    let taken = input.takeAim(dt);
    if (tray) { tray.x = clamp(tray.x + taken.x, -140, 140); tray.z = clamp(tray.z + taken.z, -90, 90); if (tray.kind !== null || Math.hypot(tray.x, tray.z) > 24) tray.kind = screen.pickFrom(tray); taken = { x: 0, z: 0 }; }
    if (stage) { stage.angle -= taken.x * LOOK_SPEED; taken = { x: 0, z: 0 }; const pushed = input.move(); if (Math.hypot(pushed.x, pushed.z) > .2) leaveStage(); }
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
    else if (values.follow && view.phase === 'rally') {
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
    cue.position.copy(ball); cue.quaternion.copy(camera.quaternion); cue.scale.setScalar(1 + Math.max(0, time) * CUE.spread); cue.material.color.set(exact ? palette().good : 0xffffff);
  }

  function guide(dt) {
    const rally = view.phase === 'rally', body = { x: me.x, y: me.y, z: me.z }, state = { x: ball.x, y: ball.y, z: ball.z, vx: flight.x, vy: flight.y, vz: flight.z };
    const fall = rally ? predictFall(state) : null, mine = fall && fall.z > 0, meet = mine ? predictFall(state, 1.2) : null, inside = fall && isInside(fall.x, fall.z), served = view.served && flight.z < 0;
    const reach = rally && ball.z > (me.y > .2 ? -.25 : 0) && inReach(body, ball) && !served && (view.touches[teamOfMe()] === 0 || flight.y < 0), distance = meet ? Math.hypot(meet.x - me.x, meet.z - me.z) : 0;
    landing.visible = closing.visible = !!fall;
    if (fall) {
      const { good: near, warn, bad } = palette(), color = !inside ? bad : mine ? (distance < 1 ? near : warn) : 0xffffff;
      landing.position.x = closing.position.x = fall.x; landing.position.z = closing.position.z = fall.z; landing.material.color.set(color); closing.material.color.set(color); closing.scale.setScalar(.38 + fall.time * 1.1);
    }
    const tossLeft = toss && toss.struck === null ? JUMP_SERVE.strike - (clock - toss.at) : null, near = contact && contact.time < CUE.ahead && Math.hypot(contact.x - me.x, contact.z - me.z) < 2.4 ? contact.time : null, good = reach && near !== null && near < CONTACT.sharp;
    showCue(tossLeft ?? near, tossLeft === null ? good : Math.abs(tossLeft) <= JUMP_SERVE.window);
    target.visible = view.phase !== 'over' && view.phase !== 'point'; target.position.x = aim.x; target.position.z = aim.z;
    const playing = view.phase === 'rally' || (view.phase === 'serve' && myServe());
    arc.visible = playing; if (playing) drawArc(reach || view.phase === 'serve' ? ball : { x: me.x, y: me.y + 2.1, z: me.z - .5 });
    screen.sight(view.phase !== 'over', sightPlace()); screen.ballMark(rally ? ballBearing() : null);
    halo.visible = good || (tossLeft !== null && Math.abs(tossLeft) <= JUMP_SERVE.window); if (halo.visible) { halo.material.color.set(palette().good); halo.position.copy(ball); halo.quaternion.copy(camera.quaternion); }
    const stance = me.dive > .2 ? 'slide' : me.dive > 0 ? 'push' : view.phase === 'serve' && myServe() ? 'hold' : view.phase === 'point' && view.lastWinner === teamOfMe() ? 'joy' : me.y > .12 && !myMove ? 'float' : 'rest';
    const move = blocking() && myMove?.kind !== 'block' ? { kind: 'block', time: -.12 } : myMove, bend = move?.time < 0 ? { bump: .3, finger: .14 }[move.kind] ?? 0 : 0;
    crouch += ((me.dive > .2 ? 1.15 : bend) - crouch) * Math.min(1, dt * (me.dive > .2 ? 12 : 10));
    arms.update(dt, { stance, move, yaw: look.yaw, speed: Math.hypot(me.vx, me.vz) });
    input.setAirborne(me.y > .22 && view.phase === 'rally');
    screen.meter(charge === null ? null : meterAt(Math.max(0, clock - charge)));
    screen.arrow(rally && mine && inside && !served && !reach && distance > 1.1 ? Math.atan2(meet.x - me.x, me.z - meet.z) + look.yaw : null);
    screen.hint(hintText(hintFor({ rally, mine, inside, distance, served, reach: good, fall })));
    screen.radar({ colors: palette().radar, ball, aim, landing: fall, players: [...cast.values()].map(seat => seat.place) });
  }
  const known = key => { const [skill, times] = MASTERY[key]; return (values.learned[skill] ?? 0) >= times; };
  function hintText(key) {
    if (!key || (!session.lesson && (values.hints === 'never' || (values.hints === 'learn' && known(key))))) return '';
    return texts.hints[key];
  }
  function hintFor({ rally, mine, inside, distance, served, reach, fall }) {
    const touches = view.touches[teamOfMe()];
    if (view.phase === 'serve') return !myServe() || ((session.lesson || session.drill) && charge === null) ? '' : toss ? 'toss' : charge !== null ? 'charging' : !session.lesson && known('serve') && !known('serveJump') ? 'serveJump' : 'serve';
    if (me.dive > 0) return touches ? '' : 'down';
    if (rally && !mine && !served && me.z < BLOCK.near && !touches && view.touches[1 - teamOfMe()] > 0 && me.y === 0) return 'block';
    if (!rally || !mine || served) return '';
    if (!inside && touches === 0) return 'leave';
    if (reach) return me.y > .22 && ball.y > 2.3 ? 'air' : 'now';
    if (touches === 0 && me.y === 0 && fall.time < .75 && distance - PLAYER.reach > PLAYER.speed * fall.time * .8 && distance < DIVE.reach + 3) return 'dive';
    if (distance > 1.1) return 'run';
    return touches === 0 ? 'first' : me.y > .1 ? 'air' : 'approach';
  }
  function score(dt) {
    const team = teamOfMe(), rivals = view.players.filter(p => p[2] !== team), mates = view.players.filter(p => p[2] === team), server = view.server === session.id ? 'Sacas tú' : `Saca ${nameOf(view.server)}`, humans = view.players.filter(p => !p[3]).length;
    const touches = view.phase === 'rally' && !view.served ? view.touches[ball.z > 0 ? team : 1 - team] : 0, detail = view.phase === 'serve' ? server : view.phase === 'rally' ? (view.served ? 'Saque en juego' : touches ? `Toque ${Math.min(3, touches)} de 3` : 'Punto en juego') : view.phase === 'over' ? 'Partido terminado' : 'Punto';
    screen.score({ names: [mates.length > 1 ? 'Tu equipo' : 'Tú', rivals.length > 1 ? 'Rivales' : rivals[0]?.[1] ?? 'Rival'], score: [view.score[team], view.score[1 - team]], streaks: [team, 1 - team].map(side => (view.streak[0] === side ? view.streak[1] : 0)), serving: view.players.find(p => p[0] === view.server)?.[2] === team ? 0 : 1, info: mode === 'cup' ? `${CUP[values.cupRound].title}. ${detail}` : session.online ? `${detail}, ${session.room ? `sala ${session.room}` : 'en línea'}, ${humans} de 10` : detail });
    over = view.phase === 'over' ? over + dt : 0;
    if (result && !result.shown && over > SUMMARY_DELAY && !stage && !screen.sheet) openSummary();
    if (result?.shown && session.online) updateRematch();
  }

  function dollView(dt) {
    const wide = camera.aspect > 1.1;
    camera.position.set(0, 1.45, 8.3); camera.lookAt(lookAt.set(wide ? .95 : 0, wide ? 1.05 : .12, 5.4));
    cast.get(OWN_EXTRA).model.holder.visible = false; doll.holder.visible = true;
    if (preview && clock - preview.at > EMOTES[preview.kind].seconds) preview = null;
    doll.update(dt, { x: 0, y: 0, z: 5.4, vx: 0, vz: 0, facing: preview ? .15 : Math.sin(clock * .55) * .65, mood: 'stand', emote: preview && { kind: preview.kind, time: clock - preview.at } });
  }
  function menuView(dt) {
    for (const { model, demo } of cast.values()) if (demo) model.update(dt, demo);
    if (doll) doll.holder.visible = false;
    if (doll && phase === 'menu' && tab === 'outfit' && screen.sheet === 'menu') { ball.set(.75, BALL_RADIUS, 5.9); return dollView(dt); }
    preview = null;
    const angle = Math.sin(clock * .09) * .5 + .35, narrow = camera.aspect < 1;
    camera.position.set(Math.sin(angle) * 11.5, 3.1 + Math.sin(clock * .13) * .5, Math.cos(angle) * (narrow ? 15 : 12.5)); camera.lookAt(lookAt.set(-.5, 1.5, -1.5));
    ball.set(0, 3.6 + Math.sin(clock * .8) * .25, .1);
  }
  const fovFor = () => (camera.aspect < 1 ? 84 : 72);
  return {
    scene, camera,
    update(dt) {
      clock += dt; screen.update(dt);
      if (!world) return;
      world.update(dt); sounds.groove(grooveLevel());
      for (const puff of puffs) if (puff.life > 0) { puff.life -= dt; puff.velocity.y -= 4.5 * dt; puff.sprite.position.addScaledVector(puff.velocity, dt); puff.sprite.scale.setScalar(puff.size * (1.8 - puff.life * 1.6)); puff.sprite.material.opacity = Math.max(0, puff.life * 1.5); puff.sprite.visible = puff.life > 0; }
      if (phase === 'play') {
        if (isPaused() && !session.online) return;
        session.update(dt);
        if (!session) return;
        if (session.phase === 'lobby') return openLobby();
        if (replay.active) watchReplay(dt);
        else { if (!readView(dt)) return; moveMe(dt); if (stage) stageView(); else moveCamera(dt); sendReport(dt); if (!stage) guide(dt); score(dt); if (replay.isDue(clock)) startReplay(); }
      } else { menuView(dt); if (phase === 'joining' || phase === 'lobby') session?.update(dt); if (phase === 'lobby' && session) { if (session.phase === 'lobby') updateLobby(); else enter(); } }
      ballModel.position.copy(ball);
      if (view && view.phase !== 'serve') { const spin = flight.length() * dt; if (spin > .001) ballModel.rotateOnWorldAxis(lookAt.set(flight.z, 0, -flight.x).normalize(), spin * 1.6); }
    },
    resize(w, h) { camera.aspect = w / h; camera.fov = fovFor(); camera.updateProjectionMatrix(); },
    dispose() { disposed = true; removeEventListener('hashchange', followLink); session?.close(); clearCast(); input.dispose(); screen.dispose(); sounds.close(); if (world) scene.remove(world.root); },
    debug: () => ({ phase, match: view?.phase, round, id: session?.id, online: session?.online, delay: session?.delay, score: view?.score, touches: view?.touches, server: view?.server, me: { ...me }, aim: { ...aim }, ball: ball.toArray(), flight: flight.toArray(), players: view?.players, charge, look: { ...look }, drift: { ...drift }, toss, paused: isPaused(), sheet: screen.sheet, mode, replaying: replay.active, stage: !!stage, emotes: [...emotes].map(([id, { kind }]) => [id, kind]), preview: preview?.kind ?? null, streak: view?.streak, highlight: view?.highlight, room: session?.room, lesson: !!session?.lesson, contact: contact && { time: contact.time, kind: contact.kind }, moves: seats.map(({ id, state }) => state.move && [id, state.move.kind, state.move.time, state.move.point?.toArray()]).filter(Boolean), cue: cue.visible ? cue.scale.x : null, dive: me.dive, calls: assets.renderer.info.render.calls, triangles: assets.renderer.info.render.triangles })
  };
}
