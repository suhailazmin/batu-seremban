import * as THREE from 'three';
import * as C from './config.js';
import { createHand } from './hand.js';
import { drop, initPhysics, scatter, STEP } from './physics.js';
import { createScene, createStone } from './scene.js';
import { cheer, clack, sad, unlockSound, whoosh } from './sound.js';

const $ = (id) => document.getElementById(id);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const canvas = $('game');
const { renderer, scene, camera } = createScene(canvas);

const stones = [0, 1, 2, 3, 4].map((i) => ({ ...createStone(i), where: 'hand', slot: i }));
stones.forEach((s) => scene.add(s.mesh));
const hand = createHand();
scene.add(hand.root);

// Ring that shrinks onto the hand to show when to catch.
const ring = new THREE.Mesh(
  new THREE.TorusGeometry(0.75, 0.045, 10, 48),
  new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthTest: false }),
);
ring.rotation.x = Math.PI / 2;
ring.renderOrder = 5;
scene.add(ring);

const HOME = V(0, 0.65, 2.6);
// phase: scatter -> scattering -> choose -> aim -> air -> aim ... -> won / lost
const game = {
  phase: 'loading', speed: 'slow', homeX: 0, collected: 0, tries: 0, clears: 0,
  tossStone: null, toss: null, picked: false, grab: null, replay: null, lock: 0, pulse: 0,
};
try { game.speed = C.SPEEDS[localStorage.speed] ? localStorage.speed : 'slow'; } catch { /* storage blocked */ }

const PROMPTS = {
  scatter: 'Swipe up to scatter the stones',
  scattering: 'Scattering…',
  choose: 'Tap a stone to be your tossing stone',
  aim: 'Swipe up to toss. A faster swipe goes higher',
  air: 'Quick, tap a stone to grab it!',
};

function say(text, mood = '') {
  $('message').textContent = text;
  $('message').className = mood;
}
function updateHud() {
  [...$('pips').children].forEach((p, i) => p.classList.toggle('on', i < game.collected));
  $('pips').setAttribute('aria-label', `${game.collected} of 4 stones collected`);
  $('stats').textContent = `Cleared ${game.clears} of ${game.tries} tries`;
  $('stats').hidden = !game.tries;
  $('again').hidden = !['won', 'lost'].includes(game.phase);
}
function setPhase(phase) {
  game.phase = phase;
  if (PROMPTS[phase]) say(PROMPTS[phase]);
  updateHud();
}

function newRound() {
  stones.forEach((s, i) => Object.assign(s, { where: 'hand', slot: i }));
  Object.assign(game, { homeX: 0, collected: 0, tossStone: null, toss: null, picked: false, grab: null, replay: null, lock: 0 });
  setPhase('scatter');
}
function finish(won, text) {
  game.tries++;
  if (won) game.clears++;
  setPhase(won ? 'won' : 'lost');
  say(text, won ? 'good' : 'bad');
  (won ? cheer : sad)();
}

function startScatter(power) {
  const result = scatter(stones.map((s) => s.hull), power);
  game.replay = { ...result, stones: [...stones], t: 0, done: () => setPhase('choose') };
  stones.forEach((s) => (s.where = 'replay'));
  whoosh();
  setPhase('scattering');
}

function startToss(power, side) {
  const { gravity: g, catchWindow } = C.SPEEDS[game.speed];
  const height = THREE.MathUtils.lerp(C.TOSS_MIN, C.TOSS_MAX, power);
  const v = Math.sqrt(2 * g * height);
  const from = game.tossStone.mesh.position.clone();
  const toX = THREE.MathUtils.clamp(from.x + side, -C.TOSS_SIDE, C.TOSS_SIDE);
  game.toss = { from, toX, g, v, catchWindow, t: 0, end: (2 * v) / g };
  game.homeX = toX;
  game.tossStone.where = 'air';
  game.picked = false;
  whoosh();
  setPhase('air');
}
const inWindow = () => {
  const left = game.toss.end - game.toss.t;
  return left <= game.toss.catchWindow && left >= -C.LATE_GRACE;
};

function startGrab(stone, foul) {
  game.grab = { stone, foul, t: 0, from: hand.root.position.clone(), taken: false };
}
function grabLanded() {
  const { stone, foul } = game.grab;
  game.grab.taken = true;
  stone.where = 'hand';
  clack();
  if (game.phase === 'choose') {
    stone.slot = 0;
    game.tossStone = stone;
  } else if (game.phase === 'air') {
    game.collected++;
    stone.slot = game.collected;
    game.picked = true;
    updateHud();
    if (foul) loseTurn('You touched another stone');
    else say('Got it! Tap to catch when the ring is green');
  }
}

