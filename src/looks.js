import * as THREE from 'three';
import { STONE_R } from './config.js';

// Everything the store sells. These only change looks: every stone set keeps the same shapes, so play stays fair.
// Prices are in config.js, under the same ids.

// pattern: shader code that changes diffuseColor. p = place on the stone (about -1 to 1), c = the stone's own colour.
export const STONE_SETS = {
  river: { name: 'River pebbles', colors: [0x6f7a80, 0xe9e2d2, 0x8c4a35, 0x3f4a4d, 0xb7a27e], roughness: 0.6 },
  cloth: {
    name: 'Cloth bags',
    colors: [0xd23a34, 0xefa51f, 0x1f8a63, 0x2f63bd, 0xe56a9a],
    roughness: 0.95,
    pattern: `float n = step(0.0, sin(p.x * 11.0)) + step(0.0, sin(p.y * 11.0)) + step(0.0, sin(p.z * 11.0));
      diffuseColor.rgb = mix(c, vec3(0.95), n * 0.2);`,
  },
  marble: {
    name: 'Glass marbles',
    colors: [0x1c8fc9, 0xf2efe6, 0xe2532f, 0x35a853, 0xf4c431],
    roughness: 0.12,
    pattern: `float s = sin(p.x * 5.0 + sin(p.y * 4.0) * 2.0 + p.z * 3.0);
      diffuseColor.rgb = mix(c * 0.75, vec3(1.0), smoothstep(0.45, 0.95, s) * 0.85);`,
  },
  kuih: {
    name: 'Kuih lapis',
    colors: [0xe8457c, 0x3fa65a, 0xf08a24, 0x9a5fd0, 0x35a7a7],
    roughness: 0.45,
    pattern: `diffuseColor.rgb = mix(c, vec3(1.0, 0.86, 0.7), smoothstep(-0.12, 0.12, sin(p.y * 12.0 + 0.6)) * 0.85);`,
  },
  gold: {
    name: 'Songket gold',
    colors: [0xf0b323, 0xfbe29a, 0xd98a4e, 0xb8862b, 0xf5cf5f],
    roughness: 0.28,
    metalness: 0.3,
    pattern: `float d = abs(fract(p.x * 2.6) - 0.5) + abs(fract(p.y * 2.6) - 0.5) + abs(fract(p.z * 2.6) - 0.5);
      diffuseColor.rgb = mix(c * 0.45, c, smoothstep(0.42, 0.52, d));`,
  },
};

export function stoneMaterial(set, i) {
  const { colors, roughness, metalness = 0, pattern } = STONE_SETS[set];
  const material = new THREE.MeshStandardMaterial({ color: colors[i], roughness, metalness });
  if (pattern) {
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = `varying vec3 vPlace;\n${shader.vertexShader}`
        .replace('#include <begin_vertex>', `#include <begin_vertex>\nvPlace = position / ${STONE_R.toFixed(4)};`);
      shader.fragmentShader = `varying vec3 vPlace;\n${shader.fragmentShader}`
        .replace('#include <color_fragment>', `#include <color_fragment>\n{ vec3 p = vPlace; vec3 c = diffuseColor.rgb; ${pattern} }`);
    };
    material.customProgramCacheKey = () => set;
  }
  return material;
}

