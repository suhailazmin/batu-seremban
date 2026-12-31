// The quiet sound of each background, made in code. Each is worked out once as a loop, away from the game's own thread,
// then only played back, so it costs a phone almost nothing while playing.
// Nothing here may sound like the "time to catch" ding (1320 Hz and falling), so no bells and no notes near it.
const RATE = 22050;
const LENGTH = 24; // seconds before it repeats
const LEAD = 1; // seconds at the start that are never heard, while the filters settle
export const LOOP = { start: LEAD, end: LEAD + LENGTH };

const rand = (a, b) => a + Math.random() * (b - a);
// Smooth ups and downs that end where they began, so the loop has no seam. 0 to 1. times: how many in one loop.
const swell = (times, shift = 0) => (part) => 0.5 - 0.5 * Math.cos((part * times + shift) * Math.PI * 2);

// Moves a volume or pitch along a curve. shape gets 0 to 1, its place in the loop.
function follow(param, shape, low, high) {
  const points = 400;
  const seconds = LEAD + LENGTH;
  const curve = Float32Array.from({ length: points }, (_, i) => {
    const time = (i / (points - 1)) * seconds - LEAD;
    return low + (high - low) * shape((((time / LENGTH) % 1) + 1) % 1);
  });
  param.setValueCurveAtTime(curve, 0, seconds);
}
// Rushing sounds: wind, waves, water. The noise is as long as the loop, so it meets itself exactly.
function rush(audio, { type = 'lowpass', pitch, sharp = 0.5, volume, shape = () => 1 }) {
  const noise = audio.createBuffer(1, LENGTH * RATE, RATE);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const source = audio.createBufferSource();
  const filter = audio.createBiquadFilter();
  const gain = audio.createGain();
  Object.assign(source, { buffer: noise, loop: true });
  filter.type = type;
  filter.Q.value = sharp;
  follow(filter.frequency, shape, ...pitch);
  follow(gain.gain, shape, ...volume);
  source.connect(filter).connect(gain).connect(audio.destination);
  source.start();
}
// One animal or drop: short notes that slide from one pitch to another. notes: [{ at, length, from, to, volume }], in order.
function voice(audio, notes, type = 'sine') {
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = type;
  gain.gain.value = 0;
  let free = LEAD;
  for (const { at, length, from, to, volume } of notes) {
    const start = LEAD + at;
    // Notes never overlap, and none crosses the seam.
    if (start < free || start + length > LOOP.end) continue;
    free = start + length;
    osc.frequency.setValueAtTime(from, start);
    osc.frequency.linearRampToValueAtTime(to, free);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + length * 0.3);
    gain.gain.linearRampToValueAtTime(0, free);
  }
  osc.connect(gain).connect(audio.destination);
  osc.start();
}
// The same note again and again, like a chirp. more: what changes from the usual note.
const repeat = (times, gap, at, note) => Array.from({ length: times }, (_, i) => ({ ...note, at: at + i * gap }));

// Small birds, each with its own way of singing. songs: when they sing, in seconds.
function birds(audio, songs, volume) {
  for (const [at, pitch, times, gap] of songs) {
    voice(audio, repeat(times, gap, at, { length: 0.09, from: pitch, to: pitch * rand(1.15, 1.35), volume: volume * rand(0.6, 1) }));
  }
}

