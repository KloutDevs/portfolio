export const BPM = 112, EMOTE_REST = 1;
const BEAT = 60 / BPM, LEG = .845, DEGREES = 180 / Math.PI, TURN = Math.PI * 2;
const sin = turns => Math.sin(turns * TURN), clamp01 = value => Math.max(0, Math.min(1, value)), smooth = value => { const k = clamp01(value); return k * k * (3 - 2 * k); };
const legAngle = (foot, hips) => Math.asin(Math.max(-.7, Math.min(.7, (foot - hips) / LEG))) * DEGREES;
const planted = (hips, feet = [0, 0]) => ({ shift: hips, stepL: legAngle(feet[0], hips), stepR: legAngle(feet[1], hips) });
const bounce = beat => .5 - .5 * Math.cos(beat * TURN);

function wave(time) {
  const swing = sin(time * 1.7);
  return { pose: { lean: -2, twist: 6, crouchL: 6, crouchR: 10, kneeL: 11, kneeR: 18, splay: 6, armL: 6, outL: 12, bendL: 22, armR: 92, outR: 68, bendR: 92 + swing * 26, wristR: -swing * 14 }, ...planted(.03), sway: 2 + swing, turn: swing * 4, nod: -4 };
}
function clap(time) {
  const open = bounce(time * 2.6), knees = bounce(time * 1.3);
  return { pose: { lean: 5, crouch: 8 + knees * 9, knee: 15 + knees * 17, splay: 9, arm: 38 + open * 4, out: 4 + open * 8, roll: -37 + open * 27, bend: 84, wrist: 4 }, ...planted(sin(time * .65) * .04), sway: sin(time * .65) * 3, turn: sin(time * .65) * 9, nod: knees * 5 };
}
const STEP_WIDTH = .36;
function shuffle(time) {
  const beat = time / BEAT, bar = beat % 4, at = start => smooth((bar - start) / .8), up = start => (bar > start && bar < start + .8 ? Math.sin((bar - start) / .8 * Math.PI) : 0);
  const left = STEP_WIDTH * (at(0) - at(3)), right = STEP_WIDTH * (at(1) - at(2)), hips = (left + right) / 2, liftL = up(0) + up(3), liftR = up(1) + up(2), dip = bounce(beat), side = sin(bar / 4);
  const reachL = smooth(side * 1.4), reachR = smooth(-side * 1.4);
  return {
    pose: { lean: 7 + dip * 4, twist: side * 12, splay: 8, crouchL: 12 + dip * 10 + liftL * 20, crouchR: 12 + dip * 10 + liftR * 20, kneeL: 24 + dip * 18 + liftL * 40, kneeR: 24 + dip * 18 + liftR * 40, armL: 34 + reachL * 96, armR: 34 + reachR * 96, outL: 24 + reachL * 24, outR: 24 + reachR * 24, bendL: 96 - reachL * 60, bendR: 96 - reachR * 60 },
    shift: hips - STEP_WIDTH / 2, stepL: legAngle(left, hips), stepR: legAngle(right, hips), sway: side * 5, turn: side * 16, nod: dip * 9
  };
}
const MACHINE = [
  { armL: 90, armR: -90, twist: 0, turn: 0, lean: 2 }, { armL: -90, armR: 90, twist: 0, turn: 0, lean: 2 }, { armL: -90, armR: 90, twist: 32, turn: 42, lean: 2 }, { armL: 90, armR: -90, twist: 32, turn: -30, lean: 2 },
  { armL: 90, armR: 90, twist: 0, turn: 0, lean: 2 }, { armL: 0, armR: 0, twist: 0, turn: 0, lean: 20 }, { armL: 0, armR: 90, twist: -32, turn: -42, lean: 2 }, { armL: -90, armR: -90, twist: -32, turn: 30, lean: 2 }
];
function robot(time) {
  const beat = time / BEAT, index = Math.floor(beat), part = beat - index, k = smooth(part / .3) + (part > .3 ? Math.sin((part - .3) * 34) * Math.exp((.3 - part) * 11) * .05 : 0);
  const from = MACHINE[(index + MACHINE.length - 1) % MACHINE.length], to = MACHINE[index % MACHINE.length], mix = key => from[key] + (to[key] - from[key]) * k, tick = index % 2 ? 1 : -1, hips = tick * .05 * (2 * k - 1);
  return { pose: { lean: mix('lean'), twist: mix('twist'), crouch: 9, knee: 18, splay: 9, coilL: mix('armL'), coilR: mix('armR'), out: 78, bend: 90 }, ...planted(hips), sway: 0, turn: mix('turn'), nod: mix('lean') * .3 };
}
function twist(time) {
  const beat = time / BEAT, side = sin(beat / 2), low = .5 - .5 * Math.cos(beat / 8 * TURN);
  return { pose: { lean: 9 + low * 12, twist: -side * 26, crouch: 24 + low * 26, knee: 44 + low * 42, splay: 9, armL: 46 + side * 26, armR: 46 - side * 26, out: 20, bend: 88 }, ...planted(-side * .05), swivel: side * 34, sway: side * 3, turn: side * 10, nod: bounce(beat) * 6 };
}
function tide(time) {
  const beat = time / BEAT, phase = beat / 4, crest = lag => sin(phase - lag), hips = sin(phase - .35) * .09, knees = bounce(beat / 2);
  const arm = (lagShoulder, lagElbow, lagHand) => ({ out: 88 + crest(lagShoulder) * 24, bend: 24 + crest(lagElbow) * 24, wrist: crest(lagHand) * 38 }), right = arm(.24, .12, 0), left = arm(.42, .54, .66);
  return { pose: { lean: 2 + crest(.33) * 5, crouch: 10 + knees * 8, knee: 18 + knees * 15, splay: 11, coil: 88, outL: left.out, bendL: left.bend, wristL: left.wrist, outR: right.out, bendR: right.bend, wristR: right.wrist }, ...planted(hips), sway: crest(.33) * 7, turn: -Math.cos((phase - .33) * TURN) * -34, nod: 0 };
}
function hipShake(time) {
  const beat = time / BEAT, bar = beat % 8, raised = smooth((bar - 4) / .6) * (1 - smooth((bar - 7.4) / .6)), low = 1 - raised * .72, quick = sin(beat * 2), side = sin(beat / 2), mix = (down, up) => down + (up - down) * raised;
  return {
    pose: { lean: mix(27, 8), crouch: 22 + low * 50, knee: 40 + low * 68 + quick * 3, splay: mix(20, 13), armL: mix(46, 150 + side * 10), armR: mix(46, 150 - side * 10), out: mix(1, 26), bend: mix(12, 46), wrist: mix(-24, 0) },
    ...planted(mix(side * .03, side * .11)), pelvis: quick * mix(20, 6), sway: mix(quick * 2, side * 13), turn: mix(side * 12, -side * 14), nod: mix(-3, 0), spin: 72 * (smooth((beat % 16 - 6.2) / 1.4) - smooth((beat % 16 - 14.4) / 1.4))
  };
}
function chicken(time) {
  const beat = time / BEAT, bar = beat % 8, strut = smooth((bar - 4) / .5) * (1 - smooth((bar - 7.5) / .5)), flap = bounce(beat * 2), peck = bounce(beat) ** 3, side = sin(beat / 2), liftL = Math.max(0, side), liftR = Math.max(0, -side), dip = bounce(beat);
  return {
    pose: { lean: 24 + peck * 16, crouchL: 34 + dip * 8 + liftL * 38, crouchR: 34 + dip * 8 + liftR * 38, kneeL: 58 + dip * 14 + liftL * 34, kneeR: 58 + dip * 14 + liftR * 34, splay: 18, coil: -88, out: 42 + flap * (40 + strut * 14), bend: 148, wrist: 10 },
    ...planted(side * -.06), pelvis: -8 + flap * strut * 12, sway: side * 6, turn: side * 26, nod: peck * 20 - 8, spin: side * 14 * strut
  };
}
function blender(time) {
  const beat = time / BEAT % 16, phase = beat < 8 ? beat / 2 : beat - 4, depth = smooth(beat / 7) * (1 - smooth((beat - 14.6) / 1)), across = sin(phase), along = sin(phase + .25);
  return {
    pose: { lean: 6 + depth * 14, crouch: 20 + depth * 40, knee: 36 + depth * 56, splay: 15 + depth * 6, arm: 128, out: 48, bend: 128 },
    ...planted(across * .11), pelvis: along * 17, swivel: across * 14, sway: across * 13, turn: -across * 12, nod: -2, spin: 50 * (smooth((beat - 7.5) / 1.5) - smooth((beat - 14) / 1.5))
  };
}
function sprinkler(time) {
  const beat = time / BEAT % 8, step = Math.min(beat, 6) * 2, tick = Math.floor(step) + smooth((step % 1) / .35), sweep = tick / 12 - smooth((beat - 6) / 1.8), kick = beat < 6 ? bounce(step) : bounce(beat * 4) * .6, knees = bounce(beat);
  return {
    pose: { lean: 4 + knees * 4, twist: -10 + kick * 6, crouchL: 16 + knees * 14, crouchR: 12 + knees * 14, kneeL: 30 + knees * 24, kneeR: 24 + knees * 24, splay: 13, armL: 132, outL: 46, bendL: 132, outR: 86 + kick * 7, bendR: 4 + kick * 12, wristR: kick * 22 },
    ...planted(sin(beat / 2) * .04), pelvis: kick * 8, sway: sin(beat / 2) * 4, turn: -16, nod: kick * 6, spin: 62 - sweep * 124
  };
}
function penguin(time) {
  const beat = time / BEAT % 16, side = sin(beat / 2), liftL = Math.max(0, side), liftR = Math.max(0, -side), shiver = beat % 8 > 6.5 ? sin(beat * 3) : 0, around = 360 * smooth((beat - 7) / 7.5);
  return {
    pose: { lean: -5, twist: shiver * 14, crouchL: 7 + liftL * 20, crouchR: 7 + liftR * 20, kneeL: 13 + liftL * 34, kneeR: 13 + liftR * 34, splay: 5, arm: -8, out: 26 + bounce(beat) * 16, bend: 4, coil: 88, wrist: -74 },
    ...planted(-side * .09), sway: -side * 17, turn: side * 24, nod: 4 + bounce(beat) * 6, spin: around > 180 ? around - 360 : around
  };
}
function airDancer(time) {
  const beat = time / BEAT, bar = beat % 8, limp = smooth((bar - 5) / .5) * (1 - smooth((bar - 6.6) / .35)), gust = 1 - limp, flow = lag => sin(beat / 2 - lag), flutter = lag => sin(beat * 1.5 - lag);
  return {
    pose: { lean: flow(.1) * 13 * gust + limp * 62, twist: flow(.3) * 20 * gust, crouch: 10 + bounce(beat) * 12 + limp * 38, knee: 20 + bounce(beat) * 22 + limp * 58, splay: 12, armL: 150 * gust + limp * 52 + flow(.2) * 22, armR: 150 * gust + limp * 52 - flow(.2) * 22, outL: 26 + flutter(0) * 20 * gust, outR: 26 - flutter(.2) * 20 * gust, bendL: 34 + flutter(.25) * 32 * gust, bendR: 34 + flutter(.6) * 32 * gust, wristL: flutter(.45) * 40, wristR: flutter(.8) * 40 },
    ...planted(flow(0) * .1), sway: flow(.05) * 17 * gust, turn: flow(.4) * 28 * gust, nod: flutter(.3) * 10 * gust + limp * 26
  };
}

