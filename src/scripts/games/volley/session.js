import { stepBall, bounceBall, TICK, clamp } from './rules.js';
import { createMatch } from './match.js';

const SELF = 1;
function localSession(match) {
  return {
    online: false, id: SELF, room: '', get phase() { return match.phase; },
    state: () => match.snapshot(), report: state => match.report(SELF, state), ready() {}, choose() {}, gesture: kind => match.gesture(SELF, kind), emote: kind => match.emote(SELF, kind), press: kind => match.press(SELF, kind), release: power => match.release(SELF, power),
    update: dt => match.step(dt), restart: () => match.restart(), skip: () => match.skip(SELF), close() {}
  };
}

export function soloSession(name, onEvent, { look, ...options }) {
  const match = createMatch({ emit: onEvent, ...options });
  match.join(SELF, name, look);
  return localSession(match);
}

export const LESSONS = ['serve', 'receive', 'set', 'spike'];
const LESSON_PAUSE = 1.6, LESSON_TOUCHES = { receive: ['bump', 'finger', 'set', 'dig', 'dive'], set: ['set', 'dig'], spike: ['spike'] };
export function lessonSession(name, look, onEvent, onLesson) {
  let step = 0, passed = false, waiting = null;
  const pass = () => { if (!passed) { passed = true; onLesson({ step, state: 'passed' }); } };
  const match = createMatch({
    drill: true,
    emit(event) {
      onEvent(event);
      if (event.t === 'touch' && event.id === SELF && LESSON_TOUCHES[LESSONS[step]]?.includes(event.kind)) pass();
      if (event.t !== 'landed') return;
      if (LESSONS[step] === 'serve' && event.id === SELF && event.team === 0) pass();
      if (!passed) onLesson({ step, state: 'failed' });
      waiting = LESSON_PAUSE;
    }
  });
  function begin() { passed = false; onLesson({ step, state: 'started' }); match.practise(LESSONS[step]); }
  match.join(SELF, name, look); begin();
  return {
    ...localSession(match), lesson: true, restart() { step = 0; waiting = null; begin(); },
    update(dt) {
      match.step(dt);
      if (waiting === null || (waiting -= dt) > 0) return;
      waiting = null;
      if (passed && ++step === LESSONS.length) return onLesson({ step, state: 'finished' });
      begin();
    }
  };
}

const TOUGHEST = 10, DRILL_TOUCHES = { ...LESSON_TOUCHES, spike: ['spike', 'tip'] };
export function practiceSession(name, look, kind, onEvent, onTry) {
  const tally = { tries: 0, good: 0, run: 0, best: 0 };
  let touched = false, waiting = null;
  const isGood = ({ id, team, reason }) => (kind === 'serve' ? id === SELF && team === 0 : touched && reason !== 'out' && reason !== 'under' && (kind !== 'spike' || team === 0));
  const match = createMatch({
    drill: true,
    emit(event) {
      onEvent(event);
      if (event.t === 'touch' && event.id === SELF && DRILL_TOUCHES[kind]?.includes(event.kind)) touched = true;
      if (event.t !== 'landed') return;
      const good = isGood(event);
      tally.tries++; tally.good += good ? 1 : 0; tally.run = good ? tally.run + 1 : 0; tally.best = Math.max(tally.best, tally.run);
      onTry(tally, good); waiting = LESSON_PAUSE;
    }
  });
  function begin() { touched = false; waiting = null; match.practise(kind, Math.min(1, tally.run / TOUGHEST)); }
  match.join(SELF, name, look); begin();
  return {
    ...localSession(match), drill: kind,
    restart() { Object.assign(tally, { tries: 0, good: 0, run: 0, best: 0 }); onTry(tally, null); begin(); },
    update(dt) { match.step(dt); if (waiting !== null && (waiting -= dt) <= 0) begin(); }
  };
}

