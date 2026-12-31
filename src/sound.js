import { createAmbience, LOOP } from './ambience.js';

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
    playAmbience();
    // Silent while the player is in another app, or the phone is locked.
    document.addEventListener('visibilitychange', () => {
      (document.hidden ? ctx.suspend() : ctx.resume()).catch(() => { /* not allowed yet: the next tap tries again */ });
    });
  }
  // iPhones say 'interrupted', not 'suspended', after a phone call or a locked screen.
  if (ctx.state !== 'running') ctx.resume().catch(() => { /* not allowed yet: the next tap tries again */ });
}

// ---------- The quiet sound of the background ----------
const FADE = 1.2; // seconds to change from one to the next
const AMBIENCE_VOLUME = 2; // of all of them. Keep it well under the other sounds
let place; // the background in use
let made; // { place, buffer }: the last one worked out
let playing; // { place, gain, source }
export function setAmbience(id) {
  place = id;
  if (ctx) playAmbience(); // browsers allow no sound before the first tap, and unlockSound() starts it then
}
function makeAmbience(id) {
  if (made?.place !== id) made = { place: id, buffer: createAmbience(id).catch(() => null) }; // the game is fine without it
  return made.buffer;
}
// Works it out ahead, so the first tap does not have to wait for it.
export const prepareAmbience = () => { makeAmbience(place); };
async function playAmbience() {
  const wanted = place;
  if (!wanted || playing?.place === wanted) return;
  const buffer = await makeAmbience(wanted);
  if (!buffer || wanted !== place || playing?.place === wanted) return; // changed again in the meantime
  const now = ctx.currentTime;
  if (playing) {
    playing.gain.gain.setTargetAtTime(0, now, FADE / 4);
    playing.source.stop(now + FADE * 2);
  }
  const source = ctx.createBufferSource();
  const gain = ctx.createGain();
  Object.assign(source, { buffer, loop: true, loopStart: LOOP.start, loopEnd: LOOP.end });
  gain.gain.value = 0;
  gain.gain.setTargetAtTime(AMBIENCE_VOLUME, now, FADE / 4); // can be cut short by the next one without a jump
  source.connect(gain).connect(master);
  source.start(now, LOOP.start);
  playing = { place: wanted, gain, source };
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
