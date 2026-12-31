import * as THREE from 'three';
import * as C from './config.js';
import { createHand } from './hand.js';
import { stoneMaterial } from './looks.js';
import { count, load, loadJson, save } from './save.js';
import { addRound, beatLink, beats, catchResult, inWindow, isLow, readBeat, readScores, readTimbang, readUnlocked, slowest, SPEED_NAMES, timbangCatch } from './rules.js';
import { createGlow, createScene, createStone } from './scene.js';
import { buzz, cheer, clack, ding, sad, setMuted, unlockSound, whoosh } from './sound.js';
import { createStore } from './store.js';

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
// Timbang only: stays still, to show the size the ring has at the perfect moment.
const ringGoal = new THREE.Mesh(
  new THREE.TorusGeometry(0.75, 0.025, 10, 48),
  new THREE.MeshBasicMaterial({ color: 0xffd25e, transparent: true, depthTest: false }),
);
ringGoal.rotation.x = Math.PI / 2;
ringGoal.renderOrder = 6;
scene.add(ringGoal);

const SCORES_KEY = 'batu-seremban-scores';
const scores = readScores(loadJson(SCORES_KEY));
const TIMBANG_KEY = 'batu-seremban-timbang';
const timbangBest = readTimbang(loadJson(TIMBANG_KEY));

const store = createStore({
  scores,
  timbang: timbangBest,
  hasCleared: (n) => unlocked > n,
  photograph(shelf, id, picture) {
    if (shelf === 'stones') photoOfStones(id, picture, stones.map((s) => s.mesh.geometry));
    else if (shelf === 'sleeves') hand.tryOn(id, () => photoOfHand(hand.root, picture));
    else photoOfBackground(id, picture);
  },
  onUse(shelf, id) {
    if (shelf === 'backgrounds') return setBackground(id);
    if (shelf === 'sleeves') return hand.setSleeve(id);
    stones.forEach(({ mesh }, i) => {
      mesh.material.dispose();
      mesh.material = stoneMaterial(id, i);
    });
  },
  onChange: () => updateHud(),
});

// Clearing a Buah unlocks the next.
const UNLOCKED_KEY = 'batu-seremban-unlocked';
let unlocked = readUnlocked(load(UNLOCKED_KEY), scores);

// A friend's score to beat, from a shared link. It opens Timbang for good, even for a new player.
const OPEN_KEY = 'batu-seremban-timbang-open';
const rival = readBeat(location.search);
if (rival) save(OPEN_KEY, 'yes');
const timbangOpen = !!rival || load(OPEN_KEY) === 'yes';
const canPlay = (n) => n <= unlocked || (n === C.TIMBANG && timbangOpen);

const HOME = V(0, 0.65, 2.6);
// phase: scatter -> scattering -> choose -> aim -> air -> aim ... -> won / lost
const game = {
  phase: 'loading', speed: 'slow', homeX: 0, collected: 0,
  tossStone: null, toss: null, grab: null, replay: null, lock: 0, pulse: 0,
  resume: 0, // seconds left to count down before a toss carries on
  buah: count(Number(load('buah'))) || 1,
  turn: 0, // good catches so far this round
  got: 0, // stones picked up during this toss
  queue: [], // stones the hand still has to fetch during this toss
  next: 0, // the Buah that was just unlocked
  back: false, // Timbang: the back of the hand is up
  points: 0, // Timbang: caught so far this round
  rival, // { speed, points } to beat, until it is beaten
  guide: load('knowsTimbang') !== 'yes' && !Object.values(timbangBest).some(Boolean), // the first Timbang turn is for practice
  beaten: false, // the round that just ended beat it
  early: false, // tapped too early at least once this round
  time: 0, knowsSwipe: load('knowsSwipe') === 'yes',
};
if (!canPlay(game.buah)) game.buah = Math.min(game.buah, unlocked);
if (C.SPEEDS[load('speed')]) game.speed = load('speed');
if (rival) Object.assign(game, { buah: C.TIMBANG, speed: rival.speed });
game.roundSpeed = null; // slowest speed used this round; the round's score counts for this one
game.scoreSpeed = game.speed; // whose score is on screen

