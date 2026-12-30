// Things remembered between visits. Some browsers block storage; the game then just forgets.
export const load = (key) => { try { return localStorage[key]; } catch { /* storage blocked */ } };
export const save = (key, value) => { try { localStorage[key] = value; } catch { /* storage blocked */ } };
export const loadJson = (key) => { try { return JSON.parse(load(key)); } catch { /* nothing saved yet, or damaged */ } };
// A saved number that is safe to use, whatever was in storage.
export const count = (value) => (Number.isInteger(value) ? Math.max(0, value) : 0);
