import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BUAH, LATE_GRACE, LOW_TOSS, TOSS_MAX, TOSS_MIN } from '../src/config.js';
import { addRound, catchResult, inWindow, isLow, readScores, readUnlocked, slowest } from '../src/rules.js';

test('every Buah picks up all 4 floor stones', () => {
  for (const tosses of BUAH) assert.equal(tosses.reduce((a, b) => a + b), 4);
});

test('a full round of each Buah ends in a win, and not before the last toss', () => {
  for (const tosses of BUAH) {
    let collected = 0;
    const results = tosses.map((wanted) => catchResult({ got: wanted, wanted, collected: (collected += wanted) }));
    assert.deepEqual(results, tosses.map((_, i) => (i === tosses.length - 1 ? 'won' : 'next')));
  }
});

test('catching with no stone or too few stones is not a good catch', () => {
  assert.equal(catchResult({ got: 0, wanted: 1, collected: 0 }), 'none');
  assert.equal(catchResult({ got: 2, wanted: 3, collected: 3 }), 'few');
});

test('a catch counts only near the landing', () => {
  const at = (left) => inWindow({ t: 2 - left, end: 2, catchWindow: 0.3 });
  assert.equal(at(0.31), false, 'too early');
  assert.equal(at(0.29), true);
  assert.equal(at(-LATE_GRACE + 0.01), true, 'a little late is fine');
  assert.equal(at(-LATE_GRACE - 0.01), false, 'too late');
});

test('only soft tosses are low', () => {
  assert.equal(isLow(TOSS_MIN), true);
  assert.equal(isLow(LOW_TOSS + 0.01), false);
  assert.equal(isLow(TOSS_MAX), false);
});

test('a round counts for the slowest speed used', () => {
  assert.equal(slowest('fast', 'slow'), 'slow');
  assert.equal(slowest('normal', 'fast'), 'normal');
  assert.equal(slowest('fast', 'fast'), 'fast');
});

test('streaks grow with wins, and a loss keeps the best one', () => {
  const { slow } = readScores();
  assert.equal(addRound(slow, true), true);
  assert.equal(addRound(slow, true), true);
  assert.equal(addRound(slow, false), false);
  assert.equal(addRound(slow, true), false);
  assert.deepEqual(slow, { tries: 4, clears: 3, streak: 1, best: 2 });
});

test('damaged saved scores become zero, and good ones are kept', () => {
  const scores = readScores({ slow: { tries: 5, clears: -2, streak: 'x', best: 1.5 }, fast: null });
  assert.deepEqual(scores.slow, { tries: 5, clears: 0, streak: 0, best: 0 });
  assert.deepEqual(scores.fast, { tries: 0, clears: 0, streak: 0, best: 0 });
  assert.deepEqual(readScores('nonsense'), readScores());
});

test('unlocked Buah are read safely', () => {
  const fresh = readScores();
  assert.equal(readUnlocked(undefined, fresh), 1);
  assert.equal(readUnlocked('3', fresh), 3);
  assert.equal(readUnlocked('nonsense', fresh), 1);
  assert.equal(readUnlocked('99', fresh), BUAH.length + 1);
  assert.equal(readUnlocked(undefined, readScores({ slow: { clears: 1 } })), 2, 'wins from before there were levels');
});
