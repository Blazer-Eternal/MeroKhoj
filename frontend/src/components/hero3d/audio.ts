/**
 * Web Audio detent clicks (guide step 08): a mechanical tick synthesised
 * from a filtered noise burst. No audio files, and the context is created
 * lazily on the first hold-to-turn gesture so autoplay policy is never hit.
 */
export interface Clicker {
  /** Play one detent tick. Rate-limited; never throws. */
  click(strength?: number): void;
  dispose(): void;
}

export function createClicker(): Clicker {
  let ctx: AudioContext | null = null;
  let noise: AudioBuffer | null = null;
  let last = 0;

  function ensure(): AudioContext | null {
    if (ctx) return ctx;
    try {
      ctx = new AudioContext();
      const len = Math.floor(ctx.sampleRate * 0.02);
      noise = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noise.getChannelData(0);
      // Short decaying burst: the "click" of a bezel detent snapping past.
      for (let i = 0; i < len; i += 1) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
      }
      return ctx;
    } catch {
      return null;
    }
  }

  return {
    click(strength = 1) {
      const now = performance.now();
      if (now - last < 40) return; // one tick per 40 ms, whatever the spin speed
      last = now;
      const audio = ensure();
      if (!audio || !noise) return;
      try {
        if (audio.state === 'suspended') void audio.resume();
        if (audio.state !== 'running') return;
        const t = audio.currentTime;
        const src = audio.createBufferSource();
        src.buffer = noise;
        const band = audio.createBiquadFilter();
        band.type = 'bandpass';
        band.frequency.value = 2400 + Math.random() * 700;
        band.Q.value = 2.2;
        const gain = audio.createGain();
        gain.gain.value = 0.1 * strength;
        src.connect(band).connect(gain).connect(audio.destination);
        src.start(t);
        src.stop(t + 0.03);
      } catch {
        // Audio is a nicety; a failed tick must never break the scene.
      }
    },
    dispose() {
      void ctx?.close();
      ctx = null;
      noise = null;
    },
  };
}
