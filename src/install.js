import { keepSaved } from './save.js';

// The button that puts the game on the home screen. It shows only where that works, and never in the installed game.
const $ = (id) => document.getElementById(id);

export function createInstall() {
  const button = $('install');
  const steps = $('home');
  let ask; // the browser's own question. Chrome, Edge and Samsung Internet offer one
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // wait for the button
    ask = e;
    button.hidden = false;
  });
  addEventListener('appinstalled', () => {
    button.hidden = true;
    keepSaved(); // browsers say yes more easily now
  });
  // iPhones and iPads have no such question, so the button shows the steps. `standalone` is their own name for an installed page.
  if (navigator.standalone === false && navigator.maxTouchPoints > 1) button.hidden = false;

  button.addEventListener('click', () => {
    if (!ask) return steps.showModal();
    ask.prompt().catch(() => { /* already asked */ });
    ask = null; // it works only once. The browser sends a new one if the player may be asked again
    button.hidden = true;
  });
  $('home-close').addEventListener('click', () => steps.close());
  steps.addEventListener('click', (e) => { if (e.target === steps) steps.close(); }); // a tap outside
}
