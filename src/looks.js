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

// The batik cloth of the sleeve: hibiscus and leaves, with fine wax dots between them. One square that repeats.
export function drawBatik() {
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  const g = c.getContext('2d', CPU);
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
  return c;
}

// The woven end of the sleeve: gold bamboo shoots, like the edge of the mat.
export function drawCuff() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const g = c.getContext('2d', CPU);
  const block = (y, h, color) => { g.fillStyle = color; g.fillRect(0, y, 128, h); };
  block(0, 256, '#6b1f3d');
  for (const y of [14, 222]) block(y, 18, '#f2b63c');
  for (const [inset, color] of [[0, '#f2b63c'], [26, '#d63a5e']]) {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(4 + inset, 208 - inset / 3);
    g.lineTo(124 - inset, 208 - inset / 3);
    g.lineTo(64, 52 + inset * 1.5);
    g.fill();
  }
  return c;
}