function tryCatch() {
  if (!inWindow()) {
    game.lock = C.EARLY_LOCK;
    say('Too early! Wait for the green ring');
    return;
  }
  game.tossStone.where = 'hand';
  game.toss = null;
  game.pulse = 1;
  clack(0.35);
  if (!game.picked) finish(false, 'You caught it, but picked up no stone');
  else if (game.collected === 4) finish(true, 'Buah 1 cleared!');
  else setPhase('aim');
}
function loseTurn(reason) {
  dropToss();
  finish(false, reason);
}
// The tossed stone was missed: let it fall and bounce on the floor.
function dropToss() {
  const { v, g, t, toX, from, end } = game.toss;
  const list = [game.tossStone, ...stones.filter((s) => s.where === 'floor')];
  const zero = { x: 0, y: 0, z: 0 };
  const sim = drop(list.map((s, i) => ({
    hull: s.hull,
    pos: s.mesh.position,
    quat: s.mesh.quaternion,
    vel: i ? zero : { x: (toX - from.x) / end, y: v - g * t, z: -C.MISS.forward },
    spin: i ? zero : C.MISS.spin,
  })));
  list.forEach((s) => (s.where = 'replay'));
  game.replay = { ...sim, stones: list, t: 0, done() {} };
  game.toss = null;
}

// ---------- Touch and mouse ----------
const ray = new THREE.Raycaster();
const ground = new THREE.Plane(V(0, 1, 0), -C.STONE_R * 0.8);
function floorPoint(e) {
  ray.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), camera);
  return ray.ray.intersectPlane(ground, V(0, 0, 0));
}
function stonesNear(point) {
  if (!point) return [];
  return stones
    .filter((s) => s.where === 'floor')
    .map((stone) => ({ stone, d: Math.hypot(stone.mesh.position.x - point.x, stone.mesh.position.z - point.z) }))
    .sort((a, b) => a.d - b.d);
}

let press = null;
function reachFor(e) {
  const near = stonesNear(floorPoint(e));
  if (!near.length || near[0].d > C.TAP_RADIUS) return false;
  startGrab(near[0].stone, near[1]?.d < C.TOUCH_RADIUS);
  return true;
}

canvas.addEventListener('pointerdown', (e) => {
  if (!e.isPrimary) return;
  unlockSound();
  canvas.setPointerCapture(e.pointerId);
  press = { x: e.clientX, y: e.clientY, time: e.timeStamp, phase: game.phase, grabbed: false };
  if (game.grab || game.lock > 0) return;
  if (game.phase === 'choose') reachFor(e);
  else if (game.phase === 'air') {
    if (game.picked) tryCatch();
    else if (reachFor(e)) press.grabbed = true;
    else if (inWindow()) tryCatch();
  }
});

canvas.addEventListener('pointermove', (e) => {
  if (!press || !e.isPrimary || press.phase !== 'air' || game.phase !== 'air') return;
  if (!press.grabbed) {
    // Dragging onto a stone also grabs it.
    if (!game.grab && !game.picked && game.lock <= 0) press.grabbed = reachFor(e);
  } else {
    // Still dragging after a grab: brushing another stone is a foul.
    const other = stonesNear(floorPoint(e)).find((n) => n.stone !== game.grab?.stone);
    if (other && other.d < C.TOUCH_RADIUS) loseTurn('You touched another stone');
  }
});

canvas.addEventListener('pointerup', (e) => {
  if (!press || !e.isPrimary) return;
  const { x, y, time, phase } = press;
  press = null;
  if (phase !== game.phase || game.grab) return;
  if (phase !== 'scatter' && phase !== 'aim') return;
  const up = (y - e.clientY) / innerHeight;
  if (up < C.SWIPE_MIN) {
    say('Swipe up, not just a tap');
    return;
  }
  const speed = up / Math.max((e.timeStamp - time) / 1000, 0.03); // screen heights per second
  const power = THREE.MathUtils.clamp((speed - C.SWIPE_SLOW) / (C.SWIPE_FAST - C.SWIPE_SLOW), 0, 1);
  if (phase === 'scatter') startScatter(power);
  else startToss(power, ((e.clientX - x) / innerHeight) * C.SWIPE_STEER);
});
canvas.addEventListener('pointercancel', () => (press = null));

$('again').addEventListener('click', newRound);
for (const input of document.querySelectorAll('[name=speed]')) {
  input.checked = input.value === game.speed;
  input.addEventListener('change', () => {
    game.speed = input.value; // used from the next toss
    try { localStorage.speed = input.value; } catch { /* storage blocked */ }
  });
}

// ---------- Every frame ----------
const ease = (t) => t * t * (3 - 2 * t);
const pose = { roll: 0, curl: 0.3 };
const goal = V(0, 0, 0);

