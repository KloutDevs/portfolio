export const PREPARE = .62;
const TRACKS = {
  bump: [[-.5, 'ready'], [-.24, 'platform'], [-.05, 'load'], [0, 'hit'], [.13, 'lift'], [.26, 'lift'], [.5, 'ready']],
  finger: [[-.5, 'ready'], [-.26, 'raise'], [-.06, 'load'], [0, 'hit'], [.12, 'push'], [.24, 'push'], [.5, 'ready']],
  spike: [[-.62, 'gather'], [-.44, 'gather'], [-.27, 'rise'], [-.12, 'cock'], [-.045, 'whip'], [0, 'hit'], [.09, 'snap'], [.22, 'wrap'], [.5, 'ready']],
  serve: [[-.62, 'hold'], [-.34, 'offer'], [-.17, 'cock'], [-.05, 'whip'], [0, 'hit'], [.1, 'snap'], [.26, 'wrap'], [.55, 'ready']],
  tip: [[-.62, 'gather'], [-.44, 'gather'], [-.27, 'rise'], [-.12, 'cock'], [0, 'hit'], [.12, 'flick'], [.24, 'flick'], [.5, 'ready']],
  block: [[-.34, 'squat'], [-.14, 'wall'], [0, 'hit'], [.12, 'press'], [.3, 'wall'], [.5, 'ready']],
  dive: [[-.2, 'reach'], [0, 'hit'], [.16, 'scoop'], [.4, 'reach']]
};
const FAMILY = { bump: 'bump', dig: 'bump', finger: 'finger', set: 'finger', spike: 'spike', serve: 'serve', tip: 'tip', block: 'block', dive: 'dive' };
export const familyOf = kind => FAMILY[kind];
export const lastsFor = kind => TRACKS[FAMILY[kind]].at(-1)[0];

export function frameOf(kind, time) {
  const family = FAMILY[kind], track = TRACKS[family];
  let index = 0;
  while (index < track.length - 2 && track[index + 1][0] <= time) index++;
  const [from, first] = track[index], [until, second] = track[index + 1], k = Math.max(0, Math.min(1, (time - from) / (until - from))), quick = until - from < .07;
  return { family, first, second, blend: quick ? k : k * k * (3 - 2 * k) };
}

const fade = (value, low, high) => { const k = Math.max(0, Math.min(1, (value - low) / (high - low))); return k * k * (3 - 2 * k); };
export const holdOf = time => (time < 0 ? fade(time, -.2, -.02) : 1 - fade(time, .02, .13));
export const stepOf = time => (time < 0 ? fade(time, -.34, -.02) : 1 - fade(time, .08, .5));

export const GRIP = {
  bump: { both: { side: .05, up: -.165, ahead: .1, point: [-.1, -.2, 1], face: [.92, .38, 0] } },
  finger: { both: { side: .165, up: -.13, ahead: -.075, point: [-.42, 1, .3], face: [.62, .1, -.78] } },
  spike: { right: { side: .0, up: -.06, ahead: -.2, point: [0, .72, .7], face: [0, -.7, -.72] } },
  serve: { right: { side: .0, up: -.1, ahead: -.2, point: [0, .86, .5], face: [0, -.5, -.86] } },
  tip: { right: { side: .0, up: -.21, ahead: -.12, point: [0, 1, .22], face: [0, -.22, -1] } },
  block: { both: { side: .13, up: -.15, ahead: -.18, point: [-.08, 1, .28], face: [0, -.28, -1] } },
  dive: { both: { side: .06, up: -.17, ahead: -.16, point: [-.12, .05, 1], face: [.6, .8, 0] } }
};
