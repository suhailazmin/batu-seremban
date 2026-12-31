import * as THREE from 'three';
import { drawCuff, drawSleeve, SLEEVES } from './looks.js';

// A right hand in a patterned sleeve. Fingers point away from the player (-z), palm faces up (+y).
// The hand is one smooth skin with bones inside. It is made with the fingers flat and spread, so they do not melt together.

// Little finger first, thumb last. at: where it starts. turn: how far it is spread to the side while the skin is made.
const FINGERS = [
  { at: [-0.35, 0, -0.33], turn: 0.3, bones: [0.24, 0.17, 0.13], thick: [0.103, 0.092, 0.085, 0.072] },
  { at: [-0.12, 0.01, -0.43], turn: 0.1, bones: [0.29, 0.21, 0.14], thick: [0.115, 0.104, 0.095, 0.08] },
  { at: [0.12, 0.01, -0.46], turn: -0.08, bones: [0.31, 0.23, 0.15], thick: [0.12, 0.108, 0.098, 0.083] },
  { at: [0.35, 0, -0.41], turn: -0.26, bones: [0.29, 0.2, 0.14], thick: [0.118, 0.106, 0.096, 0.081] },
  { at: [0.36, 0.02, 0.16], turn: -0.85, bones: [0.33, 0.24], thick: [0.15, 0.122, 0.095] },
].map((f) => ({ ...f, along: [-Math.sin(f.turn), 0, -Math.cos(f.turn)], long: f.bones.reduce((a, b) => a + b) }));

// ---------- The skin's shape ----------
// Everything here runs thousands of times while the game loads, so it uses plain numbers and loops.
// A tube that gets thinner, from a to b: [x, y, z, how thick]. flat: below 1 squashes it from above.
const makeTube = ([ax, ay, az, ar], [bx, by, bz, br], flat = 1) => {
  const [dx, dy, dz] = [bx - ax, by - ay, bz - az];
  return { ax, ay, az, ar, dx, dy, dz, dr: br - ar, length2: dx * dx + dy * dy + dz * dz, flat };
};
function tubeDistance(x, y, z, tube) {
  const px = x - tube.ax;
  const py = y - tube.ay;
  const pz = z - tube.az;
  let t = (px * tube.dx + py * tube.dy + pz * tube.dz) / tube.length2;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const ex = px - tube.dx * t;
  const ey = (py - tube.dy * t) / tube.flat;
  const ez = pz - tube.dz * t;
  return Math.sqrt(ex * ex + ey * ey + ez * ez) - tube.ar - tube.dr * t;
}
// Joins two shapes with a soft fold between them.
function blend(a, b, soft) {
  const h = soft - Math.abs(a - b);
  return (a < b ? a : b) - (h > 0 ? (h * h) / (4 * soft) : 0);
}
const PALM = [
  ...FINGERS.slice(0, 4).map(({ at: [x, y, z] }) => makeTube([x * 0.55, -0.01, 0.42, 0.15], [x, y - 0.005, z + 0.03, 0.125], 0.9)),
  makeTube([0.17, 0.03, 0.42, 0.15], [0.33, 0.045, 0.14, 0.175], 0.95), // the soft part under the thumb
  makeTube([-0.19, 0.02, 0.4, 0.14], [-0.31, 0.025, -0.02, 0.155], 0.95), // and the one across from it
  makeTube([0, -0.02, 0.45, 0.235], [0, -0.02, 1.7, 0.31], 0.8), // wrist and arm
];
const TUBES = FINGERS.map(({ at, along, bones, thick }) => {
  let far = 0;
  const points = thick.map((r, i) => {
    const point = [...at.map((v, k) => v + along[k] * far), r];
    far += bones[i] ?? 0;
    return point;
  });
  return bones.map((_, i) => makeTube(points[i], points[i + 1]));
});
function skinDistance(x, y, z) {
  let palm = 9;
  for (const tube of PALM) palm = blend(palm, tubeDistance(x, y, z, tube), 0.13);
  let nearest = 9;
  for (let i = 0; i < TUBES.length; i++) {
    let finger = 9;
    for (const tube of TUBES[i]) finger = blend(finger, tubeDistance(x, y, z, tube), 0.02);
    nearest = Math.min(nearest, blend(palm, finger, i === 4 ? 0.16 : 0.07));
  }
  return nearest;
}

