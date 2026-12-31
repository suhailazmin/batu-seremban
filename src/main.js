import * as THREE from 'three';
import * as C from './config.js';
import { createHand } from './hand.js';
import { createInstall } from './install.js';
import { stoneMaterial } from './looks.js';
import { createMatch } from './match.js';
import { count, keepSaved, load, loadJson, save } from './save.js';
import { addRound, catchResult, inWindow, isLow, practiceTime, readScores, readUnlocked, slowest, SPEED_NAMES, timbangWindow } from './rules.js';
import { createGlow, createScene, createStone } from './scene.js';
import { buzz, cheer, clack, ding, prepareAmbience, sad, setAmbience, setMuted, unlockSound, whoosh } from './sound.js';
import { createStore } from './store.js';
import { language, setLanguage, words } from './text.js';
import { createTimbang } from './timbang.js';

// Physics is most of the download, so it comes separately: the scene shows while it is still on its way.
const physicsReady = import('./physics.js').then(async (module) => { await module.initPhysics(); return module; });

const $ = (id) => document.getElementById(id);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const canvas = $('game');
const { renderer, scene, camera, setBackground, photoOfStones, photoOfBackground, photoOfHand } = createScene(canvas);

const stones = [0, 1, 2, 3, 4].map((i) => ({ ...createStone(i), glow: createGlow(), where: 'hand', slot: i }));
stones.forEach((s) => scene.add(s.mesh, s.glow));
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
// Fills the ring when it is time to catch, so the signal is not only a colour change.
const ringFill = new THREE.Mesh(
  new THREE.CircleGeometry(0.75, 48),
  new THREE.MeshBasicMaterial({ color: 0x2fe06a, transparent: true, opacity: 0.35, depthTest: false, side: THREE.DoubleSide }),
);
ringFill.renderOrder = 4;
ring.add(ringFill);

const SCORES_KEY = 'batu-seremban-scores';
const scores = readScores(loadJson(SCORES_KEY));

// Clearing a Buah unlocks the next.
const UNLOCKED_KEY = 'batu-seremban-unlocked';
let unlocked = readUnlocked(load(UNLOCKED_KEY), scores);

const HOME = V(0, 0.65, 2.6);
// phase: scatter -> scattering -> choose -> aim -> air -> aim ... -> won / lost
const game = {
  phase: 'loading', speed: 'slow', homeX: 0, collected: 0,
  tossStone: null, toss: null, grab: null, replay: null, lock: 0, pulse: 0,
  resume: 0, // seconds left to count down before a toss carries on
  buah: count(Number(load('buah'))) || 1,
  turn: 0, // good catches so far this round. Timbang: full turns, both catches
  got: 0, // stones picked up during this toss
  queue: [], // stones the hand still has to fetch during this toss
  next: 0, // the Buah that was just unlocked
  match: null, // two players taking turns. See match.js
  early: false, // tapped too early at least once this round
  time: 0, knowsSwipe: load('knowsSwipe') === 'yes',
  practice: load('knowsBuah') !== 'yes' && !SPEED_NAMES.some((name) => scores[name].tries), // the first toss of Buah 1 is for practice
};
const match = createMatch({ game, endRound });
// Adds its own part to the state: back, points, rival, beaten and guide.
const timbang = createTimbang({ game, match, stones, hand, home: HOME, scene, say, setPhase, endRound, dropToss });
const canPlay = (n) => n <= unlocked || (n === C.TIMBANG && timbang.isOpen);
if (!canPlay(game.buah)) game.buah = Math.min(game.buah, unlocked);
if (C.SPEEDS[load('speed')]) game.speed = load('speed');
if (game.rival) Object.assign(game, { buah: C.TIMBANG, speed: game.rival.speed });
game.roundSpeed = null; // slowest speed used this round; the round's score counts for this one
game.scoreSpeed = game.speed; // whose score is on screen

