/* All sounds are synthesised, so there are no audio files to load. */
(function (root) {
  'use strict';

  let ctx = null;
  let noise = null;
  let enabled = true;

  // Browsers only allow audio after a tap, so the context is created on first use.
  function ready() {
    if (!enabled) return false;
    const Ctor = root.AudioContext || root.webkitAudioContext;
    if (!Ctor) return false;
    if (!ctx) {
      ctx = new Ctor();
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume();
    return true;
  }

  function tone(freq, start, length, volume, { type = 'sine', to = freq } = {}) {
    const t = ctx.currentTime + start;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + length);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + length + 0.02);
  }

  root.Sound = {
    setEnabled(on) { enabled = on; },
    pick() { if (ready()) tone(520, 0, 0.09, 0.09, { to: 700 }); },
    drop() { if (ready()) tone(480, 0, 0.09, 0.07, { to: 340 }); },
    nope() { if (ready()) tone(170, 0, 0.14, 0.12, { type: 'triangle', to: 120 }); },
    /** Short metal click with a drip behind it. */
    turn() {
      if (!ready()) return;
      tone(190, 0, 0.05, 0.16, { type: 'triangle', to: 130 });
      tone(620, 0.05, 0.06, 0.04, { to: 900 });
    },
    /** Soft note that climbs with the size of a merged tile. */
    merge(step) { if (ready()) tone(220 * 2 ** (Math.min(step, 14) / 7), 0, 0.16, 0.13, { type: 'triangle' }); },
    /** Bubbly burst, a longer run for bigger groups. */
    pop(size) {
      if (!ready()) return;
      for (let i = 0; i < Math.min(size, 8); i++) {
        tone(360 + i * 70 + Math.random() * 40, i * 0.028, 0.09, 0.1, { to: 760 + i * 90 });
      }
    },
    /** Gurgle whose pitch climbs with the fill level, like a real bottle. */
    pour(seconds, fromLevel, toLevel) {
      if (!ready()) return;
      const t = ctx.currentTime;
      const src = ctx.createBufferSource();
      const band = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      src.buffer = noise;
      band.type = 'bandpass';
      band.Q.value = 5;
      band.frequency.setValueAtTime(420 + fromLevel * 260, t);
      band.frequency.linearRampToValueAtTime(420 + toLevel * 260, t + seconds);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.2, t + 0.05);
      gain.gain.setValueAtTime(0.2, t + seconds);
      gain.gain.linearRampToValueAtTime(0.0001, t + seconds + 0.09);
      src.connect(band).connect(gain).connect(ctx.destination);
      src.start(t);
      src.stop(t + seconds + 0.1);
      for (let at = 0.03; at < seconds; at += 0.055 + Math.random() * 0.04) {
        const f = 300 + (fromLevel + (toLevel - fromLevel) * (at / seconds)) * 130 + Math.random() * 120;
        tone(f, at, 0.07, 0.05, { to: f * 1.6 });
      }
    },
    /** Steam whistle, two short and one long. */
    whistle() {
      if (!ready()) return;
      for (const [at, length] of [[0, 0.16], [0.26, 0.16], [0.52, 0.6]]) {
        for (const f of [622, 740, 932]) tone(f, at, length, 0.05, { type: 'triangle', to: f * 1.01 });
      }
    },
    /** A soft horn in the distance. */
    toot() { if (ready()) for (const f of [311, 370]) tone(f, 0, 0.28, 0.04, { type: 'triangle', to: f * 0.98 }); },
    /** Small knocks for pinball. */
    tick() { if (ready()) tone(900, 0, 0.03, 0.025, { to: 600 }); },
    flip() { if (ready()) tone(150, 0, 0.05, 0.14, { type: 'triangle', to: 90 }); },
    whoosh() { if (ready()) tone(180, 0, 0.28, 0.1, { type: 'triangle', to: 620 }); },
    /** A drop in a pan: pitch in hertz. */
    plink(freq, length = 0.5) {
      if (!ready()) return;
      tone(freq, 0, length, 0.16, { type: 'triangle' });
      tone(freq * 2.76, 0, length * 0.4, 0.04);
      tone(1500, 0, 0.03, 0.03, { to: 700 });
    },
    cork() { if (ready()) { tone(300, 0.18, 0.08, 0.25, { to: 760 }); tone(784, 0.27, 0.3, 0.07); } },
    win() { if (ready()) [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, 0.5, 0.1, { type: 'triangle' })); },
  };
})(window);
