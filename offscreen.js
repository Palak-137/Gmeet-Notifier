// offscreen.js — runs in offscreen document, has access to Web Audio API

chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === "PLAY_RING") {
    playRing(msg.duration || 2000);
  }
});

function playRing(durationMs) {
  const ctx = new AudioContext();
  const now = ctx.currentTime;

  // Classic phone ring pattern:
  // "brring" (0.4s) → silence (0.2s) → "brring" (0.4s) → silence (0.2s) → ...
  // Each "brring" = dual-tone (480Hz + 440Hz) with 25Hz tremolo warble

  const RING_ON  = 0.4;  // seconds of ringing
  const RING_OFF = 0.2;  // seconds of silence between rings
  const CYCLE    = RING_ON + RING_OFF;
  const totalSec = durationMs / 1000;

  // How many ring bursts fit in the duration
  const numBursts = Math.ceil(totalSec / CYCLE);

  for (let i = 0; i < numBursts; i++) {
    const burstStart = now + i * CYCLE;
    const burstEnd   = burstStart + Math.min(RING_ON, totalSec - i * CYCLE);

    if (burstEnd <= burstStart) break;

    phoneBurst(ctx, burstStart, burstEnd - burstStart);
  }

  setTimeout(() => ctx.close(), durationMs + 300);
}

function phoneBurst(ctx, startSec, durationSec) {
  // Dual-tone (like a real phone): 480 Hz + 440 Hz mixed
  const freqs = [480, 440];

  // Master gain for this burst (envelope: fast attack, hold, fast release)
  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(0, startSec);
  masterGain.gain.linearRampToValueAtTime(0.5, startSec + 0.02);  // 20ms attack
  masterGain.gain.setValueAtTime(0.5, startSec + durationSec - 0.03);
  masterGain.gain.linearRampToValueAtTime(0, startSec + durationSec); // 30ms release
  masterGain.connect(ctx.destination);

  // Tremolo LFO — 25 Hz amplitude modulation creates the "warbling brring" effect
  const lfo = ctx.createOscillator();
  const lfoGain = ctx.createGain();
  lfo.type = "sine";
  lfo.frequency.setValueAtTime(25, startSec);
  lfoGain.gain.setValueAtTime(0.4, startSec); // depth of wobble
  lfo.connect(lfoGain);

  for (const freq of freqs) {
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, startSec);
    oscGain.gain.setValueAtTime(0.5, startSec); // base volume per tone

    // LFO modulates each oscillator's gain to create warble
    lfoGain.connect(oscGain.gain);

    osc.connect(oscGain);
    oscGain.connect(masterGain);

    osc.start(startSec);
    osc.stop(startSec + durationSec);
  }

  lfo.start(startSec);
  lfo.stop(startSec + durationSec);
}
