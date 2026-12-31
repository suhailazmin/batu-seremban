import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BUAH, LATE_GRACE, LOW_TOSS, PRACTICE_GREEN, SPEEDS, TIMBANG, TOSS_MAX, TOSS_MIN } from '../src/config.js';
import { addRound, beatLink, beats, catchResult, inWindow, isLow, practiceTime, readBeat, readScores, readTimbang, readUnlocked, slowest, tapTiming, timbangCatch, timbangWindow, withRound } from '../src/rules.js';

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
  assert.equal(readUnlocked('99', fresh), TIMBANG);
  assert.equal(readUnlocked('5', fresh), TIMBANG, 'clearing Buah 4 opens Timbang, for old saves too');
  assert.equal(readUnlocked(undefined, readScores({ slow: { clears: 1 } })), 2, 'wins from before there were levels');
});

test('Timbang catches more stones the nearer the tap is to the landing', () => {
  for (const { catchWindow } of Object.values(SPEEDS)) {
    const at = (left) => timbangCatch({ t: 2 - left, end: 2, catchWindow }, 5);
    assert.equal(at(0), 5);
    assert.equal(at(catchWindow * 0.99), 1, 'as soon as the ring is green');
    const early = Array.from({ length: 100 }, (_, i) => at((catchWindow * i) / 101));
    assert.deepEqual([...new Set(early)], [5, 4, 3, 2, 1]);
    assert.ok(at(-LATE_GRACE * 0.99) >= 1, 'a little late still catches something');
  }
});

test('a tap that drops stones is called early or late', () => {
  for (const { catchWindow } of Object.values(SPEEDS)) {
    const toss = { end: 2, catchWindow: timbangWindow(catchWindow, 500) };
    assert.equal(tapTiming({ ...toss, t: 2 - toss.catchWindow * 0.9 }), 'early');
    assert.equal(tapTiming({ ...toss, t: 2 + LATE_GRACE * 0.9 }), 'late');
  }
});

test('Timbang never catches more than was tossed, and few stones are easier to catch', () => {
  const toss = { t: 1.8, end: 2, catchWindow: 0.4 };
  assert.equal(timbangCatch({ ...toss, t: 2 }, 3), 3);
  assert.equal(timbangCatch(toss, 5), 3);
  assert.equal(timbangCatch(toss, 2), 2);
});

test('Timbang leaves less time to catch after each full turn, but stays fair', () => {
  for (const { catchWindow } of Object.values(SPEEDS)) {
    const at = (turns) => timbangWindow(catchWindow, turns);
    assert.equal(at(0), catchWindow, 'the first turn is as always');
    for (let turns = 1; turns <= 10; turns++) assert.ok(at(turns) < at(turns - 1));
    assert.equal(at(500), at(50), 'it stops getting harder');
    // A tap within 3 screen frames of the perfect moment, early or late, still catches all five at the hardest.
    const hardest = { end: 2, catchWindow: at(500) };
    for (const off of [-1.5 / 60, 1.5 / 60]) assert.equal(timbangCatch({ ...hardest, t: 2 + off }, 5), 5);
  }
});

test('saved Timbang scores are read safely', () => {
  assert.deepEqual(readTimbang(), { slow: 0, normal: 0, fast: 0 });
  assert.deepEqual(readTimbang({ slow: 12, normal: -3, fast: 'x', other: 4 }), { slow: 12, normal: 0, fast: 0 });
});

test('a Timbang round can be saved before it ends, without changing the scores in use', () => {
  const best = { slow: 5, normal: 3, fast: 0 };
  assert.deepEqual(withRound(best, 'slow', 9), { slow: 9, normal: 3, fast: 0 });
  assert.deepEqual(withRound(best, 'slow', 4), best, 'a worse round never lowers a best');
  assert.equal(best.slow, 5, 'the end of the round still sees a new best');
});

test('a practice toss waits for the player, so it cannot be lost', () => {
  for (const { catchWindow } of Object.values(SPEEDS)) {
    const toss = { t: 0, end: 2, catchWindow };
    const run = (seconds, ready) => { for (let i = 0; i < seconds * 60; i++) toss.t = practiceTime(toss, 1 / 60, ready); };
    run(60, false);
    assert.equal(toss.t, 1, 'waits at the top until the stone is picked up');
    run(1 - catchWindow + 0.05, true);
    assert.ok(inWindow(toss));
    run(PRACTICE_GREEN - 0.2, true);
    assert.ok(toss.t < toss.end, 'comes down slowly while the ring is green');
    run(60, true);
    assert.equal(toss.t, toss.end);
    assert.ok(inWindow(toss), 'and can still be caught');
  }
});

test('a link to beat a score carries its speed and points', () => {
  for (const speed of Object.keys(SPEEDS)) {
    const { search } = new URL(beatLink('https://example.com/game/', speed, 14));
    assert.deepEqual(readBeat(search), { speed, points: 14 });
  }
  assert.deepEqual(readBeat('?from=chat&beat=fast-3'), { speed: 'fast', points: 3 }, 'chat apps may add their own parts');
});

test('broken or silly links are ignored', () => {
  for (const search of ['', '?beat', '?beat=', '?beat=slow', '?beat=slow-0', '?beat=slow--5', '?beat=slow-1.5', '?beat=slow-99999', '?beat=warp-5', '?beat=constructor-5', '?beat=slow-<b>']) {
    assert.equal(readBeat(search), null, search);
  }
});

test('a score is beaten only with more points, at the same speed or faster', () => {
  const rival = { speed: 'normal', points: 14 };
  assert.equal(beats(rival, 'normal', 14), false, 'a draw is not enough');
  assert.equal(beats(rival, 'normal', 15), true);
  assert.equal(beats(rival, 'fast', 15), true);
  assert.equal(beats(rival, 'slow', 50), false);
});