// Wraps a net of triangles around the shape: one point in each small box that the skin passes through.
function wrapSkin() {
  const CELL = 0.036;
  const from = [-0.74, -0.32, -1.36];
  const size = [1.8, 0.62, 2.9].map((length) => Math.ceil(length / CELL));
  const [nx, ny, nz] = size;
  const [fx, fy, fz] = from;
  const index = (i, j, k) => i + nx * (j + ny * k);
  const field = new Float32Array(nx * ny * nz);
  // Look at blocks first. Only the ones near the skin need every point worked out.
  const BLOCK = 4;
  const reach = (BLOCK / 2) * CELL * Math.sqrt(3) * 1.4;
  for (let bk = 0; bk < nz; bk += BLOCK) for (let bj = 0; bj < ny; bj += BLOCK) for (let bi = 0; bi < nx; bi += BLOCK) {
    const middle = (BLOCK - 1) / 2;
    const rough = skinDistance(fx + (bi + middle) * CELL, fy + (bj + middle) * CELL, fz + (bk + middle) * CELL);
    const close = Math.abs(rough) < reach;
    for (let k = bk; k < Math.min(bk + BLOCK, nz); k++) for (let j = bj; j < Math.min(bj + BLOCK, ny); j++) for (let i = bi; i < Math.min(bi + BLOCK, nx); i++) {
      field[index(i, j, k)] = close ? skinDistance(fx + i * CELL, fy + j * CELL, fz + k * CELL) : rough;
    }
  }
  const positions = [];
  const normals = [];
  const faces = [];
  const pointIn = new Int32Array(field.length).fill(-1);
  const step = [1, nx, nx * ny];
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((n) => (n & 1) + ((n >> 1) & 1) * nx + (n >> 2) * nx * ny);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const here = index(i, j, k);
    let inside = 0;
    for (const corner of corners) if (field[here + corner] < 0) inside++;
    if (!inside || inside === 8) continue;
    // Start in the middle of the box, then slide onto the skin. The corners already tell which way that is.
    const p = [fx + (i + 0.5) * CELL, fy + (j + 0.5) * CELL, fz + (k + 0.5) * CELL];
    const way = [0, 0, 0];
    corners.forEach((corner, c) => {
      const d = field[here + corner];
      for (let axis = 0; axis < 3; axis++) way[axis] += (c >> axis) & 1 ? d : -d;
    });
    const steep = Math.hypot(...way);
    for (let pass = 0; pass < 2; pass++) {
      const d = skinDistance(...p);
      for (let axis = 0; axis < 3; axis++) p[axis] -= (way[axis] / steep) * d;
    }
    const e = 0.004;
    const [x, y, z] = p;
    const d = skinDistance(x, y, z);
    const n = [skinDistance(x + e, y, z) - d, skinDistance(x, y + e, z) - d, skinDistance(x, y, z + e) - d];
    const long = Math.hypot(...n);
    pointIn[here] = positions.length / 3;
    positions.push(x, y, z);
    normals.push(n[0] / long, n[1] / long, n[2] / long);
  }
  // Every edge that goes through the skin joins the four boxes around it.
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const here = index(i, j, k);
    for (let axis = 0; axis < 3; axis++) {
      const inside = field[here] < 0;
      if (inside === field[here + step[axis]] < 0) continue;
      const [u, v] = [step[(axis + 1) % 3], step[(axis + 2) % 3]];
      const [a, b, c, d] = [here, here - u, here - u - v, here - v].map((box) => pointIn[box]);
      if (Math.min(a, b, c, d) < 0) continue;
      faces.push(...(inside ? [a, b, c, a, c, d] : [a, c, b, a, d, c]));
    }
  }
  return { positions, normals, faces };
}

