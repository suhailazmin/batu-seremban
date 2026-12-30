// Small sounds made in code, so no audio files are needed.
let ctx;
let master; // every sound goes through here, so muting is instant
let muted = false;
export function setMuted(value) {
  muted = value;
  if (master) master.gain.value = muted ? 0 : 1;
}
export function unlockSound() {
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.connect(ctx.destination);
    setMuted(muted);
  }
  // iPhones say 'interrupted', not 'suspended', after a phone call or a locked screen.
  if (ctx.state !== 'running') ctx.resume().catch(() => { /* not allowed yet: the next tap tries again */ });
}
// Shakes the phone. iPhones and computers cannot, so nothing happens there. Muting stops this too.
export const buzz = (pattern) => { if (!muted) navigator.vibrate?.(pattern); };
function tone(freq, length, volume, type = 'sine', delay = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  osc.frequency.exponentialRampToValueAtTime(freq * 0.6, t + length);
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + length);
  osc.connect(gain).connect(master);
  osc.start(t);
  osc.stop(t + length);
}
export const clack = (v = 0.25) => {
  tone(1500 + Math.random() * 700, 0.05, v, 'triangle');
  tone(520, 0.07, v * 0.7);
};
export const whoosh = () => tone(260, 0.16, 0.08);
export const ding = () => tone(1320, 0.18, 0.14); // time to catch
export const cheer = () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.25, 0.16, 'triangle', i * 0.1));
export const sad = () => [330, 247].forEach((f, i) => tone(f, 0.28, 0.16, 'triangle', i * 0.18));
export const coinSound = () => [988, 1319].forEach((f, i) => tone(f, 0.22, 0.12, 'triangle', i * 0.08));