export function onlineSession({ name, room, create, level, look }, { onReady, onEvent, onRefused, onLost }) {
  const socket = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws/volley`);
  const ball = { x: 0, y: 1.4, z: 8, vx: 0, vy: 0, vz: 0 }, offset = { x: 0, y: 0, z: 0 }, shown = new Map();
  let latest = null, received = 0, delay = .02, spare = 0, sinceReport = 0;
  const send = message => { if (socket.readyState === 1) socket.send(JSON.stringify(message)); };
  const flying = () => latest.phase !== 'serve' && latest.phase !== 'idle' && latest.phase !== 'lobby';
  const advance = (target, seconds) => { for (let left = Math.min(.3, seconds); left > 0; left -= TICK) if (stepBall(target, TICK) === 'ground') bounceBall(target); };
  function close() { socket.onclose = socket.onmessage = null; socket.close(); }

  function receive(m) {
    const first = !latest;
    if (m.echo) { const measured = clamp((performance.now() - m.echo) / 2000, 0, .25); delay += (measured - delay) * (measured < delay ? .3 : .06); }
    latest = m; received = performance.now();
    const [x, y, z, vx, vy, vz] = m.ball, fresh = { x, y, z, vx, vy, vz };
    if (flying()) advance(fresh, delay);
    for (const axis of ['x', 'y', 'z']) offset[axis] = ball[axis] + offset[axis] - fresh[axis];
    if (first || Math.hypot(offset.x, offset.y, offset.z) > 2.5) offset.x = offset.y = offset.z = 0;
    Object.assign(ball, fresh);
    if (first) onReady();
  }
  const session = {
    online: true, id: -1, room: '',
    get delay() { return delay; }, get phase() { return latest?.phase; },
    state() {
      const age = delay + (performance.now() - received) / 1000;
      return {
        ...latest, ball: [ball.x + offset.x, Math.max(.15, ball.y + offset.y), ball.z + offset.z, ball.vx, ball.vy, ball.vz],
        players: latest.players.map(p => {
          const [id, , , , x, y, z, vx, vz] = p, target = { x: x + vx * Math.min(.2, age), y, z: z + vz * Math.min(.2, age) }, seen = shown.get(id);
          if (!seen || Math.hypot(seen.x - target.x, seen.z - target.z) > 3) shown.set(id, target);
          else { seen.x += (target.x - seen.x) * .25; seen.y += (target.y - seen.y) * .4; seen.z += (target.z - seen.z) * .25; }
          const at = shown.get(id), copy = [...p]; copy[4] = at.x; copy[5] = at.y; copy[6] = at.z;
          return copy;
        })
      };
    },
    report(state) { if ((sinceReport += state.dt) < 1 / 32) return; sinceReport = 0; const { dt, ...rest } = state; send({ t: 'state', ts: Math.round(performance.now()), ...rest }); },
    press: kind => send({ t: 'press', kind }), release: power => send({ t: 'release', power }), skip: () => send({ t: 'skip' }), ready: on => send({ t: 'ready', on }), choose: team => send({ t: 'team', team }), gesture: kind => send({ t: 'gesture', kind }), emote: kind => send({ t: 'emote', kind }),
    update(dt) {
      if (!latest) return;
      if (flying()) for (spare += dt; spare >= TICK; spare -= TICK) if (stepBall(ball, TICK) === 'ground') bounceBall(ball);
      const fade = Math.exp(-dt * 11); offset.x *= fade; offset.y *= fade; offset.z *= fade;
    },
    restart() {}, close
  };
  socket.onopen = () => send({ t: 'join', name, room, create, level, look });
  socket.onclose = () => onLost();
  socket.onmessage = event => {
    const m = JSON.parse(event.data);
    if (m.t === 'snap') receive(m);
    else if (m.t === 'welcome') { session.id = m.id; session.room = m.room; }
    else if (m.t === 'full' || m.t === 'missing' || m.t === 'busy') { close(); onRefused(m); }
    else onEvent(m);
  };
  return session;
}