const DANCE_TIME = BEAT * 16;
export const EMOTES = [
  { label: 'Saludo', seconds: 2.9, music: false, move: wave }, { label: 'Aplauso', seconds: 3.1, music: false, move: clap }, { label: 'Pasito', seconds: DANCE_TIME, music: true, move: shuffle },
  { label: 'Robot', seconds: DANCE_TIME, music: true, move: robot }, { label: 'Twist', seconds: DANCE_TIME, music: true, move: twist }, { label: 'Marea', seconds: DANCE_TIME, music: true, move: tide },
  { label: 'Caderas', seconds: DANCE_TIME, music: true, move: hipShake }, { label: 'Gallina', seconds: DANCE_TIME, music: true, move: chicken }, { label: 'Licuadora', seconds: DANCE_TIME, music: true, move: blender },
  { label: 'Aspersor', seconds: DANCE_TIME, music: true, move: sprinkler }, { label: 'Pingüino', seconds: DANCE_TIME, music: true, move: penguin }, { label: 'Inflable', seconds: DANCE_TIME, music: true, move: airDancer }
];
export const EMOTE_KEYS = [...'1234567890QE'];
export const isEmote = value => Number.isInteger(value) && value >= 0 && value < EMOTES.length;
export const CAN_EMOTE = new Set(['serve', 'point', 'over']);
