import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MATCH_GOAL, TIMBANG } from '../src/config.js';
import { createMatch } from '../src/match.js';

function open() {
  const game = {};
  const ends = [];
  const match = createMatch({ game, endRound: (won) => ends.push(won) });
  match.start();
  const play = (won) => { match.finish(won, ''); match.next(); };
  return { game, match, ends, play };
}

test('a miss passes the phone, and the same Buah waits for the next turn', () => {
  const { game, play } = open();
  play(true);
  assert.deepEqual([game.match.turn, game.buah], [0, 2], 'a win plays on');
  play(false);
  assert.deepEqual([game.match.turn, game.buah], [1, 1], 'the other player starts at Buah 1');
  play(false);
  assert.deepEqual([game.match.turn, game.buah], [0, 2], 'and the first is back where they were');
});

test('Timbang comes after Buah 4, and its points add up over turns', () => {
  const { game, match, ends, play } = open();
  for (let i = 0; i < 4; i++) play(true);
  assert.equal(game.buah, TIMBANG);
  assert.equal(match.score(MATCH_GOAL - 1), false);
  play(false);
  assert.equal(game.buah, 1);
  play(false);
  assert.equal(game.buah, TIMBANG, 'stays in Timbang');
  assert.equal(match.score(1), true);
  assert.equal(ends.at(-1), true);
  match.next();
  assert.deepEqual(game.match.players, [{ buah: 1, points: 0 }, { buah: 1, points: 0 }], 'then a new match');
  assert.equal(game.match.turn, 0);
});

test('the result card shows who just played until the next turn', () => {
  const { game, match } = open();
  match.finish(false, '');
  assert.equal(game.match.turn, 0);
  match.next();
  assert.equal(game.match.turn, 1);
});
