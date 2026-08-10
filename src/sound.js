// Goofy, non-professional announcement sounds via Web Audio API (no files needed).
let ctx;
export function unlockAudio() {
  try {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === "suspended") ctx.resume();
  } catch (e) {}
}
function tone(type, f0, f1, t0, dur, gain = 0.25) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t0);
  o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(ctx.destination); o.start(t0); o.stop(t0 + dur + 0.05);
}
const sounds = [
  () => { const t = ctx.currentTime; tone("triangle", 500, 140, t, 0.35); tone("sine", 250, 90, t + 0.02, 0.35, 0.15); }, // boing
  () => { const t = ctx.currentTime; tone("square", 180, 220, t, 0.5, 0.18); tone("square", 240, 300, t + 0.05, 0.4, 0.12); }, // party horn
  () => { const t = ctx.currentTime; for (let i = 0; i < 4; i++) tone("sawtooth", 400, 380, t + i * 0.09, 0.07, 0.2); }, // quack
  () => { const t = ctx.currentTime; tone("sine", 300, 260, t, 0.18, 0.22); tone("sine", 250, 210, t + 0.2, 0.22, 0.22); tone("sine", 200, 160, t + 0.45, 0.3, 0.22); }, // wah-wah
];
export function playGoofy() {
  unlockAudio();
  if (!ctx) return;
  try { sounds[Math.floor(Math.random() * sounds.length)](); } catch (e) {}
}
