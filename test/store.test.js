import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { BUAH, CHALLENGES, PRICES } from '../src/config.js';
import { AMBIENCE } from '../src/ambience.js';
import { BACKGROUNDS, SLEEVES, STONE_SETS } from '../src/looks.js';
import { readScores, readTimbang } from '../src/rules.js';
import { load, loadJson, save } from '../src/save.js';
import { createStore } from '../src/store.js';

const KEY = 'batu-seremban-store';
const node = { addEventListener() {} };
globalThis.document = { getElementById: () => node, querySelectorAll: () => [] };
beforeEach(() => { globalThis.localStorage = {}; });

// cleared: the Buah numbers that were ever cleared.
const open = (scores = readScores(), cleared = [], timbang = readTimbang()) => {
  const using = {};
  const store = createStore({ scores, timbang, hasCleared: (n) => cleared.includes(n), onUse: (shelf, id) => { using[shelf] = id; } });
  return { store, using };
};
// Every one-time challenge already collected, so only the repeating ones are left.
const claimed = Object.fromEntries(Object.keys(CHALLENGES).filter((id) => !CHALLENGES[id].repeat).map((id) => [id, 1]));

test('everything for sale has a look and a price, and each shelf has a free item', () => {
  assert.deepEqual(Object.keys(PRICES.stones).sort(), Object.keys(STONE_SETS).sort());
  assert.deepEqual(Object.keys(PRICES.backgrounds).sort(), Object.keys(BACKGROUNDS).sort());
  assert.deepEqual(Object.keys(PRICES.sleeves).sort(), Object.keys(SLEEVES).sort());
  assert.deepEqual(Object.keys(AMBIENCE).sort(), Object.keys(BACKGROUNDS).sort(), 'each background has its own sound');
  for (const shelf of Object.values(PRICES)) assert.ok(Object.values(shelf).includes(0));
});

test('a new player has no coins and no rewards waiting', () => {
  const { store, using } = open();
  assert.equal(store.coins, 0);
  assert.equal(store.reward(), 0);
  assert.deepEqual(using, { stones: 'river', backgrounds: 'kampung', sleeves: 'hibiscus' });
});

test('every 3 clears of a Buah earn its own reward, and harder ones pay more', () => {
  const rewards = BUAH.map((_, i) => {
    localStorage[KEY] = JSON.stringify({ claimed });
    const { store } = open();
    store.addClear(i + 1);
    store.addClear(i + 1);
    assert.equal(store.reward(), 0, 'not after 2 clears');
    store.addClear(i + 1);
    return store.reward();
  });
  assert.ok(rewards[0] > 0);
  for (let i = 1; i < rewards.length; i++) assert.ok(rewards[i] > rewards[i - 1]);
});

test('clears of different Buah are not added together', () => {
  localStorage[KEY] = JSON.stringify({ claimed });
  const { store } = open();
  for (const buah of [1, 2, 3]) store.addClear(buah);
  assert.equal(store.reward(), 0);
});

test('low tosses earn a bonus again and again', () => {
  const { goal, coins } = CHALLENGES.low;
  localStorage[KEY] = JSON.stringify({ claimed });
  const { store } = open();
  store.add('low', goal - 1);
  assert.equal(store.reward(), 0);
  store.add('low');
  assert.equal(store.reward(), coins);
  store.add('low', goal);
  assert.equal(store.reward(), coins * 2);
});

test('clearing a Buah for the first time earns its reward once', () => {
  assert.equal(open(readScores(), [2]).store.reward(), CHALLENGES.buah2.coins);
  localStorage[KEY] = JSON.stringify({ claimed: { buah2: 1 } });
  assert.equal(open(readScores(), [2]).store.reward(), 0);
});

test('progress is saved, and old saves keep their coins and clears', () => {
  localStorage[KEY] = JSON.stringify({ coins: 70, claimed: { ...claimed, regular: 1 }, counts: { clears: 5 }, owned: { stones: ['cloth'] }, using: { stones: 'cloth' } });
  const { store, using } = open();
  assert.equal(store.coins, 70);
  assert.equal(using.stones, 'cloth');
  store.addClear(1); // the 6th clear, so the second reward
  assert.equal(store.reward(), CHALLENGES.regular.coins);
  assert.equal(loadJson(KEY).counts.clears, 6);
});

test('the one-time challenges do not pay for the whole store', () => {
  const earned = Object.values(CHALLENGES).filter(({ repeat }) => !repeat).reduce((sum, { coins }) => sum + coins, 0);
  const prices = Object.values(PRICES).flatMap((shelf) => Object.values(shelf)).reduce((a, b) => a + b);
  assert.ok(prices > earned);
});

test('damaged saves and things never bought are ignored', () => {
  localStorage[KEY] = JSON.stringify({ coins: -5, owned: 'x', using: { stones: 'gold' } });
  const { store, using } = open();
  assert.equal(store.coins, 0);
  assert.equal(using.stones, 'river');
  localStorage[KEY] = '{broken';
  assert.equal(open().store.coins, 0);
});

test('the game still works when the browser blocks storage', () => {
  delete globalThis.localStorage;
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('blocked'); } });
  save('speed', 'fast');
  assert.equal(load('speed'), undefined);
  assert.equal(open().store.coins, 0);
  delete globalThis.localStorage;
});

test('a good Timbang score at any speed earns its reward once', () => {
  const { goal, coins } = CHALLENGES.timbang;
  save(KEY, JSON.stringify({ claimed: { ...claimed, timbang: 0 } }));
  const timbang = readTimbang();
  const { store } = open(readScores(), [], timbang);
  timbang.slow = goal - 1;
  timbang.fast = 1;
  assert.equal(store.reward(), 0, 'scores of different speeds are not added together');
  timbang.normal = goal * 3;
  assert.equal(store.reward(), coins);
  save(KEY, JSON.stringify({ claimed }));
  assert.equal(open(readScores(), [], timbang).store.reward(), 0, 'already collected');
});
