import { LATE_GRACE, LOW_TOSS, PRACTICE_GREEN, SPEEDS, TIMBANG, TIMBANG_CATCH, TIMBANG_SHRINK, TIMBANG_SMALLEST } from './config.js';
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

// Practice: how far the toss is after dt more seconds. It slows down while the ring is green, and waits at the landing.
// ready: every stone is picked up. Until then the toss waits at its highest point.
export function practiceTime(toss, dt, ready) {
  const { t, end, catchWindow } = toss;
  return Math.min(t + dt * (inWindow(toss) ? catchWindow / PRACTICE_GREEN : 1), ready ? end : end / 2);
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
// Which way a tap was off, as its name in words.tapped.
export const tapTiming = ({ t, end }) => (t < end ? 'early' : 'late');
// Timbang gets harder: less time to catch after each full turn, down to a fair smallest.
export const timbangWindow = (catchWindow, turns) => catchWindow * Math.max(1 - TIMBANG_SHRINK * turns, TIMBANG_SMALLEST);
// The best Timbang score for each speed: { slow: 12, ... }
export const readTimbang = (saved) => Object.fromEntries(SPEED_NAMES.map((name) => [name, count(saved?.[name])]));

// The best scores with a round added, whether it has ended or not.
export const withRound = (best, speed, points) => ({ ...best, [speed]: Math.max(best[speed], points) });

// "Beat my score" links: the game's address with ?beat=slow-14 at the end.
export const beatLink = (url, speed, points) => `${url}?beat=${speed}-${points}`;
// Anyone can edit a link, so anything that is not a speed and a sensible score is ignored.
export function readBeat(search) {
  const [, speed, points] = new URLSearchParams(search).get('beat')?.match(/^([a-z]+)-([1-9]\d{0,3})$/) ?? [];
  return SPEED_NAMES.includes(speed) ? { speed, points: Number(points) } : null;
}
// rival: { speed, points } from a link. A slower round does not count.
export const beats = (rival, speed, points) => points > rival.points && slowest(speed, rival.speed) === rival.speed;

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
