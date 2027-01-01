import { BPM } from './emotes.js';

const BEATS = 8, BASS = [110, 0, 110, 130.81, 146.83, 0, 146.83, 98], TUNE = [[0, 440], [.75, 523.25], [1.5, 587.33], [2.5, 523.25], [3, 440], [4, 587.33], [4.75, 659.25], [5.5, 587.33], [6.25, 440], [7, 392]];

export function grooveSamples(rate) {
  const beat = 60 / BPM * rate, data = new Float32Array(Math.round(beat * BEATS));
  const add = (at, seconds, voice) => { const start = Math.round(at * beat), length = Math.round(seconds * rate); for (let i = 0; i < length; i++) data[(start + i) % data.length] += voice(i / rate) * Math.min(1, (length - i) / 200); };
  let seed = 7; const noise = () => { seed = (seed * 16807) % 2147483647; return seed / 1073741823.5 - 1; };
  const tone = (pitch, t) => Math.sin(2 * Math.PI * pitch * t);
  for (let i = 0; i < BEATS; i++) {
    add(i, .24, t => Math.sin(2 * Math.PI * (48 * t + 5 * (1 - Math.exp(-t * 28)))) * Math.exp(-t * 13) * .55);
    add(i + .5, .07, t => noise() * Math.exp(-t * 60) * .13);
    if (i % 2) add(i, .15, t => (noise() * .6 + tone(190, t) * .4) * Math.exp(-t * 24) * .26);
    if (BASS[i]) add(i, .4, t => (tone(BASS[i], t) + tone(BASS[i] * 2, t) * .3) * Math.min(1, t * 90) * Math.exp(-t * 6) * .24);
  }
  for (const [at, pitch] of TUNE) add(at, .45, t => (tone(pitch, t) + tone(pitch * 4, t) * .22 * Math.exp(-t * 20)) * Math.min(1, t * 400) * Math.exp(-t * 9) * .19);
  return data;
}