const isTimbang = () => game.buah === C.TIMBANG;
const isGuiding = () => isTimbang() && game.guide;
const beatsRival = () => !!game.rival && beats(game.rival, game.roundSpeed, game.points);
const levelName = (n) => (n === C.TIMBANG ? 'Timbang' : `Buah ${n}`);
const need = () => C.BUAH[game.buah - 1]?.[game.turn] ?? 0; // stones to pick up on this toss. Timbang needs none
const isOver = () => ['won', 'lost'].includes(game.phase);
// Stones the player may still touch on this toss.
const room = () => need() - game.got - game.queue.length - (game.grab && !game.grab.taken ? 1 : 0);
const speedText = (speed) => speed[0].toUpperCase() + speed.slice(1);
const stonesText = (n) => (n === 1 ? '1 stone' : `${n} stones`);

const RULES = ['', 'Pick up two at a time.', 'Pick up one, then three.', 'Pick up all four at once.', 'Back of the hand first, then palm.'];
const PROMPTS = {
  scatter: () => (isGuiding() ? guidePrompt() : isTimbang() && game.rival ? `Can you beat ${game.rival.points} on ${speedText(game.rival.speed)}?\nSwipe up to toss all five` : game.buah === 1 ? 'Swipe up to scatter the stones' : `${RULES[game.buah - 1]}\nSwipe up to ${isTimbang() ? 'toss' : 'scatter'}`),
  scattering: 'Scattering…',
  choose: 'Tap a stone to be your tossing stone',
  aim: () => (isTimbang() ? timbangPrompt() : game.buah === 1 ? 'Swipe up to toss. A\u00a0faster swipe goes higher' : `Swipe up to toss, then pick\u00a0up ${stonesText(need())}`),
  air: () => (isGuiding() ? 'Watch the big ring shrink…' : isTimbang() ? 'Tap when the ring shrinks onto the gold one' : (game.toss.low ? 'Low toss! ' : '') + (game.buah === 1 ? 'Quick, tap a stone to grab it!' : `Quick, tap or slide over ${stonesText(need())}!`)),
};

