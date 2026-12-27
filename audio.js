/**
 * Lightweight retro Web Audio synthesizer for keypad clicks,
 * classic J2ME-style boot chime, and game sound effects.
 */
const RetroAudio = (() => {
  let ctx = null;
  let enabled = true;

  function ensureCtx() {
    if (!enabled) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function setEnabled(val) {
    enabled = Boolean(val);
  }

  function isEnabled() {
    return enabled;
  }

  function tone(freq, duration = 0.06, type = 'square', gainVal = 0.06, delay = 0) {
    const ac = ensureCtx();
    if (!ac) return;
    const now = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  return {
    setEnabled,
    isEnabled,
    click() {
      tone(680, 0.025, 'triangle', 0.035);
    },
    boot() {
      tone(523.25, 0.11, 'triangle', 0.06, 0);
      tone(659.25, 0.11, 'triangle', 0.06, 0.11);
      tone(783.99, 0.16, 'triangle', 0.06, 0.22);
      tone(1046.5, 0.28, 'triangle', 0.05, 0.36);
    },
    eat() {
      tone(587, 0.05, 'square', 0.05, 0);
      tone(880, 0.07, 'square', 0.05, 0.045);
    },
    hit() {
      tone(440, 0.04, 'square', 0.045, 0);
    },
    brick() {
      tone(520 + Math.random() * 180, 0.05, 'square', 0.045, 0);
    },
    shoot() {
      tone(980, 0.045, 'sawtooth', 0.03, 0);
    },
    boom() {
      tone(140, 0.14, 'sawtooth', 0.07, 0);
      tone(95, 0.16, 'square', 0.05, 0.05);
    },
    line() {
      tone(523, 0.06, 'square', 0.05, 0);
      tone(659, 0.06, 'square', 0.05, 0.06);
      tone(784, 0.1, 'square', 0.05, 0.12);
    },
    gameOver() {
      tone(392, 0.14, 'square', 0.06, 0);
      tone(330, 0.14, 'square', 0.06, 0.14);
      tone(261.6, 0.26, 'square', 0.06, 0.28);
    },
  };
})();