// ---------- Skin ----------
const SKIN = { palm: 0xdb9c74, back: 0xb0714a, line: 0xa35c40, nail: 0xf0c3a8 };
function skinMaterial() {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.62 });
  const color = (hex) => `vec3(${new THREE.Color(hex).toArray().map((v) => v.toFixed(4))})`;
  material.onBeforeCompile = (shader) => {
    // finger: x = across it, y = which joint, z = how far from the tip.
    shader.vertexShader = `attribute vec3 finger; varying vec3 vFinger; varying vec3 vAt; varying float vUp;\n${shader.vertexShader}`
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFinger = finger; vAt = position; vUp = normal.y;');
    shader.fragmentShader = `varying vec3 vFinger; varying vec3 vAt; varying float vUp;
      float crease(float away, float wide) { return 1.0 - smoothstep(wide * 0.3, wide, abs(away)); }
      ${shader.fragmentShader}`.replace('#include <color_fragment>', `#include <color_fragment>
      {
        float palm = smoothstep(-0.35, 0.45, vUp);
        vec3 skin = mix(${color(SKIN.back)}, ${color(SKIN.palm)}, palm);
        // Warmer at the fingertips.
        skin = mix(skin, skin * vec3(1.02, 0.9, 0.9), (1.0 - smoothstep(0.0, 2.6, vFinger.z)) * step(0.0, vFinger.y));
        float line = 0.0;
        // Finger joints.
        if (vFinger.y > 0.05) line = max(crease(vFinger.y - 1.0, 0.07), crease(vFinger.y - 2.0, 0.08)) * step(1.0, vFinger.z) * 0.75;
        else {
          // The three big lines of the palm.
          vec2 p = vAt.xz;
          float life = crease((length((p - vec2(0.43, 0.32)) / vec2(0.36, 0.45)) - 1.0) * 0.38, 0.016) * smoothstep(0.36, 0.28, p.x) * smoothstep(0.42, 0.3, p.y);
          float head = crease(p.y - mix(0.1, -0.13, smoothstep(-0.3, 0.38, p.x)), 0.015) * smoothstep(-0.27, -0.12, p.x) * smoothstep(0.36, 0.28, p.x);
          float heart = crease(p.y - mix(-0.13, -0.31, smoothstep(-0.4, 0.14, p.x)), 0.015) * smoothstep(0.16, 0.04, p.x);
          line = max(life, max(head, heart)) * 0.8;
        }
        skin = mix(skin, ${color(SKIN.line)}, line * smoothstep(0.2, 0.7, vUp));
        float nail = length(vec2(vFinger.x / 0.68, (vFinger.z - 0.15) / 0.95));
        skin = mix(skin, ${color(SKIN.nail)}, (1.0 - smoothstep(0.86, 1.0, nail)) * step(1.0, vFinger.y) * smoothstep(-0.25, -0.5, vUp));
        diffuseColor.rgb = skin;
      }`);
  };
  return material;
}