function say(text, mood = '') {
  $('message').textContent = text;
  $('message').className = mood;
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
const canShare = () => (isTimbang() ? isOver() && game.points > 0 : game.phase === 'won');
function updateHud() {
  // Each collected stone fills one pebble with its own colour.
  $('level-name').textContent = levelName(game.buah);
  $('pips').toggleAttribute('hidden', isTimbang());
  $('points').hidden = !isTimbang();
  $('points').classList.toggle('goal', !!game.rival || game.guide);
  $('points').textContent = game.guide ? 'Practice' : game.rival ? `${game.points} / ${game.rival.points}` : game.points;
  $('points').setAttribute('aria-label', game.guide ? 'Practice turn' : `${game.points} points${game.rival ? `, ${game.rival.points} to beat` : ''}`);
  for (const input of document.querySelectorAll('[name=buah]')) {
    const n = Number(input.value);
    input.disabled = !canPlay(n);
    input.checked = n === game.buah;
    input.setAttribute('aria-label', `${levelName(n)}${canPlay(n) ? '' : ', locked'}`);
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
  $('pips').setAttribute('aria-label', `${game.collected} of 4 stones collected`);
  const { tries, clears, streak, best } = scores[game.scoreSpeed];
  $('stats-speed').textContent = `${speedText(game.scoreSpeed)} speed`;
  const over = isOver();
  const timbang = timbangBest[game.scoreSpeed];
  if (isTimbang()) showStats({ ...(over && { Score: game.points }), Best: timbang, ...(over && game.rival && { 'To beat': game.rival.points }) });
  else showStats({ Cleared: `${clears} of ${tries}`, Streak: streak, Best: best });
  $('stats').hidden = !(isTimbang() ? timbang || (over && game.rival) : tries);
  $('again').hidden = !over;
  $('again').textContent = game.next ? `Play ${levelName(game.next)}` : 'Play again';
  $('share').hidden = !canShare();
  $('coins').textContent = store.coins;
  const reward = store.reward();
  $('speed-now').dataset.speed = game.speed;
  $('speed-now').lastElementChild.textContent = speedText(game.speed);
  $('speed-now').setAttribute('aria-label', `Toss speed: ${speedText(game.speed)}. Tap to change`);
  $('back').disabled = !['choose', 'aim'].includes(game.phase); // never in the middle of a toss
  $('store-open').disabled = ['loading', 'scattering', 'air'].includes(game.phase); // no shopping while stones are moving
  $('store-open').classList.toggle('waiting', reward > 0);
  $('store-open').setAttribute('aria-label', `Store, ${store.coins} coins${reward ? ', reward waiting' : ''}`);
  $('reward').hidden = !over || !reward;
  $('reward').setAttribute('aria-label', `Collect ${reward} coins`);
  $('reward-coins').textContent = `+${reward}`;
  updateSwipeHint();
}
// The moving finger. Steps aside while the player is touching the screen.
function updateSwipeHint() {
  $('swipe').toggleAttribute('hidden', game.knowsSwipe || presses.size > 0 || !['scatter', 'aim'].includes(game.phase));
}
function setPhase(phase) {
  game.phase = phase;
  document.body.dataset.phase = phase; // style.css shows the title and result card from this
  const prompt = PROMPTS[phase];
  if (prompt) say(typeof prompt === 'function' ? prompt() : prompt);
  updateHud();
}

function newRound() {
  if (game.beaten) Object.assign(game, { rival: null, beaten: false });
  stones.forEach((s, i) => Object.assign(s, { where: 'hand', slot: i }));
  Object.assign(game, { homeX: 0, collected: 0, tossStone: null, toss: null, grab: null, replay: null, lock: 0 });
  Object.assign(game, { turn: 0, got: 0, queue: [], next: 0, back: false, points: 0 });
  Object.assign(game, { roundSpeed: null, scoreSpeed: game.speed, early: false });
  setPhase('scatter');
}
function finish(won, text) {
  const score = scores[game.roundSpeed];
  if (addRound(score, won) && score.best > 1) text += ` New best streak: ${score.best}!`;
  save(SCORES_KEY, JSON.stringify(scores));
  if (won) store.addClear(game.buah);
  if (won && game.buah === unlocked) {
    save(UNLOCKED_KEY, ++unlocked);
    game.next = unlocked;
  }
  if (won && !game.early) store.add('clean');
  game.scoreSpeed = game.roundSpeed;
  setPhase(won ? 'won' : 'lost');
  say(text, won ? 'good' : 'bad');
  (won ? cheer : sad)();
  if (!won) buzz(C.BUZZ.lose);
}

let throws; // fair scatters, worked out ahead
function startScatter(power) {
  const result = throws.take(power);
  game.replay = { ...result, stones: [...stones], t: 0, done: () => setPhase('choose') };
  stones.forEach((s) => (s.where = 'replay'));
  whoosh();
  setPhase('scattering');
}

// Where each stone of a toss starts and lands. fan: how far it strays from that path on the way.
function flyAlone(toX) {
  const from = game.tossStone.mesh.position.clone();
  return { stone: game.tossStone, from, to: from.clone().setX(toX), fan: V(0, 0, 0) };
}
// Timbang tosses every stone in the hand, and the hand turns over. Shuffled, so it is not always the same ones that fall.
function flyTogether() {
  game.back = !game.back;
  const held = stones.filter((s) => s.where === 'hand').map((stone) => ({ stone, order: Math.random() })).sort((a, b) => a.order - b.order);
  return held.map(({ stone }, i) => {
    const rest = hand.rest(i, game.back);
    return {
      stone,
      from: stone.mesh.position.clone(),
      to: rest.clone().add(HOME).setX(game.homeX + rest.x),
      fan: V(rest.x, (Math.random() - 0.5) * 0.4, rest.z).multiplyScalar(C.TIMBANG_FAN),
    };
  });
}
function startToss(power, side) {
  const { gravity: g, catchWindow } = C.SPEEDS[game.speed];
  const height = THREE.MathUtils.lerp(C.TOSS_MIN, C.TOSS_MAX, power);
  const v = Math.sqrt(2 * g * height);
  const x = isTimbang() ? game.homeX : game.tossStone.mesh.position.x;
  const toX = THREE.MathUtils.clamp(x + side, -C.TOSS_SIDE, C.TOSS_SIDE);
  game.homeX = toX;
  const flying = isTimbang() ? flyTogether() : [flyAlone(toX)];
  flying.forEach(({ stone }) => (stone.where = 'air'));
  const { to } = flying[0];
  game.toss = { flying, at: V(toX, to.y, to.z), g, v, catchWindow, t: 0, end: (2 * v) / g, low: !isTimbang() && isLow(height) };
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
  clack();
  if (game.phase === 'choose') {
    stone.slot = 0;
    game.tossStone = stone;
  } else if (game.phase === 'air') {
    game.collected++;
    stone.slot = game.collected;
    game.got++;
    updateHud();
    if (foul) loseTurn('You touched another stone');
    else if (game.got < need()) say(`${need() - game.got} more!`);
    else say('Got it! Tap to catch when the ring is green');
  }
}

function tryCatch() {
  if (isGuiding() && !isPerfect(game.toss)) return say('Not yet! Wait until the two rings meet');
  if (!inWindow(game.toss)) {
    game.lock = C.EARLY_LOCK;
    game.early = true;
    say('Too early! Wait for the green ring');
    return;
  }
  if (isTimbang()) return catchTimbang();
  const { low } = game.toss;
  game.tossStone.where = 'hand';
  game.toss = null;
  game.pulse = 1;
  clack(0.35);
  buzz(C.BUZZ.catch);
  const wanted = need();
  let bonus = '';
  if (game.got === wanted) {
    store.add('caught', wanted);
    if (low) {
      store.add('low', wanted);
      bonus = `Low toss bonus: +${wanted}`;
    }
  }
  const result = catchResult({ got: game.got, wanted, collected: game.collected });
  if (result === 'none') finish(false, 'You caught it, but picked up no stone');
  else if (result === 'few') finish(false, `You caught it, but picked up only ${game.got} of ${wanted}`);
  else if (result === 'won') finish(true, `Buah ${game.buah} cleared!${bonus && ` ${bonus}.`}`);
  else {
    game.turn++;
    setPhase('aim');
    if (bonus) say(`${bonus}\n${PROMPTS.aim()}`);
  }
}

// ---------- Timbang: the finale ----------
// All five go up and land on the back of the hand, then those go up again and must all land in the palm.
// The practice turn cannot be lost: the stones slow down, then wait at the landing for the tap.
const isPerfect = (toss) => timbangCatch(toss, 5) === 5;
function guidePrompt() {
  const { rival } = game;
  return `${rival ? `Can you beat ${rival.points} on ${speedText(rival.speed)}?\nPractise once first.` : 'One practice turn first.'} Swipe\u00a0up\u00a0to\u00a0toss`;
}
function guideToss(toss, dt) {
  const before = toss.t;
  toss.t = Math.min(before + dt * (inWindow(toss) ? toss.catchWindow / C.TIMBANG_GUIDE : 1), toss.end);
  const now = (test) => test(toss) && !test({ ...toss, t: before });
  if (now(isPerfect)) say('Tap now!');
  else if (now(inWindow)) say('Green means you can catch.\nWait for the rings to meet…');
}
function endGuide() {
  Object.assign(game, { guide: false, roundSpeed: null }); // the real round may use another speed
  save('knowsTimbang', 'yes');
  setPhase('aim');
  say('You got it! Every stone is a point.\nNow it counts. Swipe up to toss');
  cheer();
}
function timbangPrompt() {
  const held = stones.filter((s) => s.where === 'hand').length;
  if (!game.back) return 'Swipe up to toss all five';
  if (game.guide) return 'All 5 on the back of your hand!\nSwipe up again, and catch them all in\u00a0your\u00a0palm';
  return `${held} on the back of your hand!\nSwipe up, then catch ${held === 1 ? 'it' : `all ${held}`} in\u00a0your\u00a0palm`;
}
function catchTimbang() {
  const { flying } = game.toss;
  const caught = timbangCatch(game.toss, flying.length);
  flying.slice(0, caught).forEach(({ stone }, slot) => {
    Object.assign(stone, { where: 'hand', slot });
    clack(0.25);
  });
  game.pulse = 1;
  buzz(C.BUZZ.catch);
  const missed = flying.slice(caught);
  if (missed.length) dropToss(missed);
  game.toss = null;
  if (game.back) return setPhase('aim');
  if (missed.length) return finishTimbang(`You dropped ${stonesText(missed.length)}`);
  if (game.guide) return endGuide();
  game.points += caught;
  // Pick the others up from the floor, ready to toss all five again.
  game.replay = null;
  stones.filter((s) => s.where !== 'hand').forEach((stone, i) => Object.assign(stone, { where: 'hand', slot: caught + i }));
  setPhase('aim');
  const justBeaten = beatsRival() && game.points - caught <= game.rival.points;
  if (justBeaten) cheer();
  say(`+${caught}! ${justBeaten ? `You beat ${game.rival.points}!\n` : ''}${PROMPTS.aim()}`);
}
// A Timbang round ends with a miss or by leaving it, so a new best or a beaten friend is what counts as a win.
function finishTimbang(reason) {
  const best = game.points > timbangBest[game.roundSpeed];
  if (best) {
    timbangBest[game.roundSpeed] = game.points;
    save(TIMBANG_KEY, JSON.stringify(timbangBest));
  }
  game.scoreSpeed = game.roundSpeed;
  game.beaten = beatsRival();
  if (game.beaten) history.replaceState(null, '', location.pathname); // so a reload does not ask again
  const won = best || game.beaten;
  let text = reason;
  if (game.beaten) text += `, but you beat ${game.rival.points} with ${game.points}!`;
  else if (game.points > game.rival?.points) text += `. To beat ${game.rival.points}, play on ${speedText(game.rival.speed)}`;
  else if (best) text += `, but ${game.points} is a new best score!`;
  setPhase(won ? 'won' : 'lost');
  say(text, won ? 'good' : 'bad');
  (won ? cheer : sad)();
  if (!won) buzz(C.BUZZ.lose);
}

function loseTurn(reason) {
  if (!game.grab?.taken) game.grab = null; // too late to pick this one up
  game.queue = [];
  dropToss(game.toss.flying);
  game.toss = null;
  if (isTimbang()) finishTimbang(reason);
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
  claim(near[0].stone, !!second && !both);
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
  else {
    // Still dragging after a grab: brushing another stone is a foul.
    const [other] = stonesNear(press.at);
    if (other?.d < C.TOUCH_RADIUS) loseTurn('You touched another stone');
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
    say('Swipe up, not just a tap');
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
  say('Get ready, your stone is still in the air');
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
  game.buah = n;
  save('buah', n);
  newRound();
}
$('again').addEventListener('click', () => chooseBuah(game.next || game.buah));
// Leaving a Buah counts for nothing, not even a try. Points already caught in Timbang still count.
$('back').addEventListener('click', () => {
  if (isTimbang() && game.points) finishTimbang('You stopped');
  else newRound();
});
for (const input of document.querySelectorAll('[name=buah]')) {
  input.addEventListener('change', () => { if (game.phase === 'scatter') chooseBuah(Number(input.value)); });
}
// Opens the phone's own share menu. Browsers without one copy the text instead.
$('share').addEventListener('click', async () => {
  const { streak } = scores[game.roundSpeed];
  const text = isTimbang() ? `I scored ${game.points} in Timbang on ${speedText(game.roundSpeed)} in Batu Seremban! Can you beat it?` : `I cleared Buah ${game.buah} on ${speedText(game.roundSpeed)} in Batu Seremban${streak > 1 ? `, ${streak} wins in a row` : ''}! Can you?`;
  const home = document.querySelector('[property="og:url"]').content;
  const url = isTimbang() ? beatLink(home, game.roundSpeed, game.points) : home;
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
  say(copied ? 'Copied! Now paste it to a friend' : 'Sharing does not work in this browser', copied ? 'good' : 'bad');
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
  ringGoal.visible = !!t && isTimbang();
  if (!t) return;
  if (isGuiding()) guideToss(t, dt);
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
  ringGoal.position.copy(t.at);
  // A tap would catch right now: ding once and pop the ring.
  const ready = game.got === need() && inWindow(t);
  if (ready && t.readyAt === undefined) {
    t.readyAt = t.t;
    ding();
  }
  const pop = ready ? Math.max(0, 1 - (t.t - t.readyAt) / 0.18) : 0;
  ringFill.visible = ready;
  // In Timbang the size shows the exact timing, so it does not pop.
  ring.scale.setScalar(isTimbang() ? 1 + left * C.TIMBANG_RING : 1 + left * 0.5 + pop * 0.35);
  ring.material.color.set(inWindow(t) ? 0x2fe06a : 0xffffff);
  ring.material.opacity = inWindow(t) ? 1 : 0.55;
  if (t.t > t.end + C.LATE_GRACE) {
    const { got } = game;
    loseTurn(got === need() ? 'You missed the catch' : got ? `Too slow, you picked up ${got} of ${need()}` : 'Too slow, the stone fell');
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
updateHud();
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

// Only while developing: lets us pause and step the game to test it.
if (import.meta.env.DEV) {
  window.__game = {
    game, stones, scatter: physics.scatter,
    step(seconds) { for (let t = 0; t < seconds; t += 1 / 120) update(1 / 120); renderer.render(scene, camera); },
    toScreen(p) { const v = p.clone().project(camera); return [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight]; },
  };
}