const store = createStore({
  scores,
  timbang: timbang.best,
  hasCleared: (n) => unlocked > n,
  photograph(shelf, id, picture) {
    if (shelf === 'stones') photoOfStones(id, picture, stones.map((s) => s.mesh.geometry));
    else if (shelf === 'sleeves') hand.tryOn(id, () => photoOfHand(hand.root, picture));
    else photoOfBackground(id, picture);
  },
  onUse(shelf, id) {
    if (shelf === 'backgrounds') {
      setAmbience(id);
      return setBackground(id);
    }
    if (shelf === 'sleeves') return hand.setSleeve(id);
    stones.forEach(({ mesh }, i) => {
      mesh.material.dispose();
      mesh.material = stoneMaterial(id, i);
    });
  },
  onChange: () => updateHud(),
});

const isTimbang = () => game.buah === C.TIMBANG;
const isPractice = () => game.buah === 1 && game.practice && !game.match;
const levelName = (n) => (n === C.TIMBANG ? 'Timbang' : `Buah ${n}`);
const need = () => C.BUAH[game.buah - 1]?.[game.turn] ?? 0; // stones to pick up on this toss. Timbang needs none
const isOver = () => ['won', 'lost'].includes(game.phase);
// Stones the player may still touch on this toss.
const room = () => need() - game.got - game.queue.length - (game.grab && !game.grab.taken ? 1 : 0);
const speedText = (speed) => words.speeds[speed];

const PROMPTS = {
  loading: () => words.loading,
  scatter: () => (game.match && !game.match.underway ? words.matchScatter(match.name()) : isTimbang() ? timbang.prompts.scatter() : words.scatterBuah[game.buah - 1] || words.scatter),
  scattering: () => words.scattering,
  choose: () => words.choose,
  aim: () => (isTimbang() ? timbang.prompts.aim() : isPractice() ? words.practiceAim : game.buah === 1 ? words.aimFirst : words.aim(words.stones(need()))),
  air() {
    if (isTimbang()) return timbang.prompts.air();
    if (isPractice()) return words.practiceAir;
    const grab = game.buah === 1 ? words.airFirst : words.air(words.stones(need()));
    return game.toss.low ? `${words.lowToss} ${grab}` : grab;
  },
};

function say(text, mood = '') {
  $('message').textContent = text;
  $('message').className = mood;
  if (game.match) game.match.leaving = false; // its question is gone
}
function showStats(rows) {
  $('stats-list').replaceChildren(...Object.entries(rows).map(([name, value]) => {
    const row = document.createElement('div');
    row.append(document.createElement('dt'), document.createElement('dd'));
    row.firstChild.textContent = name;
    row.lastChild.textContent = value;
    return row;
  }));
}
const canShare = () => !game.match && (isTimbang() ? isOver() && game.points > 0 : game.phase === 'won');
function updateHud() {
  // Each collected stone fills one pebble with its own colour.
  $('level-name').textContent = levelName(game.buah);
  $('pips').toggleAttribute('hidden', isTimbang());
  $('points').hidden = !isTimbang();
  timbang.showPoints($('points'));
  for (const input of document.querySelectorAll('[name=buah]')) {
    if (input.value === 'match') {
      input.checked = !!game.match;
      continue;
    }
    const n = Number(input.value);
    input.disabled = !canPlay(n);
    input.checked = n === game.buah && !game.match;
    input.setAttribute('aria-label', canPlay(n) ? levelName(n) : words.locked(levelName(n)));
  }
  // Pebbles stand in the groups they are picked up in.
  const groups = C.BUAH[game.buah - 1] ?? [];
  const ends = groups.map((_, i) => groups.slice(0, i + 1).reduce((a, b) => a + b));
  [...$('pips').children].forEach((p, i) => {
    p.classList.toggle('end', game.buah > 1 && ends.includes(i + 1));
    const stone = i < game.collected && stones.find((s) => s.where === 'hand' && s.slot === i + 1);
    p.classList.toggle('on', i < game.collected);
    if (stone) p.style.setProperty('--stone', stone.mesh.material.color.getStyle());
  });
  $('pips').setAttribute('aria-label', words.collected(game.collected));
  const { tries, clears, streak, best } = scores[game.scoreSpeed];
  $('stats-speed').textContent = words.speedTitle(speedText(game.scoreSpeed));
  const over = isOver();
  const rows = game.match ? match.stats(levelName) : isTimbang() ? timbang.stats(over) : { [words.clearedCount]: words.outOf(clears, tries), [words.streak]: streak, [words.best]: best };
  showStats(rows);
  $('stats').hidden = game.match ? !over : isTimbang() ? !Object.values(rows).some(Boolean) : !tries;
  $('again').hidden = !over;
  $('again').textContent = game.match ? match.nextText(levelName) : game.next ? words.play(levelName(game.next)) : words.again;
  $('share').hidden = !canShare();
  $('coins').textContent = store.coins;
  const reward = store.reward();
  $('speed-now').dataset.speed = game.speed;
  $('speed-now').lastElementChild.textContent = speedText(game.speed);
  $('speed-now').setAttribute('aria-label', words.speedNow(speedText(game.speed)));
  $('turn').textContent = game.match ? match.name() : '';
  $('turn').dataset.turn = game.match?.turn;
  $('back').disabled = !['choose', 'aim', ...(game.match?.underway ? ['scatter'] : [])].includes(game.phase); // never in the middle of a toss
  $('store-open').disabled = ['loading', 'scattering', 'air'].includes(game.phase); // no shopping while stones are moving
  $('store-open').classList.toggle('waiting', reward > 0);
  $('store-open').setAttribute('aria-label', words.storeCoins(store.coins, reward > 0));
  $('reward').hidden = !over || !reward || !!game.match;
  $('reward').setAttribute('aria-label', words.collectCoins(reward));
  $('reward-coins').textContent = `+${reward}`;
  updateSwipeHint();
}
// The moving finger. Steps aside while the player is touching the screen.
function updateSwipeHint() {
  $('swipe').toggleAttribute('hidden', game.knowsSwipe || presses.size > 0 || !['scatter', 'aim'].includes(game.phase));
}
function setPhase(phase) {
  game.phase = phase;
  // style.css shows the title and result card from these. During a match the start board stays away: `ready` is a scatter without it.
  const playing = !!game.match?.underway;
  document.body.dataset.phase = phase === 'scatter' && playing ? 'ready' : phase;
  document.body.toggleAttribute('data-match', playing);
  if (PROMPTS[phase]) say(PROMPTS[phase]());
  updateHud();
}

