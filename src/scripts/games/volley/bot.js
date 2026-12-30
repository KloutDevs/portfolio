import { AHEAD, BLOCK, COURT, DIVE, JUMP_SERVE, PLAYER, GRAVITY, SERVE, clamp, sideOf, isInside, predictFall, isContact, techniqueOf, contactAt, movePlayer } from './rules.js';

const SPIKE_HEIGHT = 2.95;
const SKILLS = {
  easy: { react: .52, jitter: .36, pace: .6, attack: .2, serveMiss: .16, smart: .05, quality: .25, sloppy: 2.5, block: 0, dive: 0, jumpServe: 0, tip: .04 },
  normal: { react: .34, jitter: .26, pace: .74, attack: .5, serveMiss: .07, smart: .25, quality: .4, sloppy: 1.9, block: .15, dive: .3, jumpServe: .12, tip: .12 },
  hard: { react: .2, jitter: .14, pace: .92, attack: .85, serveMiss: .05, smart: .7, quality: .55, sloppy: 1.15, block: .4, dive: .75, jumpServe: .45, tip: .2 }
};

export function createBot(random, levelOf) {
  let reactAt = 0, plan = 'return', offset = { x: 0, z: 0 }, serveAt = 0, leaves = false, edge = 0, dives = false, blocks = false, jumpServe = null, strikeError = 0;
  const skill = () => SKILLS[levelOf()] ?? SKILLS.normal;

  function notice(time, lead, length = 0) {
    const level = skill();
    edge = clamp(lead, -4, 4) / 4;
    reactAt = time + level.react + random() * level.jitter - edge * .12;
    plan = random() < level.attack + edge * .2 ? 'attack' : 'return';
    const spread = level.sloppy * Math.min(2, 1 + length / 26);
    offset = { x: (random() - .5) * spread, z: (random() - .5) * spread };
    leaves = random() < .85; dives = random() < level.dive; blocks = random() < level.block;
  }

  function chooseTarget(match, bot) {
    const rivals = match.players().filter(p => p.team !== bot.team), side = -sideOf(bot.team);
    const options = Array.from({ length: random() < skill().smart + edge * .25 ? 3 : 1 }, () => ({ x: (random() - .5) * 6.8, z: side * (2.2 + random() * 5.2) }));
    const room = spot => Math.min(...rivals.map(p => Math.hypot(spot.x - p.x, spot.z - p.z)));
    return rivals.length ? options.sort((a, b) => room(b) - room(a))[0] : options[0];
  }

  function serve(match, bot) {
    const level = skill();
    if (!serveAt) { serveAt = match.time + 1.1 + random() * .6; jumpServe = random() < level.jumpServe; strikeError = random() < .22 ? .16 * Math.sign(random() - .5) : 0; }
    if (match.time < serveAt) return;
    if (jumpServe) {
      if (match.tossAge === null) match.startToss(bot);
      else if (match.tossAge >= JUMP_SERVE.strike + strikeError) match.serve(bot, chooseTarget(match, bot), .5 + strikeError);
      return;
    }
    match.serve(bot, chooseTarget(match, bot), random() < level.serveMiss ? .98 : SERVE.sweet);
  }

  function takesBall(match, bot, landing) {
    const mates = match.players().filter(p => p.team === bot.team && p !== bot);
    if (!mates.length) return true;
    const cost = p => Math.hypot(p.x - landing.x, p.z - landing.z) + (p === match.lastTouch ? 4 : 0) - (p.bot ? 0 : .7);
    return mates.every(mate => cost(bot) < cost(mate) || (cost(bot) === cost(mate) && bot.order < mate.order));
  }

  function guardNet(match, bot, side) {
    const attacker = match.players().filter(p => p.team !== bot.team).sort((a, b) => Math.abs(a.z) - Math.abs(b.z))[0], high = predictFall(match.ball, SPIKE_HEIGHT);
    if (!attacker || match.touches[1 - bot.team] < 1 || Math.abs(high.z) > 2.6) return null;
    return { goal: { x: high.x * side, z: .7 }, jump: attacker.y > .3 && Math.abs(bot.x - high.x) < 1 && bot.z * side < BLOCK.near };
  }

  function play(match, bot, local, side) {
    const { ball } = match, landing = predictFall(ball), mine = landing.z * side > 0, own = match.touches[bot.team], home = { x: bot.home.x * side, z: bot.home.z * side };
    const wide = !isInside(landing.x, landing.z) && own === 0 && leaves;
    if (!mine) return (blocks && guardNet(match, bot, side)) || { goal: home };
    if (wide) return { goal: home };
    if (!takesBall(match, bot, landing)) return { goal: own ? { x: home.x, z: 3.4 } : home };
    const team = match.players().filter(p => p.team === bot.team).length, attacking = own > 0 && plan === 'attack', meet = attacking ? predictFall(ball, SPIKE_HEIGHT) : contactAt({ x: bot.x, y: 0, z: bot.z }, ball) ?? predictFall(ball, 1.3), drift = own === 0 ? 1 : .25;
    const goal = { x: meet.x * side + offset.x * drift, z: meet.z * side + offset.z * drift + AHEAD[attacking ? 'air' : techniqueOf(bot, ball)] }, action = { goal };
    const near = Math.hypot(goal.x - local.x, goal.z - local.z) < 1;
    if (attacking && near && bot.y === 0 && ball.vy < 0) action.jump = meet.time < PLAYER.jump / GRAVITY - .04 && ball.y > SPIKE_HEIGHT;
    const away = { x: landing.x * side - local.x, z: landing.z * side - local.z }, gap = Math.hypot(away.x, away.z);
    if (dives && own === 0 && landing.time < .42 && gap < DIVE.reach + 1.9 && gap - PLAYER.reach > PLAYER.speed * skill().pace * landing.time && match.dive(bot)) { dives = false; action.dive = away; }
    if (match.canTouch(bot) && isContact(bot, ball)) {
      const { quality } = skill(), falling = ball.vy < 0 || own === 0, lifts = own === 0 && (team > 1 || plan === 'attack');
      if (attacking && bot.y > .3) match.touch(bot, random() < skill().tip ? 'set' : 'hit', quality + .15 + random() * .4, chooseTarget(match, bot));
      else if (falling && !(attacking && bot.y > 0)) match.touch(bot, lifts ? 'set' : 'hit', quality + random() * .5, chooseTarget(match, bot));
    }
    return action;
  }

  function step(match, bot, dt) {
    const side = sideOf(bot.team), local = { x: bot.x * side, z: bot.z * side };
    if (match.phase === 'serve' && match.server === bot) return serve(match, bot);
    const { goal, jump = false, dive } = match.phase === 'rally' && match.time > reactAt ? play(match, bot, local, side) : { goal: { x: bot.home.x * side, z: bot.home.z * side } };
    const dx = goal.x - local.x, dz = goal.z - local.z, distance = Math.hypot(dx, dz), pace = distance < .12 ? 0 : Math.min(1, distance * 2) * (skill().pace + edge * .08);
    const body = { x: local.x, z: local.z, y: bot.y, vx: bot.vx * side, vz: bot.vz * side, vy: bot.vy, dive: bot.dive, diveX: bot.diveX, diveZ: bot.diveZ };
    movePlayer(body, { x: dx / (distance || 1) * pace, z: dz / (distance || 1) * pace, jump, dive }, dt);
    Object.assign(bot, { x: body.x * side, z: clamp(body.z, .5, COURT.halfLength + 2.5) * side, y: body.y, vy: body.vy, vx: body.vx * side, vz: body.vz * side, dive: body.dive, diveX: body.diveX, diveZ: body.diveZ });
  }
  return { step, notice, rest() { serveAt = 0; jumpServe = null; } };
}
