import * as THREE from 'three';
import { makeStage, copyOf, recolor, makeControls } from './stage.js';

// Beach volleyball, one against one, side view. Court x in [-9, 9], net at x = 0.
export function volleyGame(hud, assets) {
  const G = 16, NET = 2.8, BR = .35, FLOOR = BR, WIN = 11, CAP = 15;
  const scene = makeStage(0x8fc9ea), camera = new THREE.PerspectiveCamera(34, 1, .5, 200);
  const court = copyOf(assets.games, 'court'); scene.add(court);
  for (const [x, z, s] of [[-14, -9, 1.3], [-6, -14, 1.6], [7, -13, 1.2], [15, -8, 1.5]]) { const p = copyOf(assets.games, 'palm'); p.position.set(x, 0, z); p.scale.setScalar(s); scene.add(p); }
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(200, 60), new THREE.MeshStandardMaterial({ color: 0x1f7f9e, roughness: .25, metalness: .2 })); sea.rotation.x = -Math.PI / 2; sea.position.set(0, .03, -48); scene.add(sea);
  const ballObj = copyOf(assets.garage, 'volley'); ballObj.scale.setScalar(.5); scene.add(ballObj);
  const ring = new THREE.Mesh(new THREE.RingGeometry(.34, .48, 32), new THREE.MeshBasicMaterial({ color: 0x1b2440, transparent: true, opacity: .5 })); ring.rotation.x = -Math.PI / 2; ring.position.y = .06; scene.add(ring);
  const makePlayer = (side, color) => {
    const obj = copyOf(assets.games, 'player'); if (color) recolor(obj, 'jersey', color); obj.rotation.y = side < 0 ? 0 : Math.PI; scene.add(obj);
    return { side, obj, body: obj.getObjectByName('body'), arms: ['arm_l', 'arm_r'].map(n => obj.getObjectByName(n)), legs: ['leg_l', 'leg_r'].map(n => obj.getObjectByName(n)), x: side * 5, y: 0, vy: 0, vx: 0, cd: 0, spike: 0, swing: 0, walk: 0 };
  };
  const me = makePlayer(-1), cpu = makePlayer(1, 0xb0302c);
  const ball = { x: 0, y: 3, vx: 0, vy: 0 };
  const score = [0, 0]; let phase, server = me, touches = [0, 0], last = me, wait = 0, aiError = 0, aiAttack = false, aiSet = false, aiLag = 0, aiTarget = 4.5, crossings = 0;

  const top = document.createElement('div'); top.className = 'score';
  const msg = document.createElement('p'); msg.className = 'msg'; msg.setAttribute('role', 'status');
  const again = document.createElement('button'); again.textContent = 'Jugar otra vez'; again.className = 'again'; again.hidden = true;
  const help = document.createElement('p'); help.className = 'help'; help.textContent = 'Flechas o A/D para moverte. Espacio para saltar y sacar. J para rematar en el aire. S para levantarte la pelota. Al golpear, mantén hacia la red para tirar corto o hacia atrás para tirar largo.';
  hud.append(top, msg, again, help);
  const paint = () => top.textContent = `Tú ${score[0]}   ·   Máquina ${score[1]}`;
  const say = t => msg.textContent = t;

  function startServe() {
    phase = 'serve'; touches = [0, 0]; wait = 1.1; crossings = 0;
    for (const p of [me, cpu]) { p.x = p.side * (p === server ? 7.5 : 4.5); p.y = p.vy = p.vx = 0; p.spike = 0; }
    say(server === me ? 'Tu saque. Presiona Saltar.' : 'Saca la máquina.'); paint();
  }
  function reset() { score[0] = score[1] = 0; server = me; again.hidden = true; startServe(); }
  again.onclick = () => { again.blur(); reset(); };

  // velocity that takes the ball to tx, going over the net when it has to
  function arc(tx, apex) {
    for (let H = Math.max(apex, ball.y + .4); H < 14; H += .35) {
      const vy = Math.sqrt(2 * G * (H - ball.y)), T = vy / G + Math.sqrt(2 * (H - FLOOR) / G), vx = (tx - ball.x) / T;
      if (Math.sign(tx) !== Math.sign(ball.x)) { const t = -ball.x / vx; if (ball.y + vy * t - G * t * t / 2 < NET + .65) continue; }
      ball.vx = vx; ball.vy = vy; return;
    }
    ball.vx = (tx - ball.x) / 2; ball.vy = 12;
  }
  function smash(tx) {
    for (let T = .42; T < 1.5; T += .05) {
      const vx = (tx - ball.x) / T, vy = (FLOOR - ball.y + G * T * T / 2) / T, t = -ball.x / vx;
      if (ball.y + vy * t - G * t * t / 2 > NET + BR + .1) { ball.vx = vx; ball.vy = vy; return; }
    }
    arc(tx, 5);
  }
  function point(winner, why) {
    const i = winner === me ? 0 : 1; score[i]++; server = winner; paint();
    const done = score[i] >= CAP || (score[i] >= WIN && score[i] - score[1 - i] >= 2);
    phase = done ? 'over' : 'point'; wait = 1.6;
    say(done ? (winner === me ? 'Ganaste el partido.' : 'Ganó la máquina.') : `${why} Punto ${winner === me ? 'tuyo' : 'de la máquina'}.`);
    again.hidden = !done;
  }
  function contact(p) {
    const i = p === me ? 0 : 1;
    last = p; touches[i]++; p.cd = .32; p.swing = 1;
    if (touches[i] > 3) return point(p === me ? cpu : me, 'Cuatro toques.');
    const attack = p.spike > 0 && p.y > .5 && ball.y > 2.9;
    if (p === me) {
      const k = controls.held, depth = k.right ? 2.3 : k.left ? 7.8 : 4.9;
      if (attack) smash(k.right ? 3 : k.left ? 8 : 5.5);
      else if (k.down && touches[0] < 3) arc(Math.min(-1.3, Math.max(-8, ball.x + (ball.x < -3 ? .8 : -.4))), 6.6);
      else arc(depth + (Math.random() - .5) * .8, 6);
      aiError = (Math.random() - .5) * (Math.random() < .1 ? 3.6 : 1.1); aiLag = attack ? .2 : .08; aiAttack = Math.random() < .7; aiSet = Math.random() < .45;
    } else {
      if (attack) smash(-(2.5 + Math.random() * 6));
      else if (aiSet && touches[1] === 1) { arc(Math.max(1.5, ball.x - .6), 6.8); aiAttack = true; }
      else arc(-(1.8 + Math.random() * 6.4), 5.6 + Math.random());
      aiAttack = attack ? false : aiAttack;
    }
  }
  // where the ball will be when it falls to height h
  function predict(h) {
    let { x, y, vx, vy } = ball;
    for (let i = 0; i < 300; i++) {
      vy -= G / 100; x += vx / 100; y += vy / 100;
      if (Math.abs(x) < BR + .06 && y < NET + BR) { vx *= -.4; x = Math.sign(x - vx / 100 || 1) * (BR + .07); }
      if (vy < 0 && y <= h) break;
    }
    return x;
  }
  function think(dt) {
    let target = 4.5, jump = false;
    const landing = predict(FLOOR);
    if (phase === 'rally' && landing > 0 && landing < 9.4) {
      target = predict(2.2) + .3 + aiError * Math.min(1, Math.abs(ball.vx) / 6);
      if (aiAttack && ball.x > .6 && ball.vy < 0 && ball.y > 3.4 && ball.y < 5.6 && Math.abs(ball.x - (cpu.x - .3)) < 1.1) { jump = true; cpu.spike = .6; }
    }
    if ((aiLag -= dt) <= 0) aiTarget = target;
    const d = aiTarget - cpu.x; return { move: Math.abs(d) < .12 ? 0 : Math.sign(d), jump };
  }
  function movePlayer(p, move, jump, dt, speed) {
    p.vx = move * speed; p.x += p.vx * dt;
    p.x = p.side < 0 ? Math.min(-.6, Math.max(-9.8, p.x)) : Math.max(.6, Math.min(9.8, p.x));
    if (jump && p.y === 0) p.vy = 8.8;
    p.vy -= G * 1.25 * dt; p.y += p.vy * dt; if (p.y < 0) { p.y = 0; p.vy = 0; }
    p.cd -= dt; p.spike -= dt; p.swing = Math.max(0, p.swing - dt * 3.5); p.walk += Math.abs(move) * dt * 13;
    p.obj.position.set(p.x, p.y, 0);
    const up = Math.hypot(ball.x - p.x, ball.y - p.y - 2) < 3 || p.y > 0;
    p.arms.forEach((a, i) => a.rotation.z = p.swing ? 2.6 - p.swing * 1.2 : up ? 2.5 : Math.sin(p.walk + i * Math.PI) * .7 * Math.abs(move) + .1);
    p.legs.forEach((l, i) => l.rotation.z = p.y > 0 ? (i ? .5 : -.3) : Math.sin(p.walk + i * Math.PI) * .7 * Math.abs(move));
  }
  function step(dt) {
    const k = controls.held, ai = think(dt);
    movePlayer(me, phase === 'serve' ? 0 : (k.right ? 1 : 0) - (k.left ? 1 : 0), phase !== 'serve' && k.up, dt, 8.2);
    movePlayer(cpu, phase === 'serve' ? 0 : ai.move, ai.jump, dt, 7.4);
    if (phase === 'serve') {
      ball.x = server.x - server.side * .75; ball.y = 2.1;
      if (server === cpu && (wait -= dt) <= 0) serve();
      return;
    }
    const px = ball.x;
    ball.vy -= G * dt; ball.x += ball.vx * dt; ball.y += ball.vy * dt; ball.x = Math.max(-16, Math.min(16, ball.x));
    if (Math.sign(px) !== Math.sign(ball.x)) { touches = [0, 0]; crossings++; }
    if (Math.abs(ball.x) < BR + .05 && ball.y < NET + BR) {
      const s = Math.sign(px) || 1;
      if (ball.y > NET) { ball.vy = Math.abs(ball.vy) * .45 + 1.5; ball.vx = (ball.vx || -s) * .7; }
      else { ball.x = s * (BR + .06); ball.vx = s * Math.abs(ball.vx) * .35; }
    }
    if (phase === 'rally') {
      for (const p of [me, cpu]) if (p.cd <= 0 && Math.sign(ball.x) === p.side && Math.hypot(ball.x - (p.x - p.side * .3), ball.y - (p.y + 2.15)) < 1.15) { contact(p); break; }
      if (phase === 'rally' && ball.y <= FLOOR) {
        const out = Math.abs(ball.x) > 9.2;
        point(out ? (last === me ? cpu : me) : (ball.x < 0 ? cpu : me), out ? 'Fuera.' : 'Cayó en la arena.');
      }
    }
    if (ball.y <= FLOOR) { ball.y = FLOOR; ball.vy = Math.abs(ball.vy) * .45; ball.vx *= .7; }
    if (phase === 'point' && (wait -= dt) <= 0) startServe();
  }
  function serve() {
    phase = 'rally'; say(''); last = server; touches = [0, 0]; touches[server === me ? 0 : 1] = 1; server.cd = .5; server.swing = 1;
    const k = controls.held;
    if (server === me) { arc(k.right ? 2.5 : k.left ? 8 : 5, 6.4); aiError = (Math.random() - .5) * 1.4; aiAttack = Math.random() < .6; aiSet = Math.random() < .4; }
    else arc(-(2.5 + Math.random() * 5.5), 6.2);
  }
  const controls = makeControls(hud, [['left', 'Izquierda'], ['right', 'Derecha'], ['up', 'Saltar'], ['down', 'Levantar'], ['hit', 'Rematar']], k => {
    if (phase === 'serve' && server === me && (k === 'up' || k === 'hit' || k === 'enter')) serve();
    else if (k === 'hit') me.spike = .35;
    else if (k === 'enter' && phase === 'over') reset();
  });
  reset();
  let acc = 0;
  return {
    scene, camera,
    update(dt) {
      for (acc += dt * (1 + Math.min(.6, crossings * .035)); acc >= 1 / 120; acc -= 1 / 120) step(1 / 120);
      ballObj.position.set(ball.x, ball.y, 0); ballObj.rotation.z -= ball.vx * dt * 1.2;
      ring.visible = phase === 'rally'; if (ring.visible) ring.position.x = predict(FLOOR);
    },
    resize(w, h) { camera.aspect = w / h; const d = Math.max(1, (camera.aspect < 1 ? 1.45 : 1.75) / camera.aspect); const side = camera.aspect < 1 ? -2 : -6.5; camera.position.set(side * d, 7.2 * d, 19 * d); camera.lookAt(-.2, 2.6, 0); camera.updateProjectionMatrix(); },
    dispose() { controls.dispose(); },
    debug: () => ({ phase, score: [...score], ball: { ...ball }, me: me.x, touches: [...touches] })
  };
}