function newRound() {
  timbang.newRound();
  stones.forEach((s, i) => Object.assign(s, { where: 'hand', slot: i }));
  Object.assign(game, { homeX: 0, collected: 0, tossStone: null, toss: null, grab: null, replay: null, lock: 0 });
  Object.assign(game, { turn: 0, got: 0, queue: [], next: 0 });
  Object.assign(game, { roundSpeed: null, scoreSpeed: game.speed, early: false });
  setPhase('scatter');
}
function finish(won, text) {
  if (game.match) return match.finish(won, text);
  const score = scores[game.roundSpeed];
  if (addRound(score, won) && score.best > 1) text += ` ${words.bestStreak(score.best)}`;
  save(SCORES_KEY, JSON.stringify(scores));
  if (won) store.addClear(game.buah);
  if (won && game.buah === unlocked) {
    save(UNLOCKED_KEY, ++unlocked);
    game.next = unlocked;
  }
  if (won && !game.early) store.add('clean');
  endRound(won, text);
}
// Shows how a round ended. Used by every Buah and Timbang.
function endRound(won, text) {
  game.scoreSpeed = game.roundSpeed;
  setPhase(won ? 'won' : 'lost');
  say(text, won ? 'good' : 'bad');
  (won ? cheer : sad)();
  if (!won) buzz(C.BUZZ.lose);
  else if (!game.match) keepSaved(); // now there is something to lose
}

let throws; // fair scatters, worked out ahead
function startScatter(power) {
  const result = throws.take(power);
  game.replay = { ...result, stones: [...stones], t: 0, done: () => setPhase('choose') };
  stones.forEach((s) => (s.where = 'replay'));
  whoosh();
  if (game.match) game.match.underway = true;
  setPhase('scattering');
}