// sky: also the haze far away. mat: keep it a mid tone, so every stone set and the yellow glow stand out on it.
export const BACKGROUNDS = {
  kampung: {
    name: 'Kampung house', sky: 0xe8d3ac, sun: [0xfff0d0, 2.4], ambient: [0xfff4dc, 0x9a7450, 1.7],
    mat: { field: '#8a4a72', band: '#12343b', shoot: '#f2b632', heart: '#c43d5c' }, floor: planks(['#c08a52', '#b9824b', '#c7935c', '#b57d47'], '#6b3f1d'),
  },
  beach: {
    name: 'Beach', sky: 0xa9dcea, sun: [0xfff6e0, 2.6], ambient: [0xe6f7ff, 0xc9a878, 1.7],
    mat: { field: '#4b5590', band: '#0f4a5c', shoot: '#ffd36b', heart: '#ff7d5c' }, floor: sand,
  },
  padang: {
    name: 'Grass field', sky: 0xcfe8c4, sun: [0xfff3c8, 2.5], ambient: [0xf2ffe0, 0x4f7a3a, 1.6],
    mat: { field: '#7d3f6e', band: '#4a1f3d', shoot: '#ffcf4a', heart: '#f07a3c' }, floor: grass,
  },
  tiles: {
    name: 'Peranakan tiles', sky: 0xdfeeea, sun: [0xfff6ea, 2.2], ambient: [0xffffff, 0x9fb5b0, 1.6],
    mat: { field: '#6a4a86', band: '#3a2358', shoot: '#f7c948', heart: '#e0527a' }, floor: tiles,
  },
  night: {
    name: 'Lantern night', sky: 0x17203f, sun: [0xffc27a, 2.5], ambient: [0x8fa4e8, 0x3a2c4a, 1.5],
    mat: { field: '#3d6b8c', band: '#2a1636', shoot: '#ffb84a', heart: '#ff6f5e' }, floor: planks(['#5a5480', '#544e78', '#625c8a', '#4e4871'], '#2a2547'),
  },
};

// The cloth of the sleeve. cuff: the colours of its woven end.
export const SLEEVES = {
  hibiscus: { name: 'Hibiscus batik', cloth: hibiscus, cuff: { field: '#6b1f3d', shoot: '#f2b63c', heart: '#d63a5e' } },
  pelikat: { name: 'Pelikat checks', cloth: pelikat, cuff: { field: '#7c2236', shoot: '#f4e6c8', heart: '#1f5a45' } },
  awan: { name: 'Awan larat', cloth: awan, cuff: { field: '#6b2450', shoot: '#f6e7c6', heart: '#d98a2b' } },
  wau: { name: 'Wau kites', cloth: wau, cuff: { field: '#b52a3c', shoot: '#ffc94d', heart: '#2b3b86' } },
  songket: { name: 'Royal songket', cloth: songket, cuff: { field: '#3d0a20', shoot: '#f5c24a', heart: '#8f1c3c' }, roughness: 0.45, metalness: 0.25 },
};

