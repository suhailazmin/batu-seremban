import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { CHALLENGES, PRICES, SPEEDS } from '../src/config.js';
import { LANGUAGES, pickLanguage } from '../src/text.js';

const shape = (value) => {
  if (Array.isArray(value)) return value.map(shape);
  if (typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map((key) => [key, shape(value[key])]));
  return typeof value === 'function' ? `needs ${value.length}` : typeof value;
};

test('every language has the same words', () => {
  for (const words of Object.values(LANGUAGES)) assert.deepEqual(shape(words), shape(LANGUAGES.en));
});

test('everything in the store, every challenge and every speed has a name in each language', () => {
  for (const words of Object.values(LANGUAGES)) {
    assert.deepEqual(Object.keys(words.items), Object.keys(PRICES));
    for (const shelf of Object.keys(PRICES)) assert.deepEqual(Object.keys(words.items[shelf]).sort(), Object.keys(PRICES[shelf]).sort());
    assert.deepEqual(Object.keys(words.challenges).sort(), Object.keys(CHALLENGES).sort());
    assert.deepEqual(Object.keys(words.speeds), Object.keys(SPEEDS));
  }
});

test('every fixed word in the page is in the word list', () => {
  const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const used = [...page.matchAll(/data-(?:text|label)="(\w+)"/g)].map(([, key]) => key);
  assert.ok(used.length);
  for (const key of used) assert.equal(typeof LANGUAGES.en[key], 'string', key);
});

test('the player\'s choice comes first, then the language of the phone, then English', () => {
  assert.equal(pickLanguage('en', 'ms-MY'), 'en');
  assert.equal(pickLanguage('ms', 'en-GB'), 'ms');
  assert.equal(pickLanguage(undefined, 'ms-MY'), 'ms');
  assert.equal(pickLanguage(undefined, 'en-MY'), 'en');
  assert.equal(pickLanguage('xx', undefined), 'en');
});
