/**
 * Delicate procedural Web Audio soundscape — warm golden ambient pad + gentle harmonic chimes
 * triggered on germination, bud formation, full bloom, and "Sorry Yaar" reformation.
 * Zero external audio downloads required.
 */
export function createAmbientAudio() {
  let ctx = null;
  let master = null;
  let enabled = false;
  let drones = [];

  function initContext() {
    if (ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    ctx = new AudioCtx();
    master = ctx.createGain();
    master.gain.value = 0.0001;
    master.connect(ctx.destination);

    // Gentle lowpass filter for silky cinematic warmth
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    filter.Q.value = 0.8;
    filter.connect(master);

    // Soft suspended major-9th drone (D3, A3, E4, F#4)
    const freqs = [146.83, 220.0, 329.63, 369.99];
    drones = freqs.map((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.value = f;

      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.value = 0.08 + idx * 0.035;
      lfoGain.gain.value = 0.015;
      lfo.connect(lfoGain);

      const g = ctx.createGain();
      g.gain.value = idx === 0 ? 0.14 : 0.055;
      lfoGain.connect(g.gain);

      osc.connect(g);
      g.connect(filter);
      osc.start();
      lfo.start();
      return { osc, lfo, g };
    });
  }

  function playChime(cue) {
    if (!enabled || !ctx) return;
    if (ctx.state === 'suspended') return;

    const now = ctx.currentTime;
    const chords = {
      germination: [293.66, 369.99, 440.0],
      bud: [329.63, 440.0, 554.37],
      bloom: [293.66, 369.99, 440.0, 587.33, 739.99],
      sorry: [220.0, 329.63, 440.0, 659.25]
    };
    const notes = chords[cue] || chords.bloom;
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = now + i * 0.16;
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(0.055 / notes.length * 2.2, start + 0.12);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 3.4);
      osc.connect(g);
      g.connect(master);
      osc.start(start);
      osc.stop(start + 3.5);
    });
  }

  async function toggle() {
    initContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    enabled = !enabled;
    const now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), now);
    master.gain.exponentialRampToValueAtTime(enabled ? 0.42 : 0.0001, now + 0.8);
    if (enabled) {
      playChime('bud');
    }
    return enabled;
  }

  return {
    toggle,
    playChime,
    isEnabled: () => enabled,
    dispose() {
      drones.forEach(({ osc, lfo }) => {
        try {
          osc.stop();
          lfo.stop();
        } catch {
          // ignore already stopped
        }
      });
      if (ctx) {
        ctx.close().catch(() => {});
        ctx = null;
      }
    }
  };
}
