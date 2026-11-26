// Synthesised sound, no audio files: an engine whose pitch and growl follow the throttle, wind
// that rises with airspeed, a stall horn, a chime for each ring and a thump for touchdown or crash.
// It starts on the first key or click, as browsers require.

export function createAudio() {
  let ctx = null, engine = null, engineGain = null, wind = null, windGain = null, horn = null, hornGain = null, master = null;
  let muted = false;

  function start() {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
    engine = ctx.createOscillator(); engine.type = 'sawtooth';
    const sub = ctx.createOscillator(); sub.type = 'square';
    const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 600;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engine.connect(filter); sub.connect(filter); filter.connect(engineGain); engineGain.connect(master);
    engine.start(); sub.start();
    engine.sub = sub; engine.filter = filter;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    wind = ctx.createBufferSource(); wind.buffer = buffer; wind.loop = true;
    const wf = ctx.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 900; wf.Q.value = 0.6;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    wind.connect(wf); wf.connect(windGain); windGain.connect(master); wind.start();
    horn = ctx.createOscillator(); horn.type = 'square'; horn.frequency.value = 430;
    hornGain = ctx.createGain(); hornGain.gain.value = 0;
    horn.connect(hornGain); hornGain.connect(master); horn.start();
  }

  function update(state, speed) {
    if (!ctx) return;
    const t = ctx.currentTime;
    const rpm = state.engineOn && !state.crashed ? 0.3 + state.throttle * 0.7 : 0;
    engine.frequency.setTargetAtTime(48 + rpm * 70, t, 0.1);
    engine.sub.frequency.setTargetAtTime(24 + rpm * 35, t, 0.1);
    engine.filter.frequency.setTargetAtTime(300 + rpm * 900, t, 0.1);
    engineGain.gain.setTargetAtTime(muted ? 0 : rpm * 0.16, t, 0.15);
    windGain.gain.setTargetAtTime(muted || state.crashed ? 0 : Math.min(speed / 110, 1) * 0.12, t, 0.2);
    const hornOn = state.stalled && !state.crashed && Math.floor(t * 4) % 2 === 0;
    hornGain.gain.setTargetAtTime(muted || !hornOn ? 0 : 0.05, t, 0.02);
  }

  function blip(freq, duration, type = 'sine', volume = 0.2, slide = 1) {
    if (!ctx || muted) return;
    const o = ctx.createOscillator(); o.type = type;
    const g = ctx.createGain();
    o.frequency.setValueAtTime(freq, ctx.currentTime);
    o.frequency.exponentialRampToValueAtTime(freq * slide, ctx.currentTime + duration);
    g.gain.setValueAtTime(volume, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    o.connect(g); g.connect(master);
    o.start(); o.stop(ctx.currentTime + duration);
  }

  return {
    start,
    update,
    ring() { blip(880, 0.25, 'triangle', 0.25, 1.5); setTimeout(() => blip(1320, 0.3, 'triangle', 0.2), 90); },
    touchdown() { blip(120, 0.25, 'sine', 0.35, 0.5); },
    crash() { blip(90, 1.2, 'sawtooth', 0.5, 0.2); },
    success() { [660, 880, 1100].forEach((f, i) => setTimeout(() => blip(f, 0.35, 'triangle', 0.22), i * 140)); },
    toggleMute() { muted = !muted; return muted; },
  };
}
