// All cues follow scene time so that background tabs and pauses stay quiet.
export function createThrillAudio() {
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const mix = ctx.createGain(), wind = ctx.createGain(), filter = ctx.createBiquadFilter();
  mix.gain.value = wind.gain.value = 0;
  mix.connect(ctx.destination);
  const noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const source = ctx.createBufferSource();
  source.buffer = noise;
  source.loop = true;
  source.connect(filter).connect(wind).connect(mix);
  source.start();
  let enabled = false, previous = -1, wasFright = false, wasRebound = false;
  const voices = new Set();
  function hit(from, to, length, amplitude, type = 'sine', delay = 0) {
    const osc = ctx.createOscillator(), gain = ctx.createGain(), at = ctx.currentTime + delay;
    osc.type = type;
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + length);
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(amplitude, at + .005);
    gain.gain.exponentialRampToValueAtTime(.0001, at + length);
    osc.connect(gain).connect(mix);
    voices.add(osc);
    osc.onended = () => voices.delete(osc);
    osc.start(at);
    osc.stop(at + length);
  }
  function silence() {
    mix.gain.setTargetAtTime(0, ctx.currentTime, .008);
    for (const osc of voices) osc.stop();
    voices.clear();
    previous = -1;
  }
  function update(mode, t, {volume, fright, shatter, rebound}) {
    if (!enabled) return;
    const now = ctx.currentTime;
    mix.gain.setTargetAtTime(.7, now, .012);
    wind.gain.setTargetAtTime(volume, now, .045);
    filter.frequency.setTargetAtTime(shatter ? 5400 : 180 + volume * 9500, now, .035);
    const step = period => Math.floor(previous / period) !== Math.floor(t / period);
    if (previous >= 0) {
      if (mode === 'coaster' && step(t < 7 ? .34 : .12)) hit(150, 45, .09, .09, 'triangle');
      if (mode === 'bridge' && previous < 5.42 && t >= 5.42) hit(1950, 480, .14, .08, 'triangle');
      if (shatter && previous < 6.25) {
        hit(135, 34, .55, .3);
        for (let i = 0; i < 14; i++) hit(900 + i * 217, 750 + i * 180, .29, .045, 'sine', i * .023);
      }
      if (mode === 'bungee' && t < 3 && step(1)) hit(520, 380, .21, .075);
      if (rebound && !wasRebound) hit(180, 32, .7, .25, 'triangle');
      if (fright && !wasFright) {
        hit(170, 32, 1.1, .32);
        hit(490, 66, .8, .1, 'sawtooth');
        hit(510, 80, .95, .085, 'sawtooth');
      }
      if (mode === 'scare' && !fright && step(.84)) {
        hit(88, 40, .22, .15);
        hit(72, 37, .22, .09, 'sine', .15);
      }
    }
    previous = t;
    wasFright = fright;
    wasRebound = rebound;
  }
  return {
    async enable() { await ctx.resume(); enabled = true; },
    disable() { enabled = false; silence(); },
    silence, update
  };
}
