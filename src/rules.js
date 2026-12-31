import { LATE_GRACE, LOW_TOSS, SPEEDS, TIMBANG, TIMBANG_CATCH } from './config.js';
import { count } from './save.js';

// The rules that need no screen, so `npm test` can check them.
export const SPEED_NAMES = Object.keys(SPEEDS); // slowest first
export const slowest = (a, b) => SPEED_NAMES[Math.min(SPEED_NAMES.indexOf(a), SPEED_NAMES.indexOf(b))];

// Low tosses leave less time to pick up, so their stones count for a bonus.
export const isLow = (height) => height <= LOW_TOSS;

// toss: { t: seconds in the air so far, end: when it lands, catchWindow }
export function inWindow({ t, end, catchWindow }) {
  const left = end - t;
  return left <= catchWindow && left >= -LATE_GRACE;
}

// What a catch leads to. got and wanted: stones for this toss. collected: stones for the whole round.
export function catchResult({ got, wanted, collected }) {
  if (!got) return 'none';
  if (got < wanted) return 'few';
  return collected === 4 ? 'won' : 'next';
}

// Timbang: how many stones a tap catches. The nearer to the landing, the more. held: stones in the air.
export function timbangCatch({ t, end, catchWindow }, held) {
  const off = Math.abs(end - t) / catchWindow;
  const missed = TIMBANG_CATCH.findIndex((part) => off <= part);
  return missed < 0 ? 0 : Math.min(TIMBANG_CATCH.length - missed, held);
}
// The best Timbang score for each speed: { slow: 12, ... }
export const readTimbang = (saved) => Object.fromEntries(SPEED_NAMES.map((name) => [name, count(saved?.[name])]));

// Scores for each speed: { slow: { tries, clears, streak, best }, ... }
export function readScores(saved) {
  return Object.fromEntries(SPEED_NAMES.map((name) => [
    name,
    Object.fromEntries(['tries', 'clears', 'streak', 'best'].map((key) => [key, count(saved?.[name]?.[key])])),
  ]));
}
// Adds a finished round to the score of its speed. Returns true for a new best streak.
export function addRound(score, won) {
  score.tries++;
  if (won) score.clears++;
  score.streak = won ? score.streak + 1 : 0;
  if (score.streak <= score.best) return false;
  score.best = score.streak;
  return true;
}

// The highest Buah that can be played. Clearing the last one opens Timbang.
// Wins saved before there were levels were all on Buah 1.
export function readUnlocked(saved, scores) {
  const wonBefore = SPEED_NAMES.some((name) => scores[name].clears);
  return Math.min(Math.max(count(Number(saved)), wonBefore ? 2 : 1), TIMBANG);
}
