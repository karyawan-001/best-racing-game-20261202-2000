// audio.js — tiny WebAudio synth for engine, skids, beeps and fanfare.
// Every method is safe to call before any user gesture and safe when
// WebAudio is unavailable: everything no-ops instead of throwing.

export function makeAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let engineFilter = null;
  let noiseBuf = null;
  let skidSrc = null;
  let skidGain = null;
  let muted = false;
  let started = false;

  function supported() {
    try {
      return typeof window !== 'undefined' &&
        (window.AudioContext || window.webkitAudioContext);
    } catch (e) { return false; }
  }

  function ensure() {
    if (ctx || !supported()) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      if (ctx.state === 'suspended' && ctx.resume) ctx.resume().catch(function () {});
      // Shared noise buffer for skid sounds.
      const len = ctx.sampleRate;
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      started = true;
    } catch (e) { ctx = null; }
    return ctx;
  }

  function engineNodes() {
    if (!ctx) return false;
    if (engineOsc) return true;
    try {
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 55;
      engineOsc2 = ctx.createOscillator();
      engineOsc2.type = 'square';
      engineOsc2.frequency.value = 28;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      filter.Q.value = 2;
      engineFilter = filter;
      engineOsc.connect(filter);
      engineOsc2.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engineOsc.start();
      engineOsc2.start();
      return true;
    } catch (e) { engineOsc = null; return false; }
  }

  // speed01: 0..1, drift: boolean. Call every frame; cheap when muted.
  function setEngine(speed01, drift) {
    if (muted) { if (engineGain) { try { engineGain.gain.value = 0; } catch (e) {} } return; }
    if (!ensure()) return;
    if (!engineNodes()) return;
    try {
      if (ctx.state === 'suspended') ctx.resume().catch(function () {});
      const s = Math.max(0, Math.min(1, speed01 || 0));
      const t = ctx.currentTime;
      const freq = 52 + s * 175 + (drift ? 22 : 0);
      engineOsc.frequency.setTargetAtTime(freq, t, 0.06);
      engineOsc2.frequency.setTargetAtTime(freq * 0.5, t, 0.06);
      // The engine gets brighter as it revs: open the lowpass with speed.
      if (engineFilter) engineFilter.frequency.setTargetAtTime(500 + s * 2600, t, 0.1);
      const vol = 0.015 + s * 0.055 + (drift ? 0.012 : 0);
      engineGain.gain.setTargetAtTime(vol, t, 0.08);
      if (drift) startSkid(); else stopSkid();
    } catch (e) { /* audio must never break the game */ }
  }

  function startSkid() {
    if (!ctx || !noiseBuf || skidSrc) return;
    try {
      skidSrc = ctx.createBufferSource();
      skidSrc.buffer = noiseBuf;
      skidSrc.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = 1400; bp.Q.value = 1.2;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0.05;
      skidSrc.connect(bp); bp.connect(skidGain); skidGain.connect(ctx.destination);
      skidSrc.start();
    } catch (e) { skidSrc = null; }
  }

  function stopSkid() {
    if (!skidSrc) return;
    try { skidSrc.stop(); } catch (e) {}
    skidSrc = null; skidGain = null;
  }

  function tone(freq, dur, type, vol, when) {
    if (!ensure()) return;
    try {
      const t0 = ctx.currentTime + (when || 0);
      const o = ctx.createOscillator();
      o.type = type || 'sine';
      o.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(vol || 0.16, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      o.connect(g); g.connect(ctx.destination);
      o.start(t0); o.stop(t0 + dur + 0.05);
    } catch (e) {}
  }

  // final=true plays the higher GO tone.
  function beep(final) {
    if (muted) return;
    if (final) { tone(880, 0.5, 'sine', 0.2, 0); tone(1320, 0.4, 'sine', 0.08, 0); }
    else tone(440, 0.22, 'sine', 0.18, 0);
  }

  function fanfare() {
    if (muted) return;
    const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
    for (let i = 0; i < notes.length; i++) tone(notes[i], 0.32, 'triangle', 0.16, i * 0.13);
    tone(1318.5, 0.7, 'triangle', 0.12, notes.length * 0.13);
  }

  function click() {
    if (muted) return;
    tone(1200, 0.06, 'square', 0.06, 0);
  }

  function setMuted(m) {
    muted = !!m;
    if (muted) {
      stopSkid();
      if (engineGain) { try { engineGain.gain.value = 0; } catch (e) {} }
    }
  }

  function isMuted() { return muted; }
  function isStarted() { return started; }

  return { ensure, setEngine, beep, fanfare, click, setMuted, isMuted, isStarted };
}
