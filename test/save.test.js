import assert from 'node:assert/strict';
import { test } from 'node:test';

// A new copy each time, as the game asks only once per visit.
let copy = 0;
async function ask(storage) {
  Object.defineProperty(navigator, 'storage', { value: storage, configurable: true });
  const { keepSaved } = await import(`../src/save.js?${copy++}`);
  await keepSaved();
  await keepSaved();
}

test('asks the browser to keep the saved scores, once per visit', async () => {
  let asked = 0;
  await ask({ persisted: async () => false, persist: async () => { asked++; return false; } });
  assert.equal(asked, 1);
});

test('does not ask when the scores are kept already', async () => {
  await ask({ persisted: async () => true, persist: () => assert.fail('asked again') });
});

test('the game carries on where asking is not possible', async () => {
  await ask(undefined);
  await ask({ persisted: () => { throw new Error('blocked'); } });
});
