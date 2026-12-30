const files = import.meta.glob('../../../assets/sounds/volley/*.mp3', { eager: true, query: '?url', import: 'default' });
const SOUNDS = Object.fromEntries(Object.entries(files).map(([path, url]) => [path.split('/').pop().replace('.mp3', ''), url]));

export function makeSounds() {
  let audio, master, buffers, muted = false;
  function loop(name, volume) {
    const source = audio.createBufferSource(), level = audio.createGain(), data = buffers[name], margin = .06;
    source.buffer = data; source.loop = true; source.loopStart = margin; source.loopEnd = data.duration - margin; level.gain.value = 0; level.gain.setTargetAtTime(volume, audio.currentTime, 1);
    source.connect(level).connect(master); source.start(0, margin);
  }
  return {
    start() {
      if (audio) return void audio.resume().catch(() => {});
      audio = new AudioContext(); master = audio.createGain(); master.gain.value = muted ? 0 : 1; master.connect(audio.destination);
      const own = audio;
      Promise.all(Object.entries(SOUNDS).map(async ([name, url]) => [name, await own.decodeAudioData(await (await fetch(url)).arrayBuffer())]))
        .then(all => { if (own.state === 'closed') return; buffers = Object.fromEntries(all); loop('waves', .3); }).catch(error => { if (own.state !== 'closed') throw error; });
    },
    play(name, volume = 1, rate = 1, pan = 0) {
      if (!buffers || muted) return;
      const source = audio.createBufferSource(), level = audio.createGain(), place = audio.createStereoPanner();
      source.buffer = buffers[name]; source.playbackRate.value = rate; level.gain.value = volume; place.pan.value = Math.max(-1, Math.min(1, pan));
      source.connect(level).connect(place).connect(master); source.start();
    },
    toggle() { muted = !muted; if (master) master.gain.value = muted ? 0 : 1; return muted; },
    close() { audio?.close().catch(() => {}); }
  };
}
