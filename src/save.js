// Things remembered between visits. Some browsers block storage; the game then just forgets.
export const load = (key) => { try { return localStorage[key]; } catch { /* storage blocked */ } };
export const save = (key, value) => { try { localStorage[key] = value; } catch { /* storage blocked */ } };
export const loadJson = (key) => { try { return JSON.parse(load(key)); } catch { /* nothing saved yet, or damaged */ } };
// Asks the browser not to clear all this when the player stays away or the phone is full. It may say no.
// Only once per visit, and after a win, as Firefox shows the player a question.
let asked = false;
export async function keepSaved() {
  if (asked) return;
  asked = true;
  try { if (!(await navigator.storage.persisted())) await navigator.storage.persist(); } catch { /* not possible here */ }
}
// A saved number that is safe to use, whatever was in storage.
export const count = (value) => (Number.isInteger(value) ? Math.max(0, value) : 0);