function updateHand(dt) {
  const pos = hand.root.position;
  let curl = game.phase === 'air' ? 0.35 : 0.45;
  let roll = 0;
  goal.copy(HOME).setX(game.homeX);

  if (game.grab) {
    const gr = game.grab;
    const s = gr.stone.mesh.position;
    gr.t += dt;
    if (!gr.taken) {
      gr.over ??= V(s.x, 0.5, s.z + 0.3);
      pos.lerpVectors(gr.from, gr.over, ease(Math.min(gr.t / C.GRAB_DOWN, 1)));
      roll = Math.PI;
      curl = 0.25;
      if (gr.t >= C.GRAB_DOWN) grabLanded();
    } else {
      const k = Math.min((gr.t - C.GRAB_DOWN) / C.GRAB_UP, 1);
      pos.lerpVectors(gr.over, goal, ease(k));
      curl = 0.9;
      if (k >= 1) {
        game.grab = null;
        if (game.phase === 'choose') setPhase('aim');
      }
    }
  } else {
    // Hand gives a little under the stone when it catches.
    goal.y -= Math.sin(game.pulse * Math.PI) * C.CATCH_DIP;
    pos.lerp(goal, 1 - Math.exp(-C.HAND_SPEED * dt));
  }
  if (game.pulse > 0) { game.pulse = Math.max(0, game.pulse - dt * C.CATCH_DIP_SPEED); curl = 0.8; }
  if (game.lock > 0) curl = 1;
  const follow = 1 - Math.exp(-28 * dt);
  pose.roll += (roll - pose.roll) * follow;
  pose.curl += (curl - pose.curl) * follow;
  hand.root.rotation.z = pose.roll;
  hand.setCurl(pose.curl);
  hand.root.updateMatrixWorld(true);
}

function updateReplay(dt) {
  const r = game.replay;
  if (!r) return;
  const before = r.t;
  r.t += dt;
  if (r.clicks.some((c) => c >= before && c < r.t)) clack(0.15);
  const at = Math.min(r.t / STEP, r.frames.length - 1);
  const a = r.frames[Math.floor(at)];
  const b = r.frames[Math.ceil(at)];
  r.stones.forEach((s, i) => {
    s.mesh.position.copy(a[i].p).lerp(b[i].p, at % 1);
    s.mesh.quaternion.copy(a[i].q).slerp(new THREE.Quaternion().copy(b[i].q), at % 1);
  });
  if (at >= r.frames.length - 1) {
    r.stones.forEach((s) => (s.where = 'floor'));
    game.replay = null;
    r.done();
  }
}

function updateToss(dt) {
  const t = game.toss;
  ring.visible = !!t;
  if (!t) return;
  t.t += dt;
  const s = game.tossStone.mesh;
  s.position.set(
    THREE.MathUtils.lerp(t.from.x, t.toX, Math.min(t.t / t.end, 1)),
    t.from.y + t.v * t.t - (t.g * t.t * t.t) / 2,
    t.from.z,
  );
  s.rotation.x -= dt * 5;
  s.rotation.z += dt * 2;
  const left = Math.max(t.end - t.t, 0);
  ring.position.set(t.toX, t.from.y, t.from.z);
  ring.scale.setScalar(1 + left * 0.5);
  ring.material.color.set(inWindow() ? 0x2fe06a : 0xffffff);
  ring.material.opacity = inWindow() ? 1 : 0.55;
  if (t.t > t.end + C.LATE_GRACE) loseTurn(game.picked ? 'You missed the catch' : 'Too slow, the stone fell');
}

const spot = V(0, 0, 0);
function update(dt) {
  game.lock = Math.max(0, game.lock - dt);
  updateReplay(dt);
  updateToss(dt);
  updateHand(dt);
  for (const s of stones) {
    if (s.where === 'hand') s.mesh.position.lerp(hand.slot(s.slot, spot), 1 - Math.exp(-40 * dt));
  }
}

await initPhysics();
hand.root.position.copy(HOME);
newRound();
let last = performance.now();
renderer.setAnimationLoop((now) => {
  const dt = Math.min(Math.max(now - last, 0) / 1000, 0.05);
  last = now;
  if (!game.paused) update(dt);
  renderer.render(scene, camera);
});

// Only while developing: lets us pause and step the game to test it.
if (import.meta.env.DEV) {
  window.__game = {
    game, stones, scatter,
    step(seconds) { for (let t = 0; t < seconds; t += 1 / 120) update(1 / 120); renderer.render(scene, camera); },
    toScreen(p) { const v = p.clone().project(camera); return [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight]; },
  };
}
