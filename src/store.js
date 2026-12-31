import { CHALLENGES, PRICES } from './config.js';
import { BACKGROUNDS, SLEEVES, STONE_SETS } from './looks.js';
import { count, loadJson, save } from './save.js';
import { coinSound, unlockSound } from './sound.js';

// The store window: stone sets, backgrounds and sleeves to buy, and challenges that earn the coins.
const KEY = 'batu-seremban-store';
const SHELVES = { stones: STONE_SETS, backgrounds: BACKGROUNDS, sleeves: SLEEVES };

const CHALLENGE_TEXT = {
  first: () => 'Clear Buah 1',
  clean: () => 'Clear a round without tapping too early',
  buah2: () => 'Clear Buah 2',
  buah3: () => 'Clear Buah 3',
  buah4: () => 'Clear Buah 4',
  caught: (n) => `Pick up and catch ${n} stones`,
  normal: () => 'Clear a round on Normal',
  streak: (n) => `Clear ${n} rounds in a row at the same speed`,
  fast: () => 'Clear a round on Fast',
  bigStreak: (n) => `Clear ${n} rounds in a row on Normal or on Fast`,
  timbang: (n) => `Score ${n} in one round of Timbang`,
  low: (n) => `Pick up and catch ${n} stones with low tosses`,
  regular: (n) => `Clear ${n} more rounds of Buah 1`,
  regular2: (n) => `Clear ${n} more rounds of Buah 2`,
  regular3: (n) => `Clear ${n} more rounds of Buah 3`,
  regular4: (n) => `Clear ${n} more rounds of Buah 4`,
};

const $ = (id) => document.getElementById(id);
function make(tag, className = '', text = '') {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}
function coins(amount) {
  const node = make('span', 'coins', amount);
  node.prepend(make('i', 'coin'));
  return node;
}

