import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { STONE_R } from './config.js';
import { BACKGROUNDS, drawFloor, drawMat, stoneMaterial } from './looks.js';

export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color();
  scene.fog = new THREE.Fog(0, 18, 40);

  const ambient = new THREE.HemisphereLight();
  const sun = new THREE.DirectionalLight();
  sun.position.set(-3, 10, 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6 });
  sun.shadow.radius = 4;
  sun.shadow.bias = -0.0005;
  scene.add(ambient, sun);

  const flat = (width, depth, roughness) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), new THREE.MeshStandardMaterial({ roughness }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  };
  const floor = flat(80, 80, 0.85);
  // The mat is only for looks: stones may roll past its edge.
  const mat = flat(5, 4.2, 0.9);
  mat.position.set(0, 0.006, -0.65);
  const setting = [ambient, sun, floor, mat];

  // One background, ready to put on: its colours, and its textures for the floor and the mat.
  function prepare(id) {
    const maps = [[drawFloor(id), 16], [drawMat(id), 1]].map(([picture, repeat]) => {
      const map = new THREE.CanvasTexture(picture);
      map.wrapS = map.wrapT = THREE.RepeatWrapping;
      map.repeat.set(repeat, repeat);
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = renderer.capabilities.getMaxAnisotropy();
      return map;
    });
    return { id, look: BACKGROUNDS[id], maps };
  }
  function putOn({ look, maps }) {
    scene.background.set(look.sky);
    scene.fog.color.set(look.sky);
    sun.color.set(look.sun[0]);
    sun.intensity = look.sun[1];
    ambient.color.set(look.ambient[0]);
    ambient.groundColor.set(look.ambient[1]);
    ambient.intensity = look.ambient[2];
    [floor, mat].forEach(({ material }, i) => {
      if (!material.map) material.needsUpdate = true;
      material.map = maps[i];
    });
  }
  let background;
  function setBackground(id) {
    if (id === background?.id) return;
    const old = background;
    background = prepare(id);
    putOn(background);
    old?.maps.forEach((map) => map.dispose());
  }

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

  // Small pictures for the store, taken with the real scene. The game's own view is put back before anything shows.
  const lens = new THREE.PerspectiveCamera(30, 1.5, 0.1, 100);
  function photo(subject, picture) {
    renderer.setPixelRatio(1);
    renderer.setSize(picture.width, picture.height, false);
    renderer.render(subject, lens);
    picture.getContext('2d').drawImage(canvas, 0, 0);
    resize();
  }
  function createTable() {
    const table = new THREE.Scene();
    table.background = new THREE.Color(BACKGROUNDS.kampung.mat.field);
    const lamp = new THREE.DirectionalLight(0xfff0d0, 2.4);
    lamp.position.set(-3, 10, 3);
    table.add(new THREE.HemisphereLight(0xfff4dc, 0x9a7450, 1.7), lamp);
    return table;
  }
  function photoOfStones(set, picture, shapes) {
    const table = createTable();
    [[0, 0], [-0.52, -0.36], [0.52, -0.36], [-0.52, 0.36], [0.52, 0.36]].forEach(([x, z], i) => {
      const stone = new THREE.Mesh(shapes[i], stoneMaterial(set, i));
      stone.position.set(x, 0, z);
      stone.rotation.set(0.5, i, 0.3);
      table.add(stone);
    });
    lens.position.set(0, 2.15, 1.5);
    lens.lookAt(0, 0, 0);
    photo(table, picture);
    table.children.forEach((child) => child.material?.dispose());
    renderer.render(scene, camera);
  }
  // Borrows the real hand, with the sleeve it wears now, and puts it back as it was.
  function photoOfHand(hand, picture) {
    const table = createTable();
    const [place, turn] = [hand.position.clone(), hand.rotation.clone()];
    hand.position.set(0, 0, 0);
    hand.rotation.set(0, 0.9, 0);
    table.add(hand);
    lens.position.set(1.6, 4.6, 3.2);
    lens.lookAt(1.6, 0, 1.3);
    photo(table, picture);
    hand.position.copy(place);
    hand.rotation.copy(turn);
    scene.add(hand);
    renderer.render(scene, camera);
  }
  function photoOfBackground(id, picture) {
    const shown = id === background.id ? background : prepare(id);
    const hidden = scene.children.filter((child) => child.visible && !setting.includes(child));
    hidden.forEach((child) => (child.visible = false));
    putOn(shown);
    lens.position.set(0, 5.6, 7.6);
    lens.lookAt(0, 0, -0.9);
    photo(scene, picture);
    putOn(background);
    if (shown !== background) shown.maps.forEach((map) => map.dispose());
    hidden.forEach((child) => (child.visible = true));
    renderer.render(scene, camera);
  }
  return { renderer, scene, camera, setBackground, photoOfStones, photoOfBackground, photoOfHand };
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
  const mesh = new THREE.Mesh(build(6), stoneMaterial('river', i));
  mesh.castShadow = mesh.receiveShadow = true;
  return { mesh, hull: new Float32Array(build(2).attributes.position.array) };
}