// Where each stone of a toss starts and lands. fan: how far it strays from that path on the way.
function flyAlone(toX) {
  const from = game.tossStone.mesh.position.clone();
  return { stone: game.tossStone, from, to: from.clone().setX(toX), fan: V(0, 0, 0) };
}
function startToss(power, side) {
  const { gravity: g, catchWindow: usual } = C.SPEEDS[game.speed];
  const catchWindow = isTimbang() ? timbangWindow(usual, game.turn) : usual;
  const height = THREE.MathUtils.lerp(C.TOSS_MIN, C.TOSS_MAX, power);
  const v = Math.sqrt(2 * g * height);
  const x = isTimbang() ? game.homeX : game.tossStone.mesh.position.x;
  const toX = THREE.MathUtils.clamp(x + side, -C.TOSS_SIDE, C.TOSS_SIDE);
  game.homeX = toX;
  const flying = isTimbang() ? timbang.fly() : [flyAlone(toX)];
  flying.forEach(({ stone }) => (stone.where = 'air'));
  const { to } = flying[0];
  game.toss = { flying, at: V(toX, to.y, to.z), g, v, catchWindow, t: 0, end: (2 * v) / g, low: !isTimbang() && !game.match && isLow(height) };
  game.got = 0;
  game.queue = [];
  game.roundSpeed = slowest(game.speed, game.roundSpeed ?? game.speed);
  game.knowsSwipe = true;
  save('knowsSwipe', 'yes');
  whoosh();
  setPhase('air');
}

// Ask the hand to fetch a stone. If it is busy, the stone waits its turn.
function claim(stone, foul) {
  game.queue.push([stone, foul]);
  if (!game.grab) startGrab(...game.queue.shift());
}
function startGrab(stone, foul) {
  game.grab = { stone, foul, t: 0, from: hand.root.position.clone(), taken: false };
}
function grabLanded() {
  const { stone, foul } = game.grab;
  game.grab.taken = true;
  stone.where = 'hand';
  stone.lay = stone.mesh.position.clone(); // the practice stone goes back here
  clack();
  if (game.phase === 'choose') {
    stone.slot = 0;
    game.tossStone = stone;
  } else if (game.phase === 'air') {
    game.collected++;
    stone.slot = game.collected;
    game.got++;
    updateHud();
    if (foul) loseTurn(words.touched);
    else if (game.got < need()) say(words.more(need() - game.got));
    else say(words.gotIt);
  }
}

function tryCatch() {
  if (timbang.mustWait()) return say(words.guideNotYet);
  if (!inWindow(game.toss)) {
    game.lock = C.EARLY_LOCK;
    game.early = true;
    say(words.tooEarly);
    return;
  }
  if (isTimbang()) return timbang.catchStones();
  const { low } = game.toss;
  game.tossStone.where = 'hand';
  game.toss = null;
  game.pulse = 1;
  clack(0.35);
  buzz(C.BUZZ.catch);
  if (isPractice()) return endPractice();
  const wanted = need();
  let bonus = '';
  if (game.got === wanted && !game.match) {
    store.add('caught', wanted);
    if (low) {
      store.add('low', wanted);
      bonus = words.lowBonus(wanted);
    }
  }
  const result = catchResult({ got: game.got, wanted, collected: game.collected });
  if (result === 'none') finish(false, words.caughtNone);
  else if (result === 'few') finish(false, words.caughtFew(game.got, wanted));
  else if (result === 'won') finish(true, `${words.cleared(game.buah)}${bonus && ` ${bonus}.`}`);
  else {
    game.turn++;
    setPhase('aim');
    if (bonus) say(`${bonus}\n${PROMPTS.aim()}`);
  }
}

// The practice toss of Buah 1 cannot be lost and counts for nothing: its stone goes back, and the real round starts.
function endPractice() {
  const stone = stones.find((s) => s.where === 'hand' && s.slot === 1);
  Object.assign(game, { practice: false, collected: 0, got: 0, early: false, roundSpeed: null }); // the real round may use another speed
  save('knowsBuah', 'yes');
  putBack(stone);
  setPhase('aim');
  say(words.practiceDone);
  cheer();
}
function putBack(stone) {
  const from = stone.mesh.position.clone();
  const q = stone.mesh.quaternion.clone();
  const steps = Math.round(C.PUT_BACK / physics.STEP);
  const frames = Array.from({ length: steps + 1 }, (_, i) => [{ p: from.clone().lerp(stone.lay, ease(i / steps)), q }]);
  stone.where = 'replay';
  game.replay = { frames, clicks: [C.PUT_BACK * 0.9], stones: [stone], t: 0, done() {} };
}

