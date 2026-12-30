export const COURT = { halfWidth: 4, halfLength: 8, netTop: 2.43, netBottom: 1.43, netHalf: 4.4 };
export const BALL_RADIUS = .15, GRAVITY = 10, TICK = 1 / 120;
export const PLAYER = { speed: 6.4, jump: 4.5, eye: 1.7, reach: 1.3, high: 2.7, low: .1, margin: 3 };
export const SERVE = { spot: 8.5, sweet: .72, window: .08, tap: .14 };
export const MATCH = { points: 11, cap: 15, touches: 3, maxPlayers: 10, pause: 2.4 };
export const DIVE = { time: .95, slide: .36, speed: 7.8, reach: 1.65, high: 1.3, active: .5, rest: 1.25 };
export const BLOCK = { width: .72, gap: .8, near: 1.6, high: 2.6, low: 2.15, jump: .25 };
export const CONTACT = { bump: 1.12, finger: 1.84, air: 2.03, near: .85, fast: 6.5, sharp: .2, early: .45, keep: .5 };
export const AHEAD = { bump: .56, finger: .46, air: .52 };
export const LOB = { time: .32, lift: 3.8, height: 2.06, ahead: .56 };
export const JUMP_SERVE = { takeoff: .62, strike: 1.07, window: .07, earliest: .5, limit: 1.9, run: .35, height: 3.05, lift: 6.93, speed: 21 };
export const REPLAY = { delay: 1.2, before: 2.2, after: .25, rate: .5, pause: 6.4 };
export const LEVELS = ['easy', 'normal', 'hard'];

export const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
export const sideOf = team => (team === 0 ? 1 : -1);
export const isInside = (x, z) => Math.abs(x) <= COURT.halfWidth + BALL_RADIUS && Math.abs(z) <= COURT.halfLength + BALL_RADIUS;

export function stepBall(ball, dt) {
  const before = ball.z;
  ball.vy -= GRAVITY * dt;
  ball.x += ball.vx * dt; ball.y += ball.vy * dt; ball.z += ball.vz * dt;
  const crossing = Math.sign(before) !== Math.sign(ball.z) && before !== 0;
  if ((crossing || Math.abs(ball.z) < BALL_RADIUS) && Math.abs(ball.x) < COURT.netHalf) {
    if (ball.y > COURT.netBottom - BALL_RADIUS && ball.y < COURT.netTop + BALL_RADIUS) return hitNet(ball, Math.sign(before) || 1);
    if (crossing && ball.y <= COURT.netBottom) return 'under';
  }
  if (ball.y <= BALL_RADIUS && ball.vy < 0) return 'ground';
  return null;
}

function hitNet(ball, side) {
  const speed = Math.hypot(ball.vx, ball.vy, ball.vz);
  if (ball.y > COURT.netTop) {
    ball.y = COURT.netTop + BALL_RADIUS + .01;
    ball.vy = Math.abs(ball.vy) * .35 + 1.1; ball.vz *= .6; ball.vx *= .8;
  } else {
    ball.z = side * (BALL_RADIUS + .01);
    ball.vz = side * Math.max(.5, Math.abs(ball.vz) * .18); ball.vx *= .4; ball.vy *= .5;
  }
  return speed > .8 ? 'net' : null;
}

export function bounceBall(ball) {
  ball.y = BALL_RADIUS;
  ball.vy = Math.abs(ball.vy) * .32; ball.vx *= .5; ball.vz *= .5;
  if (ball.vy < .5) ball.vy = ball.vx = ball.vz = 0;
}

export function predictFall(ball, height = BALL_RADIUS) {
  const ghost = { ...ball };
  let time = 0;
  while (time < 6) {
    const event = stepBall(ghost, 1 / 60);
    time += 1 / 60;
    if (event === 'ground' || (ghost.vy < 0 && ghost.y <= height)) break;
  }
  return { x: ghost.x, y: ghost.y, z: ghost.z, time };
}

function clearsNet(ball, vy, vz, targetZ, margin) {
  if (Math.sign(targetZ) === Math.sign(ball.z)) return true;
  const time = -ball.z / vz;
  return ball.y + vy * time - GRAVITY * time * time / 2 > COURT.netTop + BALL_RADIUS + margin;
}

export function launchArc(ball, x, z, apex) {
  let top = Math.max(apex, ball.y + .3);
  for (; top < 12; top += .15) {
    const vy = Math.sqrt(2 * GRAVITY * (top - ball.y)), time = vy / GRAVITY + Math.sqrt(2 * (top - BALL_RADIUS) / GRAVITY);
    const vx = (x - ball.x) / time, vz = (z - ball.z) / time;
    if (clearsNet(ball, vy, vz, z, .22)) { Object.assign(ball, { vx, vy, vz }); return time; }
  }
  return 0;
}

export function launchSpike(ball, x, z, speed) {
  const distance = Math.hypot(x - ball.x, z - ball.z);
  for (let time = Math.max(.32, distance / speed); time < 1.5; time += .02) {
    const vy = (BALL_RADIUS - ball.y + GRAVITY * time * time / 2) / time, vz = (z - ball.z) / time;
    if (clearsNet(ball, vy, vz, z, .06)) { Object.assign(ball, { vx: (x - ball.x) / time, vy, vz }); return time; }
  }
  return launchArc(ball, x, z, 3.4);
}

