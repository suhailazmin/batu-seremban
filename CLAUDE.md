# Batu Seremban

A 3D browser game of Batu Seremban (Malaysian five stones), built with Three.js, Rapier physics and Vite.
It is a portfolio piece and a game to share with friends. **Phones come first**; desktop should also work.

Built so far: **Buah 1 to 4** (pick up the 4 floor stones 1 at a time, 2 at a time, 1 then 3, all 4 at once) and **Timbang**, the finale, a match for two players on one phone, plus a store for stone sets, backgrounds and sleeves. What comes next is not decided,
so don't start new levels or features unprompted.

## Commands

- `npm run dev`: dev server, and the only mode with `window.__game`
- `npm run build`: production build into `dist/` (git-ignored)
- `npm test`: automatic tests in `test/`, run by Node's own test tool
- `npm run preview`: serves the last build; add `-- --host` to open it from a phone on the same network

## Rules as implemented

- Choose one of the 5 scattered stones as the tossing stone. Each toss: grab as many floor stones as the Buah needs, then catch.
- Losing: missing the catch, catching with too few stones, or touching more stones than the toss needs.
- Clearing a Buah unlocks the next. Any unlocked Buah can be chosen before the scatter; a miss retries the same one.
- Clearing Buah 4 unlocks Timbang. All 5 stones are tossed and caught on the back of the hand, then those are tossed again and must all be caught in the palm.
  Each stone is a point, and the round goes on until a miss. The nearer the tap is to the landing, the more stones are caught (`TIMBANG_CATCH`).
  Dropping any on the second catch ends the round, as in competition rules; points from earlier turns stay.
- When stones are dropped in Timbang, the message says if the tap was early or late (`tapTiming`).
- Timbang gets harder: each full turn leaves less time to catch, down to half (`TIMBANG_SHRINK`, `TIMBANG_SMALLEST`). It counts turns, not points, and the speed of the stones stays the same.
  Best scores and links from before this rule were kept, though they were a little easier to get.
- The first Buah 1 toss ever is practice too (`game.practice`): the stone waits at the top until another is picked up, then at the landing for the tap. Touching a second stone is not a foul.
  It counts for nothing: the stone goes back to the floor, and the real round starts from there with the same scatter. Players with saved tries skip it.
- Timbang keeps its own best score per speed, saved after every turn so closing the page loses nothing. It does not touch the Buah scores, streaks or challenges, and has one coin challenge of its own.
- The first Timbang turn ever is practice (`game.guide`): the stones slow down and wait for the tap, so it cannot be lost, and it gives no points.
- Sharing a Timbang score makes a link with `?beat=slow-14`. Opening it starts Timbang at that speed with a score to beat, and unlocks Timbang for good
  (but not Buah 2 to 4). It must be beaten at the same speed or a faster one. There is no server, so a link can be faked.
- **Two players** (`game.match`, not null): each clears Buah 1 to 4, then collects Timbang points over as many turns as needed. A miss passes the phone, and the player goes on later from the Buah they had reached.
  The first to `MATCH_GOAL` points wins at once. Player 1 always starts, and the speed cannot change during a match. There are no practice tosses, coins or low toss bonus.
  A match never touches saved scores, coins or unlocked Buah. It is not saved: closing the page ends it. `#back` needs two taps, and ends the whole match.
- The order of picking up is in `BUAH` in `src/config.js`, and follows Malaysian competition rules (Buah 3 is one, then three).
- A soft swipe makes a low toss (`LOW_TOSS`). Stones caught with one count for a repeating bonus challenge.
- Stones are picked up by tapping them in turn or sliding a finger over them.
- Tapping to catch too early is not a loss; it only freezes the hand briefly.
- Scores and streaks are saved per speed, all Buah together. A round counts for the slowest speed used in it.
- `#back` leaves a round, only between tosses (`choose` and `aim`). A Buah left this way counts for nothing, not even a try. Leaving Timbang ends the round, so points already caught still count.
- Coins come only from challenges and buy only looks. Nothing in the store may change how the game plays.
- Traditional rules and variations differ. Ask before changing or adding a rule.

## How the code fits together

- `src/main.js`: game state, input, HUD and the frame loop
- `src/timbang.js`: everything only Timbang does: its rounds, practice turn, best scores, links to beat a friend, and its part of the HUD
- `src/match.js`: two players taking turns: whose turn it is, how far each is, and who wins
- `src/rules.js`: the rules and saved scores that need no screen, so tests can check them
- `src/config.js`: tuning numbers
- `src/physics.js`: Rapier simulation, and the check that a scatter is fair
- `src/scene.js`: renderer, lights, floor, stones, store pictures, and a camera that backs up until the play area fits
- `src/looks.js`: every stone set, background and sleeve the store sells, drawn in code
- `src/store.js`: coins, challenges and the store window
- `src/text.js`: every word the player sees, in English and Bahasa Melayu, and which language is in use
- `src/save.js`: reading and writing browser storage safely, and asking the browser to keep it (`keepSaved`, after a win)
- `src/install.js`: the button on the start board that adds the game to the home screen, only where that works
- `src/hand.js`: the hand (one skin wrapped around tubes at load, with bones inside), the sleeve, finger curl, and the palm slots where held stones sit. Building it must stay quick on slow phones
- `src/sound.js`: sound effects and phone vibration
- `src/ambience.js`: the quiet looping sound of each background
- `src/sw.js`: saves the game for playing offline. It runs apart from the game, and only in the published build
- `index.html`, `src/style.css`: HUD markup and styling. The logo is drawn as SVG at the top of `index.html` (`#logo`, and `#flower` alone)