function loseTurn(reason) {
  if (!game.grab?.taken) game.grab = null; // too late to pick this one up
  game.queue = [];
  dropToss(game.toss.flying);
  game.toss = null;
  if (isTimbang()) timbang.finish(reason);
  else finish(false, reason);
}
// Tossed stones were missed: let them fall and bounce on the floor.
function dropToss(missed) {
  const { v, g, t, end } = game.toss;
  const speeds = missed.map(({ from, to, fan }) => ({
    x: (to.x - from.x) / end + Math.sign(fan.x) * C.TIMBANG_SPILL, y: v - g * t, z: -C.MISS.forward,
  }));
  const list = [...missed.map(({ stone }) => stone), ...stones.filter((s) => ['floor', 'replay'].includes(s.where))];
  const zero = { x: 0, y: 0, z: 0 };
  const sim = physics.drop(list.map((s, i) => ({
    hull: s.hull,
    pos: s.mesh.position,
    quat: s.mesh.quaternion,
    vel: speeds[i] ?? zero,
    spin: speeds[i] ? C.MISS.spin : zero,
  })));
  list.forEach((s) => (s.where = 'replay'));
  game.replay = { ...sim, stones: list, t: 0, done() {} };
}

// ---------- Touch and mouse ----------
const ray = new THREE.Raycaster();
const ground = new THREE.Plane(V(0, 1, 0), -C.STONE_R * 0.8);
function floorPoint(e) {
  ray.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), camera);
  return ray.ray.intersectPlane(ground, V(0, 0, 0));
}
// On the floor, and the hand is not already going for it.
const isFree = (s) => s.where === 'floor' && s !== game.grab?.stone && !game.queue.some(([stone]) => stone === s);
function stonesNear(point) {
  if (!point) return [];
  return stones
    .filter(isFree)
    .map((stone) => ({ stone, d: Math.hypot(stone.mesh.position.x - point.x, stone.mesh.position.z - point.z) }))
    .sort((a, b) => a.d - b.d);
}

// Fingers on the screen now. Each is followed on its own, so a resting thumb never blocks the other one.
const presses = new Map();
// Start timing a swipe when the finger really moves up, so holding still first doesn't weaken it.
function trackSwipe(press, e) {
  if (press.swiping) return;
  const seconds = Math.min((e.timeStamp - press.start.time) / 1000, C.SWIPE_MIN_TIME);
  press.swiping = (press.start.y - e.clientY) / innerHeight > C.SWIPE_SLOW * seconds;
  if (press.swiping) press.start.time = e.timeStamp - seconds * 1000;
  else press.start = { y: e.clientY, time: e.timeStamp };
}
function reachFor(e) {
  const near = stonesNear(floorPoint(e));
  if (!near.length || near[0].d > C.TAP_RADIUS) return false;
  // Touching a second stone picks it up too if this toss needs more. Otherwise it is a foul.
  const second = near[1]?.d < C.TOUCH_RADIUS ? near[1].stone : null;
  const both = game.phase === 'air' && second && room() > 1;
  claim(near[0].stone, !!second && !both && !isPractice());
  if (both) claim(second, false);
  return true;
}
// A finger sliding over more stones picks them up in the order it meets them.
function sweep(from, to) {
  if (!from || !to) return;
  const path = new THREE.Line3(from, to);
  const spot = V(0, 0, 0);
  stones
    .filter(isFree)
    .map((stone) => {
      const at = V(stone.mesh.position.x, from.y, stone.mesh.position.z);
      const along = path.closestPointToPointParameter(at, true) || 0;
      return { stone, along, d: path.at(along, spot).distanceTo(at) };
    })
    .filter(({ d }) => d < C.DRAG_RADIUS)
    .sort((a, b) => a.along - b.along)
    .slice(0, room())
    .forEach(({ stone }) => claim(stone, false));
}

