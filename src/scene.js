import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { STONE_R } from './config.js';

export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xe8d3ac);
  scene.fog = new THREE.Fog(0xe8d3ac, 18, 40);

  scene.add(new THREE.HemisphereLight(0xfff4dc, 0x9a7450, 1.7));
  const sun = new THREE.DirectionalLight(0xfff0d0, 2.4);
  sun.position.set(-3, 10, 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6 });
  sun.shadow.radius = 4;
  sun.shadow.bias = -0.0005;
  scene.add(sun);

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(80, 80),
    new THREE.MeshStandardMaterial({ map: plankTexture(renderer), roughness: 0.85 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  scene.add(createMat(renderer));

  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
  const target = new THREE.Vector3(0, 1.75, 0.6);
  const direction = new THREE.Vector3(0, 0.75, 1).normalize();
  // Everything the player must be able to see, on any screen shape.
  const mustSee = [[-2.5, 0, 1.5], [2.5, 0, 1.5], [-2.5, 0, -2.3], [2.5, 0, -2.3], [0, 6.1, 2.6], [0, 0.4, 3.5]]
    .map((p) => new THREE.Vector3(...p));
  const v = new THREE.Vector3();
  function resize() {
    const w = innerWidth;
    const h = innerHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    for (let d = 7; d < 40; d += 0.25) {
      camera.position.copy(target).addScaledVector(direction, d);
      camera.lookAt(target);
      camera.updateMatrixWorld();
      if (mustSee.every((p) => (v.copy(p).project(camera), Math.abs(v.x) < 0.97 && Math.abs(v.y) < 0.9))) break;
    }
  }
  addEventListener('resize', resize);
  resize();
  return { renderer, scene, camera };
}

function plankTexture(renderer) {
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const g = c.getContext('2d');
  const tones = ['#c08a52', '#b9824b', '#c7935c', '#b57d47'];
  for (let i = 0; i < 4; i++) {
    g.fillStyle = tones[i];
    g.fillRect(i * 256, 0, 256, 1024);
    for (let k = 0; k < 45; k++) {
      g.strokeStyle = `rgba(80,42,14,${0.04 + Math.random() * 0.1})`;
      g.lineWidth = 1 + Math.random() * 2;
      const x = i * 256 + Math.random() * 256;
      g.beginPath();
      g.moveTo(x, 0);
      g.bezierCurveTo(x + 10, 340, x - 10, 680, x, 1024);
      g.stroke();
    }
    g.fillStyle = '#6b3f1d';
    g.fillRect(i * 256, 0, 6, 1024);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(16, 16);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}

// A woven tikar (mat) under the play area. Only for looks: stones may roll past its edge.
const MAT = { width: 5, depth: 4.2, z: -0.65, cell: 16 };
function createMat(renderer) {
  const c = document.createElement('canvas');
  c.width = 1280;
  c.height = 1072;
  const g = c.getContext('2d');
  const { cell } = MAT;
  const block = (x, y, w, h, color) => { g.fillStyle = color; g.fillRect(x, y, w, h); };
  block(0, 0, c.width, c.height, '#8a4a72');
  // Border: a dark band with a row of bamboo shoots (pucuk rebung) pointing inwards.
  const band = cell * 5;
  const shoots = (length) => {
    block(0, 0, length, band, '#12343b');
    block(0, band - 8, length, 8, '#f2b632');
    for (let x = 0; x < length; x += cell * 4) {
      for (const [inset, color] of [[0, '#f2b632'], [14, '#c43d5c']]) {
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
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const mat = new THREE.Mesh(new THREE.PlaneGeometry(MAT.width, MAT.depth), new THREE.MeshStandardMaterial({ map, roughness: 0.9 }));
  mat.rotation.x = -Math.PI / 2;
  mat.position.set(0, 0.006, MAT.z);
  mat.receiveShadow = true;
  return mat;
}

// Soft light on the floor around a stone that can be tapped.
let glowTexture;
export function createGlow() {
  if (!glowTexture) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const fade = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    fade.addColorStop(0, 'rgba(255,250,205,1)');
    fade.addColorStop(0.6, 'rgba(255,246,180,0.95)');
    fade.addColorStop(1, 'rgba(255,240,150,0)');
    g.fillStyle = fade;
    g.fillRect(0, 0, 128, 128);
    glowTexture = new THREE.CanvasTexture(c);
    glowTexture.colorSpace = THREE.SRGBColorSpace;
  }
  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(STONE_R * 4.2, STONE_R * 4.2),
    new THREE.MeshBasicMaterial({ map: glowTexture, transparent: true, opacity: 0, depthWrite: false }),
  );
  glow.rotation.x = -Math.PI / 2;
  glow.visible = false;
  return glow;
}

const COLORS = [0x6f7a80, 0xe9e2d2, 0x8c4a35, 0x3f4a4d, 0xb7a27e];

export function createStone(i) {
  // Push a ball's surface in and out a little to make a pebble.
  const shape = (p) => {
    const n = 1 + 0.07 * Math.sin(p.x * 11 + i * 2) + 0.06 * Math.sin(p.y * 9 + i) + 0.06 * Math.cos(p.z * 10 + i * 3);
    return p.multiplyScalar(n).multiply(new THREE.Vector3(1.04, 0.86, 1));
  };
  const build = (detail) => {
    let geo = new THREE.IcosahedronGeometry(STONE_R, detail);
    geo.deleteAttribute('uv');
    geo.deleteAttribute('normal');
    geo = mergeVertices(geo);
    const pos = geo.attributes.position;
    const p = new THREE.Vector3();
    for (let k = 0; k < pos.count; k++) {
      shape(p.fromBufferAttribute(pos, k));
      pos.setXYZ(k, p.x, p.y, p.z);
    }
    geo.computeVertexNormals();
    return geo;
  };
  const mesh = new THREE.Mesh(build(6), new THREE.MeshStandardMaterial({ color: COLORS[i], roughness: 0.6 }));
  mesh.castShadow = mesh.receiveShadow = true;
  return { mesh, hull: new Float32Array(build(2).attributes.position.array) };
}