function createSkin(root) {
  const { positions, normals, faces } = wrapSkin();
  const wrist = new THREE.Bone();
  root.add(wrist);
  const all = [wrist];
  const chains = FINGERS.map(({ at, turn, bones }) => bones.map((_, i) => {
    const bone = new THREE.Bone();
    if (i) bone.position.z = -bones[i - 1];
    else {
      bone.position.set(...at);
      bone.rotation.y = turn;
    }
    (i ? all.at(-1) : wrist).add(bone);
    all.push(bone);
    return bone;
  }));

  // Each point follows the bones next to it. Near a joint it follows both, so the skin bends softly.
  const count = positions.length / 3;
  const skinIndex = new Uint16Array(count * 4);
  const skinWeight = new Float32Array(count * 4);
  const finger = new Float32Array(count * 3);
  for (let n = 0; n < count; n++) {
    const p = positions.slice(n * 3, n * 3 + 3);
    let best = 0;
    let near = 9;
    let next = 9; // how far the second nearest finger is
    TUBES.forEach((parts, i) => {
      const d = Math.min(...parts.map((tube) => tubeDistance(...p, tube)));
      if (d < near) [next, near, best] = [near, d, i];
      else next = Math.min(next, d);
    });
    const { at, along, bones, thick, long, turn } = FINGERS[best];
    const from = p.map((v, i) => v - at[i]);
    const far = from.reduce((sum, v, i) => sum + v * along[i], 0);
    const thumb = best === 4;
    const joints = bones.map((_, i) => bones.slice(0, i).reduce((a, b) => a + b, 0));
    const past = joints.map((joint, i) => THREE.MathUtils.smoothstep(far, joint - (thumb && !i ? 0.2 : 0.07), joint + (i ? 0.07 : 0.12)));
    // The thumb lets go of the skin slowly towards the first finger, so it does not tear.
    if (thumb) past.forEach((v, i) => { past[i] = v * THREE.MathUtils.smoothstep(next - near, 0, 0.16); });
    // How much the wrist and each finger bone pull on this point.
    const pull = [1, ...past].map((v, i) => v - (past[i] ?? 0));
    const first = all.indexOf(chains[best][0]);
    pull.forEach((weight, i) => {
      skinIndex[n * 4 + i] = i ? first + i - 1 : 0;
      skinWeight[n * 4 + i] = Math.max(weight, 0);
    });
    const part = joints.findLastIndex((joint) => far >= joint);
    const onFinger = far > 0.02 && near < 0.03;
    finger[n * 3] = (from[0] * Math.cos(turn) - from[2] * Math.sin(turn)) / thick.at(-1);
    finger[n * 3 + 1] = onFinger ? part + (far - joints[part]) / bones[part] : -1;
    finger[n * 3 + 2] = (long - far) / thick.at(-1);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(faces);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('finger', new THREE.BufferAttribute(finger, 3));
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(skinIndex, 4));
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeight, 4));
  const mesh = new THREE.SkinnedMesh(geometry, skinMaterial());
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false; // its size is only known with the fingers flat
  root.add(mesh);
  root.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(all));
  return chains;
}