**Phases** (`game.phase`): `loading → scatter → scattering → choose → aim → air`, then back to `aim`
after each good catch, ending in `won` or `lost`. "Play again" returns to `scatter`. Input handlers check
the phase, so a new phase needs its input and its `PROMPTS` text handled too.

During a match, `body[data-phase]` is `ready` instead of `scatter`, so the start board stays away between turns. `game.phase` is still `scatter`.

Timbang is `game.buah === TIMBANG`. `main.js` runs the toss and the taps for every level, and asks `timbang` (from `createTimbang()`) where Timbang differs.
Timbang keeps its part of the state in `game` too: `back`, `points`, `rival`, `beaten` and `guide`. It skips the scatter and goes `scatter → air → aim → air → aim`, with `game.back` true while the back of the hand
is up. It ends with a miss or by leaving, so `won` means a new best score. `toss.flying` lists every stone in the air, just one for a Buah.

**Stone state** (`stone.where`): `hand`, `floor`, `air` or `replay`. It decides what moves the stone each frame.

**Physics is simulated up front, then replayed.** `simulate()` runs a whole throw at once and records every
frame plus the times of impact sounds; `updateReplay()` plays it back. This lets `scatter()` re-roll up to
40 times until no stone is out of bounds or stacked, before the player sees anything. That is slow on phones, so
`createThrows()` prepares a fair throw for each of 5 strengths, a few milliseconds per frame while the game is calm. `drop()` uses the same
path for a missed stone. The toss itself is a plain formula in `updateToss()`, not Rapier, so catch timing is exact.

**Physics loads separately.** It is most of the download, so `main.js` shows the scene first and starts the round once
`physicsReady` finishes. In the published build only, `vite.config.js` swaps Rapier's packed WebAssembly for the real file,
which is smaller. After updating Rapier, check the game with `npm run preview` too, not just the dev server.

## Conventions

- Gameplay "feel" numbers go in `src/config.js`, not in the other files. Looks (colours, finger poses, sounds)
  and simulation limits stay next to the code that uses them.
- Prices and challenge rewards go in `src/config.js`. A new store item needs a look in `src/looks.js`, a price under the same id, and a name in `src/text.js`. A new background also needs a sound in `src/ambience.js`, with nothing in it like the "time to catch" ding.
- Words go in `src/text.js`, always in both languages; other files use `words.something`. Fixed words in `index.html` carry `data-text` or `data-label` (the English there only shows until the script runs), and must come first inside their element. Malay is often longer, so check a 320px wide screen. The only words outside it are the "did not load" messages in `index.html`.
- The language follows the phone until the player uses `#language`, which shows only on the start board.
- Sounds and textures are generated in code. The only asset files are in `public/`: `preview.jpg`, the picture chat apps show for a shared link, and the home screen icons `apple-touch-icon.png` (180px, iPhones) and `icon-512.png` (Android and computers), with no see-through parts. Keep it that way, and redo all three if the logo changes.
- A toss copies its speed settings when it starts, so changing speed mid-air only affects the next toss.
- Controls look like a carved congkak board (`.board`, `.groove`) with stones in its holes. The start board has the Buah and speed choices; during a round only `#speed-now` changes the speed, and the store is hidden.
- Input uses pointer events, so touch and mouse share one path. Don't add separate handlers. Every finger is followed on its own in `presses`, so two thumbs work.
- Leaving the page mid-toss sets `game.resume`. While it is above 0, `update()` only counts down and touches do nothing.

**Playing offline.** `vite.config.js` publishes `src/sw.js` with the list of built files, so new files are saved without extra work. Players online
always get the newest page; the saved one opens only when there is no internet or it is very slow. A new version is saved next to the old one, which goes
once no page uses it. Take care here: a mistake can leave players stuck on an old version. `public/manifest.webmanifest` lets phones install the game.
iPhones have no install question, so `#install` shows the steps there (`#home`). An installed game on an iPhone has its own storage, apart from Safari: scores and coins do not move to it, and the steps say so.

## Testing

`npm test` covers the rules, turns of two players, saved data and keeping it, coins, fair scatters, offline saving and that both languages have every word. Add a test when one of those changes.
For offline play, also try the build with `npm run preview`: open it once, stop the server, reload.
The tests do not cover input, timing on screen or looks. For those, run `npm run dev` and use `window.__game` in the browser console:

- `__game.game.paused = true` stops the clock; `__game.step(seconds)` then advances it by hand
- `game` holds live state (`phase`, `collected`, `toss`, ...); `stones` holds each stone's `mesh` and `where`
- `toScreen(position)` turns a 3D position into screen pixels, to know where to tap
- `scatter(stones.map((s) => s.hull), power)` runs a throw without playing it; `bad: 0` in the result means a fair layout

Check every gameplay change with **both touch and mouse**: a full win, a missed catch, and a too-early tap.
Check touch with two thumbs too: one resting while the other taps.
Use a phone-sized portrait screen as well as a desktop one.

## Deployment

Every push to `main` publishes to https://suhailazmin.github.io/batu-seremban/ through
`.github/workflows/deploy.yml`. There is no staging. **Ask before every push.**
Keep `base: './'` in `vite.config.js`; the site lives in a subfolder and absolute paths would break it.

## Working rules

- Ask before adding a dependency.
- Keep changes small and focused.
- Run `npm test` and `npm run build` before saying a task is done.
- Don't commit or push unless asked.