// ---------- Floors: each draws one 1024px square that repeats without visible edges ----------
const SIZE = 1024;
const any = (lo, hi) => lo + Math.random() * (hi - lo);
// Draws a small mark, and again on the other side if it crosses an edge.
function wrapped(g, x, y, reach, draw) {
  const places = (at) => (at < reach ? [at, at + SIZE] : at > SIZE - reach ? [at, at - SIZE] : [at]);
  for (const px of places(x)) for (const py of places(y)) draw(px, py);
}
function planks(tones, gap) {
  return (g) => {
    for (let i = 0; i < 4; i++) {
      g.fillStyle = tones[i];
      g.fillRect(i * 256, 0, 256, SIZE);
      for (let k = 0; k < 45; k++) {
        g.strokeStyle = `rgba(80,42,14,${any(0.04, 0.14)})`;
        g.lineWidth = any(1, 3);
        const x = i * 256 + Math.random() * 256;
        g.beginPath();
        g.moveTo(x, 0);
        g.bezierCurveTo(x + 10, 340, x - 10, 680, x, SIZE);
        g.stroke();
      }
      g.fillStyle = gap;
      g.fillRect(i * 256, 0, 6, SIZE);
    }
  };
}
function sand(g) {
  g.fillStyle = '#e3c48d';
  g.fillRect(0, 0, SIZE, SIZE);
  // Ripples left by the wind.
  for (let y = 16; y < SIZE; y += 64) {
    for (const [shift, color] of [[0, 'rgba(150,105,55,0.16)'], [12, 'rgba(255,244,214,0.3)']]) {
      g.strokeStyle = color;
      g.lineWidth = 12;
      g.beginPath();
      for (let x = 0; x <= SIZE; x += 16) g.lineTo(x, y + shift + 11 * Math.sin((x / SIZE) * Math.PI * 4 + y));
      g.stroke();
    }
  }
  for (let k = 0; k < 9000; k++) {
    g.fillStyle = k % 2 ? 'rgba(120,80,40,0.28)' : 'rgba(255,250,230,0.45)';
    g.fillRect(any(0, SIZE), any(0, SIZE), 3, 3);
  }
}
function grass(g) {
  g.fillStyle = '#5d9a45';
  g.fillRect(0, 0, SIZE, SIZE);
  g.lineCap = 'round';
  const greens = ['#4b8538', '#6fae50', '#548f3e', '#82bd5c', '#437a34'];
  for (let k = 0; k < 7000; k++) {
    const [lean, tall] = [any(-9, 9), any(14, 34)];
    g.strokeStyle = greens[k % greens.length];
    g.lineWidth = any(2, 5);
    wrapped(g, any(0, SIZE), any(0, SIZE), 40, (x, y) => {
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x, y - tall * 0.6, x + lean, y - tall);
      g.stroke();
    });
  }
}
function tiles(g) {
  const s = SIZE / 4;
  const petal = (r, long, wide) => { g.beginPath(); g.ellipse(0, -r, wide, long, 0, 0, Math.PI * 2); g.fill(); };
  for (let i = 0; i < 16; i++) {
    g.save();
    g.translate((i % 4) * s + s / 2, Math.floor(i / 4) * s + s / 2);
    g.fillStyle = '#f3ead6';
    g.fillRect(-s / 2, -s / 2, s, s);
    for (let q = 0; q < 4; q++) {
      // A quarter circle in each corner joins its neighbours into a full ring.
      for (const [r, color] of [[84, '#2f8f8a'], [66, '#f3ead6'], [54, '#e58aa0'], [26, '#f0bf4c']]) {
        g.fillStyle = color;
        g.beginPath();
        g.moveTo(-s / 2, -s / 2);
        g.arc(-s / 2, -s / 2, r, 0, Math.PI / 2);
        g.fill();
      }
      g.fillStyle = '#d95f7c';
      petal(38, 30, 15);
      g.rotate(Math.PI / 4);
      g.fillStyle = '#2f8f8a';
      petal(32, 22, 9);
      g.rotate(Math.PI / 4);
    }
    g.fillStyle = '#f0bf4c';
    g.beginPath();
    g.arc(0, 0, 14, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#b9ad95';
    g.lineWidth = 4;
    g.strokeRect(-s / 2, -s / 2, s, s);
    g.restore();
  }
}

// Drawn without the graphics card, so handing the picture to the 3D scene causes a shorter pause.
const CPU = { willReadFrequently: true };

export function drawFloor(background) {
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  BACKGROUNDS[background].floor(c.getContext('2d', CPU));
  return c;
}

// The woven tikar (mat) under the play area.
export function drawMat(background) {
  const { field, band: edge, shoot, heart } = BACKGROUNDS[background].mat;
  const cell = 16;
  const c = document.createElement('canvas');
  c.width = 1280;
  c.height = 1072;
  const g = c.getContext('2d', CPU);
  const block = (x, y, w, h, color) => { g.fillStyle = color; g.fillRect(x, y, w, h); };
  block(0, 0, c.width, c.height, field);
  // Border: a dark band with a row of bamboo shoots (pucuk rebung) pointing inwards.
  const band = cell * 5;
  const shoots = (length) => {
    block(0, 0, length, band, edge);
    block(0, band - 8, length, 8, shoot);
    for (let x = 0; x < length; x += cell * 4) {
      for (const [inset, color] of [[0, shoot], [14, heart]]) {
        g.fillStyle = color;
        g.beginPath();
        g.moveTo(x + inset, 10 + inset / 2);
        g.lineTo(x + cell * 4 - inset, 10 + inset / 2);
        g.lineTo(x + cell * 2, band - 14 - inset);
        g.fill();
      }
    }
  };
  for (const [x, y, turn, length] of [
    [0, 0, 0, c.width], [c.width, c.height, 2, c.width], [c.width, 0, 1, c.height], [0, c.height, 3, c.height],
  ]) {
    g.save();
    g.translate(x, y);
    g.rotate((turn * Math.PI) / 2);
    shoots(length);
    g.restore();
  }
  // Strips going over and under each other.
  for (let y = 0; y < c.height; y += cell) {
    for (let x = 0; x < c.width; x += cell) {
      const over = (x + y) / cell % 2 === 0;
      block(x, y, cell, cell, over ? 'rgba(255,240,220,0.1)' : 'rgba(30,8,30,0.1)');
      if (over) block(x, y + cell - 2, cell, 2, 'rgba(30,8,30,0.25)');
      else block(x + cell - 2, y, 2, cell, 'rgba(30,8,30,0.25)');
    }
  }
  return c;
}

// ---------- Sleeves: each draws one square that repeats without visible edges ----------
export function drawSleeve(id) {
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  SLEEVES[id].cloth(c.getContext('2d', CPU));
  return c;
}

// Checks, like the kain pelikat many men wear at home.
function pelikat(g) {
  g.fillStyle = '#2a7a5c';
  g.fillRect(0, 0, SIZE, SIZE);
  // [start, width, colour] in every 256px, the same across and along. See-through, so crossings are stronger.
  const stripes = [[0, 104, 'rgba(124,34,54,0.62)'], [46, 12, 'rgba(250,236,205,0.75)'], [140, 8, 'rgba(250,236,205,0.8)'], [160, 40, 'rgba(12,30,40,0.45)'], [212, 8, 'rgba(242,182,60,0.85)']];
  for (let at = 0; at < SIZE; at += 256) {
    for (const [start, width, color] of stripes) {
      g.fillStyle = color;
      g.fillRect(at + start, 0, width, SIZE);
      g.fillRect(0, at + start, SIZE, width);
    }
  }
}

// Awan larat, the trailing clouds of Malay wood carving: a wavy stem with curls and leaves.
function awan(g) {
  const [plum, amber] = ['#6b2450', '#d98a2b'];
  g.fillStyle = '#f6e7c6';
  g.fillRect(0, 0, SIZE, SIZE);
  g.lineCap = 'round';
  const curl = (color) => {
    g.strokeStyle = color;
    for (let k = 0; k < 40; k++) {
      // Thinner and tighter towards the middle.
      const point = (i) => { const [turn, r] = [i * 0.24, 92 * (1 - i / 46)]; return [92 - r * Math.cos(turn), -r * Math.sin(turn)]; };
      g.lineWidth = 36 - k * 0.5;
      g.beginPath();
      g.moveTo(...point(k));
      g.lineTo(...point(k + 1));
      g.stroke();
    }
  };
  const leaf = (turn, color) => {
    g.save();
    g.rotate(turn);
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(0, 0);
    g.bezierCurveTo(50, -46, 96, -30, 128, 10);
    g.bezierCurveTo(84, 26, 40, 30, 0, 0);
    g.fill();
    g.restore();
  };
  for (const [row, shift] of [[128, 0], [384, 256], [640, 0], [896, 256]]) {
    const height = (x) => row + 40 * Math.sin(((x + shift) / 512) * Math.PI * 2);
    g.strokeStyle = plum;
    g.lineWidth = 26;
    g.beginPath();
    for (let x = -32; x <= SIZE + 32; x += 16) g.lineTo(x, height(x));
    g.stroke();
    for (let i = 0; i < 4; i++) {
      const x = 256 * i + 64;
      const up = (i + shift / 256) % 2 ? 1 : -1;
      wrapped(g, x, height(x), 220, (px, py) => {
        g.save();
        g.translate(px, py);
        g.scale(1, up);
        leaf(2.5, amber);
        leaf(-0.5, amber);
        curl(plum);
        g.fillStyle = amber;
        g.beginPath();
        g.arc(92, 0, 20, 0, Math.PI * 2);
        g.fill();
        g.restore();
      });
    }
  }
}

// Wau bulan, the moon kite: wide wings above, and a crescent moon below.
function wau(g) {
  const [night, cream, gold, red, green] = ['#2b3b86', '#fff1d0', '#ffc94d', '#e0394a', '#2f9e7c'];
  g.fillStyle = night;
  g.fillRect(0, 0, SIZE, SIZE);
  const shape = (fill, draw, line = 8) => {
    g.beginPath();
    draw();
    g.fillStyle = fill;
    g.fill();
    g.strokeStyle = cream;
    g.lineWidth = line;
    g.lineJoin = 'round';
    g.stroke();
  };
  const dot = (x, y, r, color) => { g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
  const kite = (wing, moon) => {
    // The spine first, so the wings and the moon lie on it.
    g.strokeStyle = cream;
    g.lineWidth = 12;
    g.beginPath();
    g.moveTo(0, -150);
    g.lineTo(0, 130);
    g.stroke();
    shape(moon, () => { g.moveTo(-118, 32); g.bezierCurveTo(-120, 200, 120, 200, 118, 32); g.bezierCurveTo(84, 122, -84, 122, -118, 32); });
    shape(wing, () => { g.moveTo(-196, -78); g.quadraticCurveTo(0, -170, 196, -78); g.quadraticCurveTo(110, 8, 0, 12); g.quadraticCurveTo(-110, 8, -196, -78); });
    for (const side of [-1, 1]) {
      shape(moon, () => { g.moveTo(side * 24, -64); g.quadraticCurveTo(side * 84, -116, side * 142, -76); g.quadraticCurveTo(side * 84, -28, side * 24, -64); }, 5);
      dot(side * 82, -72, 11, cream);
      dot(side * 62, 118, 8, cream);
    }
    dot(0, -62, 16, cream);
    dot(0, 134, 10, cream);
  };
  for (let y = 64; y < SIZE; y += 128) for (let x = 64; x < SIZE; x += 128) dot(x, y, 7, '#8fa0e6');
  // The bottom of the picture is at the hand, so the kites are drawn upside down to fly towards it. 512 is the middle of the sleeve.
  for (const [x, y, turn, ...colors] of [[512, 250, 0.22, red, gold], [0, 250, -0.2, gold, green], [512, 762, -0.24, gold, red], [0, 762, 0.2, green, gold]]) {
    wrapped(g, x, y, 230, (px, py) => {
      g.save();
      g.translate(px, py);
      g.rotate(Math.PI + turn);
      g.scale(1.1, 1.1);
      kite(...colors);
      g.restore();
    });
  }
}

// Songket: gold thread woven into dark silk, so its flowers are made of little steps.
function songket(g) {
  const cell = 16;
  g.fillStyle = '#5c0f2c';
  g.fillRect(0, 0, SIZE, SIZE);
  for (let row = 0; row < SIZE / cell; row++) {
    for (let col = 0; col < SIZE / cell; col++) {
      // Steps from the middle of the nearest flower. Every other row of flowers is moved half way along.
      const line = Math.floor(row / 16);
      const x = Math.abs(((col + (line % 2) * 8) % 16) - 8);
      const y = Math.abs((row % 16) - 8);
      const far = x + y;
      const frame = far === 8;
      const petals = far <= 6 && far >= 2 && (x === y || x === 0 || y === 0 || far === 4);
      const star = far >= 14;
      if (!frame && !petals && far !== 0 && !star) continue;
      g.fillStyle = frame ? '#d99a2b' : far === 0 ? '#fff0b8' : '#f5c24a';
      g.fillRect(col * cell + 1, row * cell + 1, cell - 2, cell - 2);
    }
  }
  // Fine threads across the cloth.
  g.fillStyle = 'rgba(30,2,14,0.22)';
  for (let y = 0; y < SIZE; y += 8) g.fillRect(0, y, SIZE, 2);
}

// Batik: hibiscus and leaves, with fine wax dots between them.
function hibiscus(g) {
  const [cream, gold, rose, blush, leaf] = ['#fbeccb', '#f2b63c', '#d63a5e', '#f58a7c', '#3fa08c'];
  g.fillStyle = '#12505a';
  g.fillRect(0, 0, SIZE, SIZE);
  // Each shape is filled, then outlined in cream like the wax lines on real batik.
  const shape = (fill, draw, line = 7) => {
    g.beginPath();
    draw();
    g.fillStyle = fill;
    g.fill();
    g.strokeStyle = cream;
    g.lineWidth = line;
    g.lineJoin = 'round';
    g.stroke();
  };
  const dot = (x, y, r, color = cream) => { g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
  const at = (x, y, turn, size, draw) => wrapped(g, x, y, 260 * size, (px, py) => {
    g.save();
    g.translate(px, py);
    g.rotate(turn);
    g.scale(size, size);
    draw();
    g.restore();
  });
  const spray = () => {
    for (const side of [-1, 1]) {
      shape(leaf, () => { g.moveTo(0, -95); g.bezierCurveTo(side * 95, -120, side * 110, -205, side * 60, -245); g.bezierCurveTo(side * 5, -215, side * -10, -150, 0, -95); });
      g.beginPath();
      g.moveTo(side * 8, -112);
      g.quadraticCurveTo(side * 45, -160, side * 56, -222);
      g.lineWidth = 4;
      g.stroke();
    }
  };
  const flower = (petal, heart) => {
    for (let i = 0; i < 5; i++) {
      shape(petal, () => { g.moveTo(0, -18); g.bezierCurveTo(-88, -45, -82, -138, -28, -142); g.quadraticCurveTo(0, -122, 28, -142); g.bezierCurveTo(82, -138, 88, -45, 0, -18); });
      g.beginPath();
      for (const lean of [-22, 0, 22]) { g.moveTo(lean * 0.3, -48); g.lineTo(lean, -98); }
      g.lineWidth = 4;
      g.stroke();
      g.rotate((Math.PI * 2) / 5);
    }
    dot(0, 0, 30, heart);
    for (let i = 0; i < 6; i++) dot(17 * Math.cos(i * 1.047), 17 * Math.sin(i * 1.047), 4.5);
  };
  const big = [[256, 250, 0.2, rose, gold], [768, 762, 0.75, rose, gold]];
  const small = [[768, 250, 0.5, blush, rose], [256, 762, 0, gold, rose]];
  // Dots first, so the flowers cover the ones underneath them.
  for (let y = 32; y < SIZE; y += 64) for (let x = 32; x < SIZE; x += 64) dot(x + ((y - 32) % 128 ? 32 : 0), y, 5.5, '#7fb8ae');
  for (const [x, y, turn] of big) for (const more of [0.62, 2.72, 4.8]) at(x, y, turn + more, 1, spray);
  for (const [x, y, turn, ...colors] of big) at(x, y, turn, 1.12, () => flower(...colors));
  for (const [x, y, turn, ...colors] of small) at(x, y, turn, 0.72, () => flower(...colors));
}

// The woven end of the sleeve: gold bamboo shoots, like the edge of the mat.
export function drawCuff(id) {
  const { field, shoot, heart } = SLEEVES[id].cuff;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const g = c.getContext('2d', CPU);
  const block = (y, h, color) => { g.fillStyle = color; g.fillRect(0, y, 128, h); };
  block(0, 256, field);
  for (const y of [14, 222]) block(y, 18, shoot);
  for (const [inset, color] of [[0, shoot], [26, heart]]) {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(4 + inset, 208 - inset / 3);
    g.lineTo(124 - inset, 208 - inset / 3);
    g.lineTo(64, 52 + inset * 1.5);
    g.fill();
  }
  return c;
}
