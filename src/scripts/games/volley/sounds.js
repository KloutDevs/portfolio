import { grooveSamples } from './groove.js';

const files = import.meta.glob('../../../assets/sounds/volley/*.mp3', { eager: true, query: '?url', import: 'default' });
const SOUNDS = Object.fromEntries(Object.entries(files).map(([path, url]) => [path.split('/').pop().replace('.mp3', ''), url]));
const AMBIENCE = new Set(['cheer', 'sigh', 'gasp', 'clap']);

export function makeSounds(values) {
  let audio, master, buffers, beat = null; const groups = {};
  function loop(name, volume) {
    const source = audio.createBufferSource(), level = audio.createGain(), data = buffers[name], margin = .06;
    source.buffer = data; source.loop = true; source.loopStart = margin; source.loopEnd = data.duration - margin; level.gain.value = 0; level.gain.setTargetAtTime(volume, audio.currentTime, 1);
    source.connect(level).connect(groups.ambience); source.start(0, margin);
  }
  function mix() {
    if (!audio) return;
    master.gain.value = values.muted ? 0 : 1;
    for (const [name, group] of Object.entries(groups)) group.gain.value = values[name];
  }
  return {
    mix,
    start() {
      if (audio) return void audio.resume().catch(() => {});
      audio = new AudioContext(); master = audio.createGain(); master.connect(audio.destination);
      for (const name of ['effects', 'ambience']) { groups[name] = audio.createGain(); groups[name].connect(master); }
      mix();
      const own = audio;
      Promise.all(Object.entries(SOUNDS).map(async ([name, url]) => [name, await own.decodeAudioData(await (await fetch(url)).arrayBuffer())]))
        .then(all => { if (own.state === 'closed') return; buffers = Object.fromEntries(all); loop('waves', .3); }).catch(error => { if (own.state !== 'closed') throw error; });
    },
    play(name, volume = 1, rate = 1, pan = 0) {
      if (!buffers || values.muted) return;
      const source = audio.createBufferSource(), level = audio.createGain(), place = audio.createStereoPanner();
      source.buffer = buffers[name]; source.playbackRate.value = rate; level.gain.value = volume; place.pan.value = Math.max(-1, Math.min(1, pan));
      source.connect(level).connect(place).connect(AMBIENCE.has(name) ? groups.ambience : groups.effects); source.start();
    },
    groove(volume) {
      if (!audio) return;
      if (!volume) { if (beat) { beat.level.gain.setTargetAtTime(0, audio.currentTime, .06); beat.source.stop(audio.currentTime + .4); beat = null; } return; }
      if (!beat) {
        const samples = grooveSamples(audio.sampleRate), data = audio.createBuffer(1, samples.length, audio.sampleRate), source = audio.createBufferSource(), level = audio.createGain();
        data.copyToChannel(samples, 0); source.buffer = data; source.loop = true; level.gain.value = 0; source.connect(level).connect(groups.effects); source.start(); beat = { source, level, volume: 0 };
      }
      if (Math.abs(beat.volume - volume) > .02) { beat.volume = volume; beat.level.gain.setTargetAtTime(volume, audio.currentTime, .05); }
    },
    close() { audio?.close().catch(() => {}); }
  };
}
