import { BLOCK, CONTACT, DIVE, JUMP_SERVE, LEVELS, LOB, MATCH, REPLAY, SERVE, PLAYER, TICK, clamp, sideOf, isInside, stepBall, bounceBall, launchArc, launchSpike, inReach, isContact, techniqueOf, formation, tossPose } from './rules.js';
import { createBot } from './bot.js';
import { cleanLook } from './look.js';
import { GESTURE_REST, isGesture } from './gestures.js';
import { CAN_EMOTE, EMOTE_REST, isEmote } from './emotes.js';

const TEAM_SIZE = 2, FIRST_BOT = -10, COACH = 'Entrenador', BOT_NAMES = ['Bot Ola', 'Bot Sol', 'Bot Mar', 'Bot Sal'];
const LOBBY_COUNT = 3, REMATCH_WAIT = 1.5, POINT_KINDS = { spike: 'spikes', tip: 'spikes', block: 'blocks' };
const newTally = () => ({ aces: 0, spikes: 0, placed: 0, blocks: 0, errors: 0, dives: 0 });
const THRILLS = { spike: 2, block: 3, tip: 2, jump: 3, dive: 2.5 };

export function createMatch({ emit, random = Math.random, serveLimit = Infinity, restartAfter = Infinity, level = 'normal', duos = false, drill = false, points = MATCH.points, cap = MATCH.cap, rivals = [], lobby = false }) {
  const roster = new Map(), ball = { x: 0, y: 1, z: 8, vx: 0, vy: 0, vz: 0 };
  let nextOrder = 1, pending = 0, wait = 0, lastTouch = null, touchAt = 0, served = false, tossAt = null, lob = null, feed = null, rally = { touches: 0, thrill: 0, finish: '' }, calm = 2, highlight = false;
  let longest = 0, startedAt = 0, heat = 0;
  const turns = [0, 0], streak = { team: -1, count: 0 }, skipped = new Set();
  const match = {
    time: 0, round: 0, phase: 'idle', score: [0, 0], touches: [0, 0], server: null, winner: -1, ball, level,
    players: () => [...roster.values()], canTouch, touch, serve: throwUp, join, leave, report, press, release, step, snapshot, restart, dive, startToss, skip, practise, choose, ready, gesture, emote,
    setLevel(value) { if (LEVELS.includes(value)) match.level = value; },
    get lastTouch() { return lastTouch; }, get tossAge() { return tossAt === null ? null : match.time - tossAt; }, get humans() { return humans().length; }
  };
  const humans = () => match.players().filter(p => !p.bot);
  const teamOf = team => match.players().filter(p => p.team === team);

  function addPlayer(id, name, team, bot) {
    const player = { id, name, team, bot, order: nextOrder++, x: 0, y: 0, z: sideOf(team) * 5, vx: 0, vy: 0, vz: 0, aim: { x: 0, z: -sideOf(team) * 5 }, action: null, cooldown: 0, reportAt: 0, dive: 0, divedAt: -9, home: { x: 0, z: sideOf(team) * 5 }, look: '', ready: false, saidAt: -9, dancedAt: -9, tally: newTally() };
    roster.set(id, player);
    return player;
  }
  function smallerTeam() {
    const [first, second] = [0, 1].map(team => teamOf(team).filter(p => !p.bot).length);
    return first <= second ? 0 : 1;
  }
  function join(id, name, look) {
    if (humans().length >= MATCH.maxPlayers) return null;
    const before = humans().length, player = addPlayer(id, name, smallerTeam(), null);
    player.look = cleanLook(look);
    emit({ t: 'join', id, name });
    if (lobby && (!before || match.phase === 'lobby')) { if (!before) openLobby(); return player; }
    if (before < 2) { dropBots(); fillWithBots(); if (!drill) restart(); return player; }
    fillWithBots(); place(player);
    if (match.phase === 'serve' || !roster.has(match.server?.id)) startServe(match.server?.team ?? player.team);
    return player;
  }
  function leave(id) {
    const player = roster.get(id);
    if (!player) return;
    roster.delete(id);
    emit({ t: 'leave', id, name: player.name });
    if (!humans().length) { roster.clear(); match.phase = 'idle'; match.server = null; return; }
    if (match.phase === 'lobby') return;
    const alone = humans().length === 1;
    balance(); if (alone) dropBots(); fillWithBots();
    if (alone) restart();
    else if (!roster.has(match.server?.id) || match.phase === 'serve') startServe(match.server?.team ?? player.team);
  }
  function openLobby() {
    dropBots(); match.phase = 'lobby'; match.server = null; match.winner = -1; match.score = [0, 0]; streak.team = -1; streak.count = 0; wait = 0;
    for (const p of humans()) p.ready = false;
  }
  function roomIn(team, player) {
    const size = side => humans().filter(p => p !== player && p.team === side).length + (side === team ? 1 : 0);
    return size(team) <= TEAM_SIZE || size(team) - size(1 - team) < 2;
  }
  function choose(id, team) {
    const player = roster.get(id);
    if (!player || match.phase !== 'lobby' || (team !== 0 && team !== 1) || player.team === team || !roomIn(team, player)) return;
    player.team = team; player.ready = false;
  }
  function ready(id, on) {
    const player = roster.get(id);
    if (player && (match.phase === 'lobby' || match.phase === 'over')) player.ready = on;
  }
  function gesture(id, kind) {
    const player = roster.get(id);
    if (!player || !isGesture(kind) || match.time - player.saidAt < GESTURE_REST) return;
    player.saidAt = match.time;
    emit({ t: 'gesture', id, kind });
  }
  function emote(id, kind) {
    const player = roster.get(id);
    if (!player || !isEmote(kind) || !CAN_EMOTE.has(match.phase) || match.time - player.dancedAt < EMOTE_REST) return;
    player.dancedAt = match.time;
    emit({ t: 'emote', id, kind });
  }
  const allReady = () => humans().every(p => p.ready);
  function balance() {
    for (;;) {
      const groups = [0, 1].map(team => teamOf(team).filter(p => !p.bot)), big = groups[0].length > groups[1].length ? 0 : 1;
      if (groups[big].length - groups[1 - big].length < 2 || (lobby && groups[big].length <= TEAM_SIZE)) return;
      const moved = groups[big].sort((a, b) => b.order - a.order)[0];
      moved.team = 1 - big; moved.action = null; place(moved);
      emit({ t: 'team', id: moved.id, name: moved.name, team: moved.team });
    }
  }
  function dropBots() { for (const p of match.players()) if (p.bot) roster.delete(p.id); }
  function addBot(team, name) {
    let id = FIRST_BOT;
    while (roster.has(id)) id--;
    return addPlayer(id, name, team, createBot(random, () => match.level));
  }
  function fillWithBots() {
    const alone = humans().length === 1, size = drill || (alone && !duos) ? 1 : TEAM_SIZE;
    for (const team of [0, 1]) {
      const people = teamOf(team).filter(p => !p.bot).length, bots = teamOf(team).filter(p => p.bot);
      while (bots.length && people + bots.length > size) roster.delete(bots.pop().id);
      for (let count = people + bots.length; count < size; count++) addBot(team, drill ? COACH : team && rivals[count] ? rivals[count] : size === 1 ? 'Bot' : BOT_NAMES.find(name => !match.players().some(p => p.name === name)));
    }
  }
  function place(player, serving = false) {
    const mates = teamOf(player.team).filter(p => p !== match.server || p === player), side = sideOf(player.team);
    const spot = formation(Math.max(1, mates.length), Math.max(0, mates.indexOf(player)), serving);
    const everyone = teamOf(player.team), base = formation(everyone.length, everyone.indexOf(player), false);
    Object.assign(player, { x: spot.x * side, z: spot.z * side, y: 0, vx: 0, vy: 0, vz: 0, action: null, cooldown: 0, dive: 0, divedAt: -9, spawn: { x: spot.x * side, z: spot.z * side }, home: { x: base.x * side, z: base.z * side } });
  }
  function restart() {
    match.score = [0, 0]; match.winner = -1; turns[0] = turns[1] = 0; streak.team = -1; streak.count = 0; calm = 2; longest = 0; startedAt = match.time;
    for (const p of match.players()) { p.tally = newTally(); p.ready = false; }
    emit({ t: 'start' });
    startServe(random() < .5 ? 0 : 1);
  }
  function startServe(team) {
    balance(); fillWithBots();
    const candidates = teamOf(team).sort((a, b) => a.order - b.order);
    match.server = candidates[turns[team] % candidates.length]; match.phase = 'serve'; match.touches = [0, 0]; match.round++;
    wait = 0; lastTouch = null; served = false; tossAt = lob = null; highlight = false; skipped.clear(); rally = { touches: 0, thrill: 0, finish: '' };
    for (const p of match.players()) { place(p, p === match.server); p.bot?.rest(); }
    carryBall();
    emit({ t: 'serve', id: match.server.id, team });
  }
  function carryBall() {
    const p = match.server, side = sideOf(p.team);
    Object.assign(ball, { x: p.x - .17 * side, y: 1.36, z: p.z - .66 * side, vx: 0, vy: 0, vz: 0 });
  }
  const lead = () => match.score[humans()[0]?.team ?? 0] - match.score[1 - (humans()[0]?.team ?? 0)];
  function alertBots(from) { for (const p of match.players()) if (p.bot && p !== from) p.bot.notice(match.time, lead(), rally.touches); }

  function startToss(player) {
    if (match.phase !== 'serve' || player !== match.server || tossAt !== null || lob || player.action) return;
    tossAt = match.time;
    emit({ t: 'toss', id: player.id });
  }
  function followToss() {
    const p = match.server, side = sideOf(p.team), age = match.time - tossAt, pose = tossPose(age);
    p.y = pose.y; p.z = side * pose.z;
    Object.assign(ball, { x: p.x - .17 * side, y: pose.ballY, z: side * pose.ballZ, vx: 0, vy: 0, vz: 0 });
    if (age > JUMP_SERVE.limit) award(1 - p.team, 'toss', p);
  }
  function throwUp(player, aim, power) {
    if (match.phase !== 'serve' || player !== match.server || lob) return;
    if (tossAt !== null) return serve(player, aim, power);
    lob = { at: match.time, aim: player.bot ? aim : null, power };
  }
  function followLob() {
    const p = match.server, side = sideOf(p.team), age = match.time - lob.at;
    ball.y = 1.36 + LOB.lift * age - 5 * age * age; ball.vy = 0; ball.x = p.x - .17 * side * (1 - age); ball.z = p.z - LOB.ahead * side;
    if (age >= LOB.time) serve(p, lob.aim ?? p.aim, lob.power);
  }
  function serve(player, aim, power) {
    if (match.phase !== 'serve' || player !== match.server) return;
    const side = sideOf(player.team), jumped = tossAt !== null;
    let factor;
    if (jumped) {
      const miss = power - .5;
      Object.assign(ball, { y: JUMP_SERVE.height, z: side * tossPose(JUMP_SERVE.strike).ballZ });
      launchSpike(ball, aim.x, aim.z, JUMP_SERVE.speed);
      factor = Math.abs(miss) <= JUMP_SERVE.window ? 1 : 1 - (miss - Math.sign(miss) * JUMP_SERVE.window) * 2.2;
    } else {
      const miss = power - SERVE.sweet;
      ball.y = LOB.height; ball.z = player.z - LOB.ahead * side;
      launchArc(ball, aim.x, aim.z, 3.9);
      factor = 1 + (Math.abs(miss) <= SERVE.window ? 0 : (miss - Math.sign(miss) * SERVE.window) * .55);
    }
    ball.vx *= factor; ball.vy *= factor; ball.vz *= factor;
    match.phase = 'rally'; match.touches = [0, 0]; match.touches[player.team] = MATCH.touches; lastTouch = player; touchAt = match.time; served = true; tossAt = lob = null; player.action = null; player.cooldown = .6;
    rally.finish = jumped ? 'jump' : 'serve';
    alertBots(player);
    emit({ t: 'touch', at: [ball.x, ball.y, ball.z], id: player.id, kind: 'serve', jumped, perfect: factor === 1, team: player.team });
  }
  function canTouch(player) {
    if (match.phase !== 'rally' || player.cooldown > 0) return false;
    if (served && lastTouch?.team === player.team) return false;
    if (lastTouch?.team === player.team && match.time - touchAt < .4) return false;
    if (ball.z * sideOf(player.team) < (player.y > .2 ? -.25 : 0)) return false;
    return lastTouch !== player || ball.vy < 0;
  }
  function touch(player, wanted, quality, aim) {
    const team = player.team, side = sideOf(team), incoming = Math.hypot(ball.vx, ball.vy, ball.vz), rivalBall = lastTouch?.team !== team;
    if (rivalBall) match.touches = [0, 0];
    match.touches[team]++; served = false; rally.touches++; lastTouch = player; touchAt = match.time; player.cooldown = .35;
    for (const mate of teamOf(team)) mate.action = null;
    if (match.touches[team] > MATCH.touches) return award(1 - team, 'touches', player);
    const height = ball.y - player.y, high = player.y > .22 && ball.y > 2.2, last = match.touches[team] === MATCH.touches;
    if (wanted === 'block') return block(player, quality);
    let kind = high ? 'spike' : height > 1.55 ? 'finger' : 'bump';
    if (high && rivalBall && Math.abs(ball.z) < 1.1) kind = 'block';
    const spread = (1 - quality) * 1.5 + Math.max(0, incoming - 9) * .05, dx = (random() - .5) * 2 * spread, dz = (random() - .5) * 2 * spread;
    const lifting = wanted === 'set' && !last;
    if (wanted === 'dive') {
      kind = 'dive'; rally.thrill += THRILLS.dive; player.tally.dives++;
      if (last) launchArc(ball, aim.x * .5 + dx, -side * 5 + dz, 4.8);
      else launchArc(ball, clamp(ball.x * .5 + dx, -3, 3), side * (3 + dz * .4), 5.4);
    } else if (wanted === 'set' && high) {
      kind = 'tip';
      launchArc(ball, clamp(aim.x * .7 + ball.x * .3 + dx * .3, -3.7, 3.7), -side * (1.25 + Math.abs(dz) * .35), ball.y + .08);
    } else if (lifting) {
      const goalX = clamp(aim.x * .45 + ball.x * .4, -3, 3) + dx * .35, goalZ = side * (1.75 + Math.abs(dz) * .3);
      kind = height > 1.55 ? 'set' : 'dig';
      launchArc(ball, goalX, goalZ, 4.9);
    } else if (kind === 'spike' || kind === 'block') launchSpike(ball, aim.x + dx, aim.z + dz, kind === 'block' ? 11 : 12.5 + quality * 4.5);
    else launchArc(ball, aim.x + dx * .8, aim.z + dz * .8, 5 - quality * 1.3);
    rally.finish = kind;
    if (rivalBall || !lifting) alertBots(player);
    emit({ t: 'touch', at: [ball.x, ball.y, ball.z], id: player.id, kind, perfect: quality > .92, team });
  }
  function block(player, quality) {
    const side = sideOf(player.team), clean = quality > .4;
    if (clean) launchSpike(ball, clamp(ball.x + (random() - .5) * 2.4, -3.6, 3.6), -side * (1.4 + random() * 2), 9);
    else launchArc(ball, clamp(ball.x + (random() - .5) * 2, -3.6, 3.6), side * (2.4 + random() * 1.6), 4.8);
    rally.finish = 'block';
    alertBots(null);
    emit({ t: 'touch', at: [ball.x, ball.y, ball.z], id: player.id, kind: 'block', perfect: clean, team: player.team });
  }
  function dive(player) {
    if (match.phase !== 'rally' || player.y > .1 || match.time - player.divedAt < DIVE.rest) return false;
    player.divedAt = match.time; player.action = null;
    emit({ t: 'dive', id: player.id });
    return true;
  }
  const isDiving = p => match.time - p.divedAt < DIVE.active;
  function skip(id) {
    if (match.phase !== 'point' || !highlight) return;
    skipped.add(id);
    if (wait > 1 && humans().every(p => skipped.has(p.id))) startServe(pending);
  }
  function rateRally(reason) {
    const finish = reason === 'floor' || reason === 'ace' ? THRILLS[rally.finish] ?? 0 : 0;
    highlight = !drill && finish > 0 && ++calm > 2 && finish + rally.thrill + rally.touches * .5 >= 4.4;
    if (highlight) calm = 0;
  }
  function practise(kind, difficulty = 0) {
    feed = kind; heat = difficulty; match.level = 'easy';
    startServe(kind === 'serve' ? 0 : 1);
  }
  function throwBall() {
    const player = teamOf(0)[0], coach = teamOf(1)[0], attack = feed === 'spike';
    match.phase = 'rally'; ball.y = 2.1; lastTouch = attack ? { id: -2, team: 0 } : coach; touchAt = match.time;
    match.touches = [attack ? 1 : 0, 0];
    const drift = () => random() - .5;
    if (attack) launchArc(ball, .2 + drift() * 3.6 * heat, 1.9 - .4 * heat, 6.6 - heat); else launchArc(ball, clamp(player.x + drift() * (1.6 + 3.4 * heat), -3, 3), 4.7 + drift() * 3 * heat, 5.6 - 1.5 * heat);
    emit({ t: 'touch', at: [ball.x, ball.y, ball.z], id: coach.id, kind: 'finger', perfect: false, team: 1 });
  }
  function award(team, reason, by) {
    if (drill) { match.phase = 'point'; wait = 0; pending = team; return emit({ t: 'landed', team, reason, id: by?.id ?? -1 }); }
    rateRally(reason);
    credit(team, reason, by);
    streak.count = streak.team === team ? streak.count + 1 : 1; streak.team = team;
    match.score[team]++;
    const [mine, other] = [match.score[team], match.score[1 - team]], done = mine >= cap || (mine >= points && mine - other >= 2);
    if (match.server.team !== team) turns[team]++;
    match.phase = done ? 'over' : 'point'; match.winner = done ? team : -1; pending = team; wait = 0;
    emit({ t: 'point', team, reason, id: by?.id ?? -1, done, highlight, streak: streak.count, touches: rally.touches, ...(done && { summary: summary() }) });
  }
  function credit(team, reason, by) {
    longest = Math.max(longest, rally.touches);
    if (by?.tally) by.tally[by.team !== team ? 'errors' : reason === 'ace' ? 'aces' : POINT_KINDS[rally.finish] ?? 'placed']++;
  }
  const summary = () => ({ longest, seconds: Math.round(match.time - startedAt), players: match.players().map(p => [p.id, p.team, p.tally.aces, p.tally.spikes, p.tally.placed, p.tally.blocks, p.tally.errors, p.tally.dives]) });
  function land() {
    const inside = isInside(ball.x, ball.z), side = ball.z > 0 ? 0 : 1, last = lastTouch?.team ?? 0;
    emit({ t: 'ground', x: ball.x, z: ball.z, inside });
    if (!inside) return award(1 - last, 'out', lastTouch);
    award(1 - side, served && side !== last ? 'ace' : 'floor', lastTouch);
  }

  function timing(player) {
    const age = match.time - player.action.at, late = age < .05 ? Math.max(0, CONTACT[techniqueOf(player, ball)] - .12 - (ball.y - player.y)) : 0;
    return clamp(1 - Math.max(0, age - CONTACT.sharp) * 1.8 - late * .9, .42, 1);
  }
  function resolveBlocks() {
    for (const p of match.players()) {
      const side = sideOf(p.team);
      if (served || p.y < BLOCK.jump || match.touches[p.team] || p.z * side > BLOCK.near || ball.vz * side < 2 || Math.abs(p.z - ball.z) > BLOCK.gap || Math.abs(ball.z) > 1.1 || !canTouch(p)) continue;
      const wide = Math.abs(ball.x - p.x);
      if (wide < BLOCK.width && ball.y > BLOCK.low && ball.y < p.y + BLOCK.high) return touch(p, 'block', 1 - wide / BLOCK.width, p.aim);
    }
  }
  function resolveDives() {
    for (const p of match.players()) if (isDiving(p) && canTouch(p) && inReach(p, ball, true)) return touch(p, 'dive', .6, p.aim);
  }
  function resolveActions() {
    for (const p of match.players()) {
      if (p.bot || !p.action) continue;
      if (!p.action.held && match.time - p.action.at > CONTACT.keep) { p.action = null; continue; }
      if (match.phase === 'rally' && canTouch(p) && isContact(p, ball)) { touch(p, p.action.kind, timing(p), p.aim); return; }
    }
  }
  function report(id, state) {
    const p = roster.get(id);
    if (!p || state.round !== match.round) return;
    const side = sideOf(p.team), elapsed = Math.min(.5, match.time - p.reportAt), room = PLAYER.speed * 1.25 * elapsed + .35; p.reportAt = match.time;
    let dx = state.x - p.x, dz = state.z - p.z; const length = Math.hypot(dx, dz);
    if (length > room) { dx *= room / length; dz *= room / length; }
    p.x = clamp(p.x + dx, -7, 7); p.z = side * clamp((p.z + dz) * side, .4, 11); p.y = clamp(state.y, 0, 1.1);
    if (match.phase === 'serve' && p === match.server) { p.x = clamp(p.x, -3.6, 3.6); if (tossAt === null) { p.z = side * SERVE.spot; p.y = 0; } }
    p.vx = clamp(state.vx, -8, 8); p.vz = clamp(state.vz, -8, 8);
    p.aim = { x: clamp(state.aimX, -4.4, 4.4), z: -side * clamp(-side * state.aimZ, .8, 8.6) };
  }
  function press(id, kind) {
    const p = roster.get(id);
    if (!p || (match.phase === 'serve' && p === match.server && (tossAt !== null || lob))) return;
    if (kind === 'jump') startToss(p);
    else if (kind === 'dive') dive(p);
    else p.action = { kind, at: match.time, held: true };
  }
  function release(id, power) {
    const p = roster.get(id);
    if (!p) return;
    if (match.phase === 'serve' && p === match.server && (p.action || tossAt !== null)) return throwUp(p, p.aim, clamp(power, 0, 1));
    if (p.action) p.action.held = false;
  }

  function tick(dt) {
    match.time += dt; wait += dt;
    if (match.phase === 'idle') return;
    if (match.phase === 'lobby') { if (!allReady()) wait = 0; else if (wait > LOBBY_COUNT) restart(); return; }
    for (const p of match.players()) { p.cooldown -= dt; if (!drill) p.bot?.step(match, p, dt); }
    if (match.phase === 'serve') {
      if (tossAt !== null) return followToss();
      if (lob) return followLob();
      carryBall();
      if (drill && match.server.bot && wait > 1.2) return throwBall();
      if (!match.server.bot && wait > serveLimit) throwUp(match.server, match.server.aim, SERVE.sweet);
      return;
    }
    if (match.phase === 'rally') { resolveBlocks(); resolveDives(); }
    resolveActions();
    const event = stepBall(ball, dt);
    if (event === 'net') emit({ t: 'net', x: ball.x, y: ball.y });
    if (match.phase === 'rally') {
      if (event === 'under') award(1 - lastTouch.team, 'under', lastTouch);
      else if (event === 'ground') { land(); bounceBall(ball); }
      return;
    }
    if (event === 'ground') bounceBall(ball);
    if (match.phase === 'point' && !drill && wait > (highlight ? REPLAY.pause : MATCH.pause)) startServe(pending);
    if (match.phase === 'over' && Number.isFinite(restartAfter)) { if (allReady() && wait > REMATCH_WAIT) restart(); else if (wait > restartAfter) { if (lobby) openLobby(); else restart(); } }
  }
  let spare = 0;
  function step(dt) { for (spare += dt; spare >= TICK; spare -= TICK) tick(TICK); }
  function snapshot() {
    return {
      time: match.time, round: match.round, phase: match.phase, score: match.score, touches: match.touches, server: match.server?.id ?? -1, winner: match.winner, lastWinner: pending, served, streak: [streak.team, streak.count], highlight, lob: lob ? match.time - lob.at : -1, toss: tossAt === null ? -1 : match.time - tossAt, count: match.phase === 'lobby' && allReady() ? Math.max(1, Math.ceil(LOBBY_COUNT - wait)) : match.phase === 'over' && Number.isFinite(restartAfter) ? Math.max(0, Math.ceil(restartAfter - wait)) : 0,
      ball: [ball.x, ball.y, ball.z, ball.vx, ball.vy, ball.vz],
      players: match.players().map(p => [p.id, p.name, p.team, p.bot ? 1 : 0, p.x, p.y, p.z, p.vx, p.vz, p.action ? 1 : 0, p.spawn?.x ?? p.x, p.spawn?.z ?? p.z, match.time - p.divedAt < DIVE.time - .2 ? 1 : 0, p.look, p.ready ? 1 : 0])
    };
  }
  return match;
}