// ---------- Sleeve ----------
// The shape is made once. Its cloth comes from the store, so it has none until setSleeve().
function createSleeve(root) {
  const cuff = new THREE.MeshStandardMaterial();
  const sleeve = new THREE.MeshStandardMaterial();
  // One pattern, ready to put on.
  function prepare(id) {
    const maps = [[drawCuff(id), 16], [drawSleeve(id), 2]].map(([picture, across]) => {
      const map = new THREE.CanvasTexture(picture);
      map.wrapS = map.wrapT = THREE.RepeatWrapping;
      map.repeat.set(across, 1);
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 8;
      return map;
    });
    return { id, maps };
  }
  function putOn({ id, maps }) {
    [cuff, sleeve].forEach((material, i) => {
      if (!material.map) material.needsUpdate = true;
      const { roughness = 0.85, metalness = 0 } = SLEEVES[id];
      Object.assign(material, { map: maps[i], roughness, metalness });
    });
  }
  // rings: [how far back, how wide, place in the picture]. folds: how deep the creases of the cloth are there.
  const loop = (rings, material, folds) => {
    const AROUND = 56;
    const positions = [];
    const uvs = [];
    const faces = [];
    rings.forEach(([z, r, v], ring) => {
      for (let i = 0; i <= AROUND; i++) {
        const a = (i / AROUND) * Math.PI * 2;
        const fold = folds(z) * (Math.sin(a * 5 + z * 1.7) + 0.6 * Math.sin(a * 3 - z * 3.1) + 0.7 * Math.sin(z * 9 + Math.sin(a) * 2));
        positions.push(Math.cos(a) * (r + fold), Math.sin(a) * (r + fold) * 0.9 - 0.02, z);
        uvs.push(i / AROUND, v);
        if (!ring || !i) continue;
        const b = ring * (AROUND + 1) + i;
        const back = b - AROUND - 1;
        faces.push(back - 1, back, b - 1, back, b, b - 1);
      }
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setIndex(faces);
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.computeVertexNormals();
    // The first and last column are the same place, so they share their light too.
    const normal = geometry.attributes.normal;
    rings.forEach((_, ring) => {
      const [a, b] = [ring * (AROUND + 1), ring * (AROUND + 1) + AROUND];
      const n = new THREE.Vector3().fromBufferAttribute(normal, a).add(new THREE.Vector3().fromBufferAttribute(normal, b)).normalize();
      for (const i of [a, b]) normal.setXYZ(i, n.x, n.y, n.z);
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
  };
  const width = (z) => 0.47 + (z - 1.2) * 0.045;
  // The cuff starts inside, comes out over a rounded edge, and lies on top of the sleeve.
  loop([[1.4, 0.36, 0.02], [1.0, 0.395, 0.02], [0.965, 0.415, 0.02], [0.96, 0.44, 0.03], [0.985, 0.462, 0.06], [1.1, 0.475, 0.35], [1.2, 0.485, 0.65], [1.31, 0.49, 0.96], [1.33, 0.475, 1], [1.33, 0.43, 1]], cuff, () => 0.003);
  const rings = Array.from({ length: 60 }, (_, i) => {
    const z = 1.3 + 9 * (i / 59) ** 1.7; // more rings near the hand, where it can be seen
    return [z, width(z), (z - 1.3) / 1.6];
  });
  loop(rings, sleeve, (z) => 0.012 * Math.min((z - 1.3) * 4, 1));

  let worn;
  return {
    setSleeve(id) {
      if (id === worn?.id) return;
      const old = worn;
      worn = prepare(id);
      putOn(worn);
      old?.maps.forEach((map) => map.dispose());
    },
    // Wears a sleeve only while look() runs, for its picture in the store.
    tryOn(id, look) {
      if (id === worn.id) return look();
      const other = prepare(id);
      putOn(other);
      look();
      putOn(worn);
      other.maps.forEach((map) => map.dispose());
    },
  };
}

export function createHand() {
  const root = new THREE.Group();
  const chains = createSkin(root);
  const { setSleeve, tryOn } = createSleeve(root);

  // Where stones sit in the palm. Slot 0 is the tossing stone.
  const slots = [
    [0, 0.42, -0.2],
    [-0.27, 0.3, 0.2],
    [0.22, 0.3, 0.25],
    [-0.28, 0.3, -0.25],
    [0.25, 0.3, -0.25],
  ].map((p) => new THREE.Vector3(...p));
  // And on the back of the hand, for Timbang. Down is up there, as the hand is turned over.
  const backSlots = [
    [0, -0.36, -0.03],
    [-0.29, -0.33, 0.33],
    [0.29, -0.33, 0.33],
    [-0.28, -0.33, -0.41],
    [0.28, -0.33, -0.41],
  ].map((p) => new THREE.Vector3(...p));

  return {
    root,
    setSleeve,
    tryOn,
    // 0 = open, 1 = closed.
    setCurl(c) {
      chains.forEach((bones, i) => {
        if (i === 4) {
          bones[0].rotation.set(0.2 + c * 0.5, -0.85 + c * 0.6, 0);
          bones[1].rotation.x = 0.1 + c * 0.5;
          return;
        }
        // The little finger bends a bit more than the others, and fingers close up as they bend.
        const bend = c * (1.12 - i * 0.05);
        bones[0].rotation.set(0.08 + bend * 0.95, FINGERS[i].turn * (0.62 - c * 0.35), 0);
        bones[1].rotation.x = 0.1 + bend * 0.95;
        bones[2].rotation.x = 0.07 + bend * 0.6;
      });
    },
    slot(i, out, back) {
      return root.localToWorld(out.copy((back ? backSlots : slots)[i]));
    },
    // The same place, measured from the middle of the hand once it lies flat.
    rest(i, back) {
      return back ? backSlots[i].clone().multiply(new THREE.Vector3(-1, -1, 1)) : slots[i].clone();
    },
  };
}
