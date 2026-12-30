import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AREA, STONE_R } from '../src/config.js';
import { createThrows, drop, initPhysics, layoutProblems, scatter } from '../src/physics.js';
import { createStone } from '../src/scene.js';

await initPhysics();
const hulls = [0, 1, 2, 3, 4].map((i) => createStone(i).hull);
const landed = (sim) => sim.frames.at(-1).map((stone) => stone.p);

test('stones out of reach or on top of each other are unfair', () => {
  const fair = [{ x: -1, z: 0 }, { x: 1, z: 0 }];
  assert.equal(layoutProblems(fair), 0);
  assert.equal(layoutProblems([...fair, { x: AREA.x + 0.1, z: 0 }]), 1);
  assert.equal(layoutProblems([...fair, { x: 1 + STONE_R, z: 0 }]), 1);
});

test('soft, middle and hard scatters all land fairly', () => {
  for (const power of [0, 0.5, 1]) {
    for (let i = 0; i < 5; i++) assert.equal(layoutProblems(landed(scatter(hulls, power))), 0);
  }
});

test('a throw is the same kind of result whether it was prepared or not', () => {
  const throws = createThrows(hulls);
  const early = throws.take(1); // nothing prepared yet
  for (let i = 0; i < 5000; i++) throws.prepare();
  for (const sim of [early, ...[0, 0.3, 0.5, 0.8, 1].map((power) => throws.take(power))]) {
    assert.equal(sim.bad, 0);
    assert.equal(layoutProblems(landed(sim)), 0);
    assert.ok(sim.frames.length > 20);
  }
});

test('a prepared throw is used only once', () => {
  const throws = createThrows(hulls);
  assert.notDeepEqual(landed(throws.take(0.5)), landed(throws.take(0.5)));
});

test('a throw taken half way through preparing is still fair', () => {
  const throws = createThrows(hulls);
  throws.prepare();
  assert.equal(throws.take(0).bad, 0);
});

test('a missed stone ends up on the floor', () => {
  const sim = drop([{ hull: hulls[0], pos: { x: 0, y: 1, z: 2 }, quat: { x: 0, y: 0, z: 0, w: 1 }, vel: { x: 0, y: -3, z: -1 }, spin: { x: 0, y: 0, z: 0 } }]);
  const [stone] = landed(sim);
  assert.ok(stone.y > 0 && stone.y < STONE_R * 1.5);
});