canvas.addEventListener('pointerdown', (e) => {
  unlockSound();
  canvas.setPointerCapture(e.pointerId);
  const press = {
    x: e.clientX, y: e.clientY, phase: game.phase, toss: game.toss, grabbed: false,
    start: { y: e.clientY, time: e.timeStamp }, swiping: false, at: floorPoint(e),
  };
  presses.set(e.pointerId, press);
  updateSwipeHint();
  if (game.lock > 0 || game.resume > 0) return;
  if (game.phase === 'choose' && !game.grab) reachFor(e);
  else if (game.phase === 'air') {
    if (room() > 0 && reachFor(e)) press.grabbed = true;
    else if (!game.grab) {
      if (game.got === need() || inWindow(game.toss)) tryCatch();
    } else if (!room() && inWindow(game.toss)) game.toss.tapped = true; // hand still busy: catch once it has the last stone
  }
});

canvas.addEventListener('pointermove', (e) => {
  const press = presses.get(e.pointerId);
  if (!press) return;
  trackSwipe(press, e);
  if (!press.toss || press.toss !== game.toss) return; // a finger left resting from an earlier toss touches nothing
  const from = press.at;
  press.at = floorPoint(e);
  if (game.resume > 0) return;
  if (!press.grabbed) {
    // Dragging onto a stone also grabs it.
    if (room() > 0 && game.lock <= 0) press.grabbed = reachFor(e);
  } else if (room() > 0) sweep(from, press.at);
  else if (!isPractice()) {
    // Still dragging after a grab: brushing another stone is a foul.
    const [other] = stonesNear(press.at);
    if (other?.d < C.TOUCH_RADIUS) loseTurn(words.touched);
  }
});

canvas.addEventListener('pointerup', (e) => {
  const press = presses.get(e.pointerId);
  if (!press) return;
  unlockSound(); // phones only allow sound once the finger lifts
  trackSwipe(press, e);
  const { x, y, start, phase } = press;
  presses.delete(e.pointerId);
  updateSwipeHint();
  if (phase !== game.phase || game.grab) return;
  if (phase !== 'scatter' && phase !== 'aim') return;
  const up = (y - e.clientY) / innerHeight;
  if (up < C.SWIPE_MIN) {
    say(words.notATap);
    return;
  }
  const seconds = Math.max((e.timeStamp - start.time) / 1000, C.SWIPE_MIN_TIME);
  const speed = (start.y - e.clientY) / innerHeight / seconds; // screen heights per second
  const power = THREE.MathUtils.clamp((speed - C.SWIPE_SLOW) / (C.SWIPE_FAST - C.SWIPE_SLOW), 0, 1);
  if (phase === 'scatter' && !isTimbang()) startScatter(power);
  else startToss(power, ((e.clientX - x) / innerHeight) * C.SWIPE_STEER);
});
// Without this, a low tap that ends the round also presses the button that appears under the finger.
canvas.addEventListener('touchend', (e) => e.preventDefault());
// Without this, the browser takes a fast swipe for a scroll that is still gliding, and the next tap on a button only stops it.
canvas.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
canvas.addEventListener('pointercancel', (e) => {
  presses.delete(e.pointerId);
  updateSwipeHint();
});

// Leaving in the middle of a toss (a call, another app) stops it. Coming back counts down first.
let saidBefore; // the message to put back after the countdown
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return;
  presses.clear();
  updateSwipeHint();
  if (game.phase !== 'air') return;
  if (!game.resume) saidBefore = $('message').textContent;
  game.resume = C.RESUME_COUNT;
  say(words.getReady);
  showCount();
});
function showCount() {
  const left = Math.ceil(game.resume);
  $('count').hidden = !left;
  if ($('count').textContent === String(left)) return;
  const number = document.createElement('span'); // a new one each time, so it pops
  number.textContent = left;
  $('count').replaceChildren(number);
  if (left) clack(0.15);
}
function countDown(dt) {
  game.resume = Math.max(0, game.resume - dt);
  showCount();
  if (!game.resume) say(saidBefore);
}

