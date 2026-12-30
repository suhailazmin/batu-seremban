import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// A simple right hand. Fingers point away from the player (-z), palm faces up (+y).
export function createHand() {
  const skin = new THREE.MeshStandardMaterial({ color: 0xb9784f, roughness: 0.75 });
  const cloth = new THREE.MeshStandardMaterial({ color: 0xfaf7ee, roughness: 0.95 });
  const root = new THREE.Group();
  const mesh = (geo, mat, parent, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    parent.add(m);
    return m;
  };

  mesh(new RoundedBoxGeometry(0.98, 0.26, 0.95, 5, 0.12), skin, root);
  const arm = mesh(new THREE.CylinderGeometry(0.27, 0.33, 1, 20), skin, root, 0, 0, 0.8);
  arm.rotation.x = Math.PI / 2;
  const sleeve = mesh(new THREE.CylinderGeometry(0.4, 0.7, 9, 24), cloth, root, 0, 0, 5.6);
  sleeve.rotation.x = Math.PI / 2;

  const joints = [];
  const finger = (x, z, r, a, b) => {
    const base = new THREE.Group();
    base.position.set(x, 0, z);
    root.add(base);
    mesh(new THREE.CapsuleGeometry(r, a, 6, 14), skin, base, 0, 0, -a / 2).rotation.x = Math.PI / 2;
    const tip = new THREE.Group();
    tip.position.z = -a;
    base.add(tip);
    mesh(new THREE.CapsuleGeometry(r * 0.93, b, 6, 14), skin, tip, 0, 0, -b / 2).rotation.x = Math.PI / 2;
    joints.push([base, tip]);
    return base;
  };
  finger(-0.37, -0.42, 0.1, 0.25, 0.22);
  finger(-0.125, -0.45, 0.115, 0.32, 0.27);
  finger(0.125, -0.45, 0.12, 0.35, 0.28);
  finger(0.37, -0.42, 0.115, 0.31, 0.26);
  const thumb = new THREE.Group();
  thumb.position.set(0.42, 0.02, 0.12);
  thumb.rotation.y = -0.85;
  root.add(thumb);
  mesh(new THREE.CapsuleGeometry(0.125, 0.5, 6, 14), skin, thumb, 0, 0, -0.3).rotation.x = Math.PI / 2;

  // Where stones sit in the palm. Slot 0 is the tossing stone.
  const slots = [
    [0, 0.42, -0.2],
    [-0.27, 0.3, 0.2],
    [0.22, 0.3, 0.25],
    [-0.28, 0.3, -0.25],
    [0.25, 0.3, -0.25],
  ].map((p) => new THREE.Vector3(...p));

  return {
    root,
    setCurl(c) {
      for (const [base, tip] of joints) {
        base.rotation.x = 0.12 + c * 1.05;
        tip.rotation.x = 0.15 + c * 1.1;
      }
      thumb.rotation.x = 0.2 + c * 0.5;
      thumb.rotation.y = -0.85 + c * 0.7;
    },
    slot(i, out) {
      return root.localToWorld(out.copy(slots[i]));
    },
  };
}