function slide(player, dt) {
  player.dive -= dt;
  const gliding = DIVE.time - player.dive < DIVE.slide, brake = Math.exp(-dt * 9);
  player.vx = gliding ? player.diveX * DIVE.speed : player.vx * brake; player.vz = gliding ? player.diveZ * DIVE.speed : player.vz * brake;
  player.x = clamp(player.x + player.vx * dt, -COURT.halfWidth - PLAYER.margin, COURT.halfWidth + PLAYER.margin);
  player.z = clamp(player.z + player.vz * dt, .4, COURT.halfLength + PLAYER.margin);
  return null;
}

export function movePlayer(player, input, dt) {
  if (input.dive && player.y === 0 && !(player.dive > 0)) { const size = Math.hypot(input.dive.x, input.dive.z) || 1; player.dive = DIVE.time; player.diveX = input.dive.x / size; player.diveZ = input.dive.z / size; }
  if (player.dive > 0) return slide(player, dt);
  const length = Math.hypot(input.x, input.z), scale = length > 1 ? 1 / length : 1;
  const grip = player.y > 0 ? 2.5 : 11, ease = Math.min(1, dt * grip);
  player.vx += (input.x * scale * PLAYER.speed - player.vx) * ease;
  player.vz += (input.z * scale * PLAYER.speed - player.vz) * ease;
  player.x = clamp(player.x + player.vx * dt, -COURT.halfWidth - PLAYER.margin, COURT.halfWidth + PLAYER.margin);
  player.z = clamp(player.z + player.vz * dt, .4, COURT.halfLength + PLAYER.margin);
  if (input.jump && player.y === 0) player.vy = PLAYER.jump;
  if (player.y > 0 || player.vy > 0) {
    player.vy -= GRAVITY * dt; player.y += player.vy * dt;
    if (player.y <= 0) { player.y = 0; player.vy = 0; return 'landed'; }
  }
  return null;
}

export function tossPose(age) {
  const air = age - JUMP_SERVE.takeoff, run = Math.min(1, age / JUMP_SERVE.strike);
  return {
    y: air > 0 ? Math.max(0, PLAYER.jump * air - GRAVITY * air * air / 2) : 0, vy: PLAYER.jump - GRAVITY * air, z: SERVE.spot - JUMP_SERVE.run * run,
    ballY: Math.max(BALL_RADIUS, 1.36 + JUMP_SERVE.lift * age - GRAVITY * age * age / 2), ballZ: SERVE.spot - .66 - .2 * run
  };
}

export function inReach(player, ball, diving = false) {
  const height = ball.y - player.y;
  if (diving) return height < DIVE.high && Math.hypot(ball.x - player.x, ball.z - player.z) < DIVE.reach;
  return height > PLAYER.low && height < PLAYER.high && Math.hypot(ball.x - player.x, ball.z - player.z) < PLAYER.reach;
}

export const techniqueOf = (player, ball) => (player.y > .22 ? 'air' : Math.hypot(ball.vx, ball.vz) > CONTACT.fast ? 'bump' : 'finger');

export function isContact(player, ball) {
  if (!inReach(player, ball)) return false;
  const dx = ball.x - player.x, dz = ball.z - player.z, flat = Math.hypot(dx, dz), leaving = dx * ball.vx + dz * ball.vz > 0;
  if (leaving && flat > CONTACT.near) return true;
  const spare = ball.y - player.y - CONTACT[techniqueOf(player, ball)];
  return spare <= 0 && (flat <= CONTACT.near || spare < -.4);
}

export function contactAt(player, ball, ahead = 1.3) {
  const ghost = { ...ball }, body = { x: player.x, y: player.y, z: player.z };
  let lift = player.vy || 0;
  for (let time = 0; time < ahead; time += 1 / 60) {
    const technique = techniqueOf(body, ghost), dx = ghost.x - body.x, dz = ghost.z - body.z, flat = Math.hypot(dx, dz);
    const passing = technique === 'bump' && flat < PLAYER.reach && dx * ghost.vx + dz * ghost.vz > -.4 && ghost.y - body.y < 2;
    if (passing || (ghost.vy < 0 && ghost.y - body.y <= CONTACT[technique])) return { time, x: ghost.x, y: ghost.y, z: ghost.z, technique };
    if (stepBall(ghost, 1 / 60) === 'ground') return null;
    if (body.y > 0) { lift -= GRAVITY / 60; body.y = Math.max(0, body.y + lift / 60); }
  }
  return null;
}

export const meterAt = seconds => { const phase = (seconds * .85) % 2; return phase < 1 ? phase : 2 - phase; };

export function formation(count, index, serving) {
  if (serving) return { x: 1.2, z: SERVE.spot };
  const layouts = { 1: [[0, 5]], 2: [[-2, 4.8], [2, 4.8]], 3: [[0, 2.4], [-2.2, 5.6], [2.2, 5.6]], 4: [[-2, 2.4], [2, 2.4], [-2.2, 6], [2.2, 6]], 5: [[-2.6, 2.4], [2.6, 2.4], [0, 4.4], [-2.4, 6.4], [2.4, 6.4]] };
  const [x, z] = layouts[clamp(count, 1, 5)][index % clamp(count, 1, 5)];
  return { x, z };
}