// scores: the live scores from main.js. timbang: the best Timbang score for each speed, also live. hasCleared(n): has Buah n ever been cleared? photograph(shelf, id, canvas): draw a small picture of an item.
// onUse(shelf, id): put a look on. onChange(): the coin count changed.
export function createStore({ scores, timbang, hasCleared, photograph, onUse, onChange }) {
  const saved = loadJson(KEY);
  const state = { coins: count(saved?.coins), owned: {}, using: {}, claimed: {}, counts: {} };
  for (const [shelf, items] of Object.entries(SHELVES)) {
    const free = Object.keys(items).filter((id) => !PRICES[shelf][id]);
    const bought = Array.isArray(saved?.owned?.[shelf]) ? saved.owned[shelf] : [];
    state.owned[shelf] = Object.keys(items).filter((id) => free.includes(id) || bought.includes(id));
    state.using[shelf] = state.owned[shelf].includes(saved?.using?.[shelf]) ? saved.using[shelf] : free[0];
  }
  for (const id of Object.keys(CHALLENGES)) state.claimed[id] = count(saved?.claimed?.[id]);
  for (const id of ['clears', 'clears2', 'clears3', 'clears4', 'clean', 'caught', 'low']) state.counts[id] = count(saved?.counts?.[id]);
  const keep = () => save(KEY, JSON.stringify(state));

  // ---------- Challenges ----------
  const best = (...speeds) => Math.max(...speeds.map((speed) => scores[speed].best));
  const sinceClaimed = (id, clears) => state.counts[clears] - state.claimed[id] * CHALLENGES[id].goal;
  const PROGRESS = {
    first: () => Object.values(scores).reduce((sum, s) => sum + s.clears, 0),
    clean: () => state.counts.clean,
    buah2: () => Number(hasCleared(2)),
    buah3: () => Number(hasCleared(3)),
    buah4: () => Number(hasCleared(4)),
    caught: () => state.counts.caught,
    normal: () => scores.normal.clears,
    streak: () => best('slow', 'normal', 'fast'),
    fast: () => scores.fast.clears,
    bigStreak: () => best('normal', 'fast'),
    timbang: () => Math.max(...Object.values(timbang)),
    low: () => sinceClaimed('low', 'low'),
    regular: () => sinceClaimed('regular', 'clears'),
    regular2: () => sinceClaimed('regular2', 'clears2'),
    regular3: () => sinceClaimed('regular3', 'clears3'),
    regular4: () => sinceClaimed('regular4', 'clears4'),
  };
  // How many times this challenge can be collected right now.
  function ready(id) {
    const { goal, repeat } = CHALLENGES[id];
    const times = Math.floor(PROGRESS[id]() / goal);
    return Math.max(0, repeat ? times : Math.min(times, 1) - Math.min(state.claimed[id], 1)); // below 0 if the scores were lost
  }
  const reward = () => Object.keys(CHALLENGES).reduce((sum, id) => sum + ready(id) * CHALLENGES[id].coins, 0);

  function claim(id) {
    const amount = ready(id) * CHALLENGES[id].coins;
    if (amount <= 0) return;
    state.claimed[id] += ready(id);
    state.coins += amount;
    done(`You got ${amount} coins!`, id);
  }
  function use(shelf, id) {
    state.using[shelf] = id;
    onUse(shelf, id);
  }
  function buy(shelf, id) {
    const price = PRICES[shelf][id];
    if (state.owned[shelf].includes(id) || state.coins < price) return;
    state.coins -= price;
    state.owned[shelf].push(id);
    use(shelf, id);
    done(`${SHELVES[shelf][id].name} is yours, and in use now.`, id);
  }
  function done(text, id) {
    keep();
    unlockSound();
    coinSound();
    $('store-say').textContent = text;
    draw(id);
    onChange();
  }

  // ---------- The window ----------
  // Pictures are slow to make, so the window opens at once and they are filled in one at a time.
  const pictures = { stones: {}, backgrounds: {}, sleeves: {} };
  const taken = new Set();
  let timer = 0;
  function takePictures() {
    timer ||= setTimeout(() => {
      timer = 0;
      const shelf = tab().value;
      const id = Object.keys(SHELVES[shelf] ?? {}).find((item) => !taken.has(item));
      if (!id || !$('store').open) return; // never while playing
      photograph(shelf, id, pictures[shelf][id]);
      taken.add(id);
      takePictures();
    }, 30);
  }
  function picture(shelf, id) {
    pictures[shelf][id] ??= Object.assign(make('canvas'), { width: 330, height: 220 });
    return pictures[shelf][id];
  }
  function itemCard(shelf, id) {
    const card = make('li', 'item');
    const price = PRICES[shelf][id];
    const owned = state.owned[shelf].includes(id);
    const using = state.using[shelf] === id;
    const missing = price - state.coins;
    const { name } = SHELVES[shelf][id];
    const button = make('button', 'main');
    button.textContent = using ? 'In use' : owned ? 'Use' : missing > 0 ? `Need ${missing} more` : 'Buy';
    button.setAttribute('aria-label', `${button.textContent}: ${name}`);
    button.disabled = using || (!owned && missing > 0);
    button.onclick = () => {
      if (!owned) return buy(shelf, id);
      use(shelf, id);
      keep();
      $('store-say').textContent = `${name} is in use now.`;
      draw(id);
      onChange();
    };
    card.classList.toggle('on', using);
    card.append(picture(shelf, id), make('h3', '', name), owned ? make('p', 'owned', 'Yours') : coins(price), button);
    return card;
  }
  function challengeRow(id) {
    const { goal, coins: amount, repeat } = CHALLENGES[id];
    const times = ready(id);
    const finished = !repeat && state.claimed[id] > 0;
    const row = make('li', `challenge${finished ? ' finished' : ''}`);
    const now = finished ? goal : Math.min(PROGRESS[id](), goal);
    const about = make('div');
    const bar = make('progress');
    bar.max = goal;
    bar.value = now;
    bar.setAttribute('aria-label', 'Progress');
    about.append(make('h3', '', CHALLENGE_TEXT[id](goal)), bar, make('p', '', `${now} of ${goal}${repeat ? ' · Repeats' : ''}`));
    row.append(about);
    if (times > 0) {
      const button = make('button', 'main');
      button.append('Collect ', coins(times * amount));
      button.onclick = () => claim(id);
      row.append(button);
    } else row.append(finished ? make('p', 'owned', 'Done') : coins(amount));
    return row;
  }
  const tab = () => document.querySelector('[name=shelf]:checked');
  // focus: the item just used, so keyboard players keep their place.
  function draw(focus) {
    const shelf = tab().value;
    $('store-coins').replaceChildren(coins(state.coins));
    const waiting = Object.keys(CHALLENGES).filter((id) => ready(id) > 0).length;
    $('store-waiting').textContent = waiting || '';
    const ids = Object.keys(shelf === 'challenges' ? CHALLENGES : SHELVES[shelf]);
    // Challenges to collect go first, finished ones last.
    const place = (id) => (ready(id) > 0 ? 0 : !CHALLENGES[id].repeat && state.claimed[id] ? 2 : 1);
    if (shelf === 'challenges') ids.sort((a, b) => place(a) - place(b));
    const cards = ids.map((id) => (shelf === 'challenges' ? challengeRow(id) : itemCard(shelf, id)));
    $('shelf').className = shelf;
    $('shelf').replaceChildren(...cards);
    takePictures();
    if (!focus) return;
    const button = cards[ids.indexOf(focus)]?.querySelector('button:enabled');
    (button ?? tab()).focus({ preventScroll: true });
  }
  function open(shelf = 'stones') {
    document.querySelector(`[name=shelf][value=${shelf}]`).checked = true;
    $('store-say').textContent = 'Finish challenges to earn coins.';
    draw();
    $('store').showModal();
    $('shelf').scrollTop = 0;
  }
  for (const input of document.querySelectorAll('[name=shelf]')) {
    input.addEventListener('change', () => { draw(); $('shelf').scrollTop = 0; });
  }
  $('store-close').addEventListener('click', () => $('store').close());
  // A tap outside the window closes it.
  $('store').addEventListener('click', (e) => { if (e.target === $('store')) $('store').close(); });

  for (const shelf of Object.keys(SHELVES)) onUse(shelf, state.using[shelf]);
  return {
    open,
    reward, // coins waiting to be collected
    get coins() { return state.coins; },
    // Something happened in the game: 'clean', 'caught' or 'low'.
    add(id, amount = 1) { state.counts[id] += amount; keep(); },
    // Buah 1 uses the name from before there were levels, so old saves keep their progress.
    addClear(buah) { this.add(buah === 1 ? 'clears' : `clears${buah}`); },
  };
}