function chooseBuah(n) {
  match.stop();
  game.buah = n;
  save('buah', n);
  newRound();
}
function chooseMatch() {
  match.start();
  newRound();
}
$('again').addEventListener('click', () => {
  if (!game.match) return chooseBuah(game.next || game.buah);
  match.next();
  newRound();
});
// Leaving a Buah counts for nothing, not even a try. Points already caught in Timbang still count.
$('back').addEventListener('click', () => {
  if (game.match) {
    if (game.match.leaving) return chooseMatch();
    say(words.leaveMatch); // a whole match is a lot to lose to one tap
    game.match.leaving = true;
    return;
  }
  if (isTimbang() && game.points) timbang.finish(words.stopped);
  else newRound();
});
for (const input of document.querySelectorAll('[name=buah]')) {
  input.addEventListener('change', () => { if (game.phase === 'scatter') input.value === 'match' ? chooseMatch() : chooseBuah(Number(input.value)); });
}
// Opens the phone's own share menu. Browsers without one copy the text instead.
$('share').addEventListener('click', async () => {
  const home = document.querySelector('[property="og:url"]').content;
  const { text, url } = isTimbang() ? timbang.share(home) : { text: words.shareBuah(game.buah, speedText(game.roundSpeed), scores[game.roundSpeed].streak), url: home };
  if (navigator.share) {
    try {
      return await navigator.share({ text, url });
    } catch (error) {
      if (['AbortError', 'InvalidStateError'].includes(error.name)) return; // closed by the player, or already open
    }
  }
  let copied = true;
  try { await navigator.clipboard.writeText(`${text} ${url}`); } catch { copied = false; }
  if (!isOver()) return; // already playing again
  say(copied ? words.copied : words.cannotShare, copied ? 'good' : 'bad');
});
$('store-open').addEventListener('click', () => store.open(store.reward() ? 'challenges' : 'stones'));
$('reward').addEventListener('click', () => store.open('challenges'));
function chooseSpeed(speed) {
  game.speed = speed; // used from the next toss
  save('speed', speed);
  game.scoreSpeed = speed;
  document.querySelector(`[name=speed][value=${speed}]`).checked = true;
  updateHud();
}
for (const input of document.querySelectorAll('[name=speed]')) {
  input.checked = input.value === game.speed;
  input.addEventListener('change', () => chooseSpeed(input.value));
}
$('speed-now').addEventListener('click', () => {
  chooseSpeed(SPEED_NAMES[(SPEED_NAMES.indexOf(game.speed) + 1) % SPEED_NAMES.length]);
});
// The fixed words in index.html. Each comes first inside its element, so what follows it stays.
function showWords() {
  document.documentElement.lang = language;
  for (const node of document.querySelectorAll('[data-text]')) node.firstChild.nodeValue = words[node.dataset.text];
  for (const node of document.querySelectorAll('[data-label]')) node.setAttribute('aria-label', words[node.dataset.label]);
  for (const input of document.querySelectorAll('[name=speed]')) input.nextElementSibling.textContent = speedText(input.value);
  say(PROMPTS[game.phase]());
  updateHud();
}
// Only on the start board, so no message from a round has to change its language.
$('language').addEventListener('click', () => {
  setLanguage(language === 'en' ? 'ms' : 'en');
  showWords();
});
createInstall();
function mute(on) {
  setMuted(on);
  $('mute').setAttribute('aria-pressed', on);
}
mute(load('muted') === 'yes');
$('mute').addEventListener('click', () => {
  const on = $('mute').getAttribute('aria-pressed') !== 'true';
  mute(on);
  save('muted', on ? 'yes' : 'no');
});

// ---------- Every frame ----------
const ease = (t) => t * t * (3 - 2 * t);
const pose = { roll: 0, curl: 0.3 };
const goal = V(0, 0, 0);

