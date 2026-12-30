import * as THREE from 'three';
import { REPLAY } from './rules.js';

const KEEP = 5, CAMERA = { x: 7.3, y: 2.7, z: 5.2 };

export function makeReplay(camera) {
  const frames = [], eye = new THREE.Vector3(), focus = new THREE.Vector3(), spot = new THREE.Vector3();
  let notes = [], due = null, clip = null, cursor = 0, index = 0;
  return {
    get active() { return clip !== null; },
    note(event) { notes.push(event); },
    record(time, ball, seats) {
      frames.push({ time, ball: ball.clone(), seats, notes }); notes = [];
      while (frames.length && frames[0].time < time - KEEP) frames.shift();
    },
    plan(time) { due = time; },
    isDue: time => due !== null && time - due > REPLAY.delay,
    begin(ball) {
      const from = due - REPLAY.before, until = due + REPLAY.after; due = null;
      clip = frames.filter(frame => frame.time >= from && frame.time <= until);
      if (clip.length < 2) { clip = null; return false; }
      cursor = clip[0].time; index = 0; const last = clip.at(-1).ball;
      eye.set(last.x > 0 ? -CAMERA.x : CAMERA.x, CAMERA.y, last.z > 0 ? -CAMERA.z : CAMERA.z); focus.copy(clip[0].ball); ball.copy(focus);
      return true;
    },
    play(dt, ball, { onFrame, onNote }) {
      cursor += dt * REPLAY.rate;
      while (index < clip.length - 2 && clip[index + 1].time <= cursor) for (const event of clip[++index].notes) onNote(event);
      const now = clip[index], next = clip[index + 1], k = Math.max(0, Math.min(1, (cursor - now.time) / (next.time - now.time || 1)));
      ball.lerpVectors(now.ball, next.ball, k); onFrame(now.seats, dt * REPLAY.rate);
      spot.set(ball.x * .7, Math.max(1.1, ball.y * .8), ball.z * .85); focus.lerp(spot, 1 - Math.exp(-dt * 6));
      camera.position.copy(eye); camera.lookAt(focus);
      return cursor < clip.at(-1).time;
    },
    end() { clip = null; frames.length = 0; notes = []; },
    clear() { clip = due = null; frames.length = 0; notes = []; }
  };
}
