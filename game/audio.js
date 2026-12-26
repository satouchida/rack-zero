// Procedural Web Audio synthesizer for Rack Zero: Night Shift.
// Zero autoplay before first trusted gesture; routes every cue through dedicated gain + master limiter.
(() => {
  let ctx = null;
  let master = null;
  let muted = false;

  function ensureContext() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC({ latencyHint: 'interactive', sampleRate: 48000 });
    } catch {
      ctx = new AC({ latencyHint: 'interactive' });
    }
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.65;
    master.connect(ctx.destination);
    return ctx;
  }

  function scheduleTone({ cue, role, occurrence, freqs, dur, type = 'triangle', peak = 0.28, slide = false }) {
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime;
    const cueGain = ac.createGain();
    cueGain.connect(master);

    const end = now + dur;
    cueGain.gain.setValueAtTime(0.0001, now);
    cueGain.gain.linearRampToValueAtTime(muted ? 0.0001 : peak, now + 0.012);
    cueGain.gain.exponentialRampToValueAtTime(0.0001, end);

    if (cue && role && occurrence) {
      window.__GA_AUDIO_PROBE__?.observeStinger?.(cue, cueGain, now, end, { role, occurrence });
    }

    freqs.forEach((f, idx) => {
      const osc = ac.createOscillator();
      osc.type = type;
      const startAt = now + (slide ? 0 : idx * (dur / Math.max(2, freqs.length * 1.4)));
      osc.frequency.setValueAtTime(f, startAt);
      if (slide && idx === 0 && freqs.length > 1) {
        osc.frequency.exponentialRampToValueAtTime(freqs[1], end);
      }
      osc.connect(cueGain);
      osc.start(startAt);
      osc.stop(end + 0.02);
    });
  }

  function setMuted(next) {
    muted = Boolean(next);
    if (ctx && master) {
      const now = ctx.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(master.gain.value, now);
      master.gain.linearRampToValueAtTime(muted ? 0 : 0.65, now + 0.015);
    }
    return muted;
  }

  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden && ctx.state === 'running') ctx.suspend().catch(() => {});
    else if (!document.hidden && !muted && ctx.state === 'suspended') ctx.resume().catch(() => {});
  });

  window.RackAudio = {
    unlock: ensureContext,
    isMuted: () => muted,
    toggleMute: () => setMuted(!muted),
    setMuted,
    playStart(occurrence) {
      scheduleTone({ cue: 'open', role: 'ack', occurrence, freqs: [330, 440, 554], dur: 0.22, type: 'triangle', peak: 0.24 });
    },
    playTick(occurrence) {
      scheduleTone({ cue: 'key-click', role: 'ui', occurrence, freqs: [620], dur: 0.07, type: 'sine', peak: 0.16 });
    },
    playSuccess(occurrence) {
      scheduleTone({ cue: 'fix-ok', role: 'contact', occurrence, freqs: [440, 554, 659], dur: 0.24, type: 'triangle', peak: 0.30 });
    },
    playCostly(occurrence) {
      scheduleTone({ cue: 'fault-cost', role: 'mistake', occurrence, freqs: [220, 145], dur: 0.28, type: 'sawtooth', peak: 0.26, slide: true });
    },
    playWin(occurrence) {
      scheduleTone({ cue: 'dawn-win', role: 'win', occurrence, freqs: [392, 493.88, 587.33, 783.99], dur: 0.42, type: 'triangle', peak: 0.34 });
    },
    playLoss(occurrence) {
      scheduleTone({ cue: 'rack-trip', role: 'loss', occurrence, freqs: [196, 130.81, 98], dur: 0.45, type: 'sawtooth', peak: 0.32 });
    },
    playRetry(occurrence) {
      scheduleTone({ cue: 'shift-retry', role: 'ack', occurrence, freqs: [392, 523.25], dur: 0.20, type: 'triangle', peak: 0.24 });
    },
  };
})();