function updateHand(dt) {
  const pos = hand.root.position;
  let curl = game.phase === 'air' ? 0.35 : 0.45;
  let roll = game.back ? Math.PI : 0;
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
    } else if (game.queue.length) {
      startGrab(...game.queue.shift()); // straight on to the next stone
      roll = Math.PI;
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
  if (game.back) curl = 0.1; // flat, so the stones have somewhere to land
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
  const at = Math.min(r.t / physics.STEP, r.frames.length - 1);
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
  if (game.toss?.tapped && game.got === need()) tryCatch();
  const t = game.toss;
  ring.visible = !!t;
  timbang.showGoal(t);
  if (!t) return;
  if (timbang.isGuiding()) timbang.guideToss(t, dt);
  else if (isPractice()) t.t = practiceTime(t, dt, game.got === need());
  else t.t += dt;
  const part = Math.min(t.t / t.end, 1);
  const height = t.v * t.t - (t.g * t.t * t.t) / 2;
  for (const { stone: { mesh }, from, to, fan } of t.flying) {
    mesh.position.lerpVectors(from, to, part).addScaledVector(fan, Math.sin(part * Math.PI));
    mesh.position.y += height;
    mesh.rotation.x -= dt * 5;
    mesh.rotation.z += dt * 2;
  }
  const left = Math.max(t.end - t.t, 0);
  ring.position.copy(t.at);
  // A tap would catch right now: ding once and pop the ring.
  const ready = game.got === need() && inWindow(t);
  if (ready && t.readyAt === undefined) {
    t.readyAt = t.t;
    ding();
    if (isPractice()) say(words.guideNow);
  }
  const pop = ready ? Math.max(0, 1 - (t.t - t.readyAt) / 0.18) : 0;
  ringFill.visible = ready;
  // In Timbang the size shows the exact timing, so it does not pop.
  ring.scale.setScalar(isTimbang() ? 1 + left * C.TIMBANG_RING : 1 + left * 0.5 + pop * 0.35);
  ring.material.color.set(inWindow(t) ? 0x2fe06a : 0xffffff);
  ring.material.opacity = inWindow(t) ? 1 : 0.55;
  if (t.t > t.end + C.LATE_GRACE) {
    const { got } = game;
    loseTurn(got === need() ? words.missed : got ? words.slowFew(got, need()) : words.slowNone);
  }
}

// Light up the stones that can be tapped right now.
function updateGlow(dt) {
  const pickTime = (game.phase === 'choose' && !game.grab) || (game.phase === 'air' && room() > 0);
  const bright = 0.8 + 0.2 * Math.sin(game.time * 5);
  for (const stone of stones) {
    const { mesh, glow, where } = stone;
    const target = pickTime && isFree(stone) ? bright : 0;
    glow.material.opacity += (target - glow.material.opacity) * (1 - Math.exp(-18 * dt));
    glow.visible = where === 'floor' && glow.material.opacity > 0.01;
    glow.position.set(mesh.position.x, 0.015, mesh.position.z);
  }
}

const spot = V(0, 0, 0);
function update(dt) {
  if (game.resume > 0) return countDown(dt);
  game.time += dt;
  game.lock = Math.max(0, game.lock - dt);
  updateReplay(dt);
  updateToss(dt);
  updateHand(dt);
  updateGlow(dt);
  for (const s of stones) {
    if (s.where === 'hand') s.mesh.position.lerp(hand.slot(s.slot, spot, game.back), 1 - Math.exp(-40 * dt));
  }
}

hand.root.position.copy(HOME);
update(1); // stones start in the hand
showWords();
let last = performance.now();
renderer.setAnimationLoop((now) => {
  const dt = Math.min(Math.max(now - last, 0) / 1000, 0.05);
  last = now;
  if (!game.paused) update(dt);
  renderer.render(scene, camera);
  // Get the next throws ready, but never while something is moving fast.
  if (!['scattering', 'air'].includes(game.phase)) throws?.prepare();
});

const physics = await physicsReady;
throws = physics.createThrows(stones.map((s) => s.hull));
newRound();
prepareAmbience();

// Saves the game for playing offline. Last, so it never slows down the first visit.
// Some browsers refuse, in private windows for example. The game then just needs internet, as before.
if (import.meta.env.PROD) navigator.serviceWorker?.register('./sw.js').catch(() => {});

// Only while developing: lets us pause and step the game to test it.
if (import.meta.env.DEV) {
  window.__game = {
    game, stones, scatter: physics.scatter,
    step(seconds) { for (let t = 0; t < seconds; t += 1 / 120) update(1 / 120); renderer.render(scene, camera); },
    toScreen(p) { const v = p.clone().project(camera); return [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight]; },
  };
}