export const AMBIENCE = {
  // Coconut leaves in a breeze, birds, and hens under the house.
  kampung(audio) {
    rush(audio, { pitch: [320, 620], volume: [0.012, 0.034], shape: swell(2) });
    rush(audio, { type: 'highpass', pitch: [3000, 3600], volume: [0.0005, 0.003], shape: swell(5) });
    birds(audio, [[1.5, 2900, 4, 0.16], [6.8, 3700, 3, 0.22], [11.2, 2900, 5, 0.16], [16.4, 3300, 2, 0.3], [20.6, 3700, 4, 0.22]], 0.013);
    for (const [at, times] of [[4, 4], [13.6, 3], [18.5, 5]]) {
      voice(audio, repeat(times, 0.34, at, { length: 0.1, from: 520, to: 360, volume: 0.012 }), 'triangle');
    }
  },
  // Waves that roll in, break, and hiss as they run back.
  beach(audio) {
    const wave = (late) => (part) => {
      const at = (part * 3 + 1 - late) % 1;
      const size = [1, 0.65, 0.85][Math.floor((part * 3 + 3 - late) % 3)];
      return size * (at < 0.35 ? Math.sin((at / 0.35) * (Math.PI / 2)) ** 2 : Math.cos(((at - 0.35) / 0.65) * (Math.PI / 2)) ** 2);
    };
    rush(audio, { pitch: [220, 900], volume: [0.012, 0.045], shape: wave(0) });
    rush(audio, { type: 'highpass', pitch: [2600, 1900], volume: [0.001, 0.009], shape: wave(0.12) });
  },
  // Wind over an open field, with larks and grasshoppers.
  padang(audio) {
    rush(audio, { pitch: [260, 560], volume: [0.018, 0.05], shape: swell(3) });
    rush(audio, { type: 'highpass', pitch: [2800, 3400], volume: [0.0005, 0.004], shape: swell(3, 0.9) });
    birds(audio, [[2.2, 3400, 7, 0.12], [9.4, 4100, 5, 0.14], [17.3, 3400, 8, 0.12]], 0.011);
    for (const at of [5.5, 13, 21]) voice(audio, repeat(16, 0.06, at, { length: 0.035, from: 5600, to: 5400, volume: 0.005 }));
  },
  // The air well of a Peranakan house: a small fountain, and sparrows on the roof.
  tiles(audio) {
    rush(audio, { type: 'bandpass', pitch: [1900, 2300], sharp: 1.2, volume: [0.006, 0.009], shape: swell(4) });
    rush(audio, { pitch: [260, 320], volume: [0.012, 0.02], shape: swell(3) });
    for (let i = 0; i < 3; i++) {
      const drops = [];
      for (let at = rand(0, 0.3); at < LENGTH; at += rand(0.12, 0.7)) {
        const from = rand(380, 700);
        drops.push({ at, length: rand(0.04, 0.09), from, to: from * 1.45, volume: rand(0.004, 0.014) });
      }
      voice(audio, drops);
    }
    birds(audio, [[3.4, 3900, 2, 0.2], [8.9, 4300, 3, 0.18], [15.2, 3900, 2, 0.24], [21, 4300, 2, 0.2]], 0.009);
  },
  // Crickets near and far, and a frog or two.
  night(audio) {
    const cricket = (first, gap, pitch, volume) => {
      const chirps = [];
      for (let at = first; at < LENGTH; at += gap * rand(0.96, 1.04)) chirps.push(...repeat(4, 0.042, at, { length: 0.03, from: pitch, to: pitch, volume }));
      voice(audio, chirps);
    };
    cricket(0.1, 0.78, 4300, 0.011);
    cricket(0.4, 1.13, 4750, 0.006);
    cricket(0.7, 0.61, 5200, 0.003);
    for (const [at, pitch, times] of [[3.2, 210, 2], [9.7, 260, 3], [15.1, 210, 2], [20.4, 260, 2]]) {
      const croaks = [];
      for (let i = 0; i < times; i++) croaks.push(...repeat(9, 0.024, at + i * 0.6, { length: 0.02, from: pitch * 1.1, to: pitch, volume: 0.035 }));
      voice(audio, croaks, 'triangle');
    }
    rush(audio, { pitch: [200, 340], volume: [0.012, 0.024], shape: swell(2) });
  },
};

// Works out the sound of one background. Play it between LOOP.start and LOOP.end.
export async function createAmbience(id) {
  const audio = new OfflineAudioContext(1, LOOP.end * RATE, RATE);
  AMBIENCE[id](audio);
  return audio.startRendering();
}
