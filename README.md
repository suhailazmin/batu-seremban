# Batu Seremban

A 3D browser game of **Batu Seremban**, the Malaysian version of five stones. Toss a stone, grab the others from the mat, and catch it before it lands.

**[Play it here](https://suhailazmin.github.io/batu-seremban/)**, on a phone or a computer, in English or Bahasa Melayu. There is nothing to install.

After the first visit it also works without internet. To keep it on your phone like an app, tap the arrow button at the top of the start screen, or use your browser's menu (on an iPhone: Share, then **Add to Home Screen**). On an iPhone the installed game starts fresh, so add it before you collect too many coins.

[![Five stones on a woven mat, with a hand ready to catch](public/preview.jpg)](https://suhailazmin.github.io/batu-seremban/)

## How to play

1. Swipe up to scatter the five stones.
2. Tap one to be your tossing stone.
3. Swipe up to toss it. A faster swipe goes higher and gives you more time.
4. While it is in the air, tap the stones you need, or slide a finger over them.
5. Tap again to catch when the ring turns green.

Your very first toss is practice: the stone waits for you, so you can't lose it.

You lose the round if you miss the catch, pick up too few stones, or touch one you don't need.

| Level | Pick up |
| --- | --- |
| Buah 1 | One stone at a time |
| Buah 2 | Two at a time |
| Buah 3 | One, then three |
| Buah 4 | All four at once |
| Timbang | The finale: toss all five for points |

In **Timbang**, toss all five stones and catch them on the back of your hand, then toss those again and catch every one in your palm. Tap when the ring shrinks onto the gold one: the closer you are, the more you catch. Each stone is a point, and you keep going until you miss. Each turn leaves a little less time to catch. Share your score, and the link challenges your friend to beat it, even if they have never played.

**Two players** can share one phone. Choose **2 players** on the start screen and take turns: a miss passes the phone. Clear Buah 1 to 4, then collect points in Timbang. The first to 10 wins.

Want more risk? A gentle swipe makes a low toss, with less time to pick up. Stones you catch with low tosses count toward a coin bonus.

Clearing a level unlocks the next. There are three toss speeds, and challenges that earn coins for new stone sets, backgrounds and sleeves. These only change how the game looks, never how it plays.

## How it works

Built with [Three.js](https://threejs.org/), [Rapier](https://rapier.rs/) physics and [Vite](https://vite.dev/), in plain JavaScript.

- **Throws are worked out before you see them.** The game simulates the whole scatter at once and records every frame. If stones land out of reach or on top of each other, it throws again, up to 40 times, then plays back the good one. The physics stays real, and the layout stays fair.
- **The toss is a formula, not a simulation.** That keeps the timing of each catch exact.
- **Everything is made in code.** The hand, stones, woven mat, backgrounds and sounds are all generated in the browser. The only image file is the preview picture above.
- **One set of controls.** Touch and mouse share the same code, and the camera moves back until the play area fits any screen shape.

## Run it yourself

You need [Node.js](https://nodejs.org/) (the live site is built with version 24).

```sh
npm install
npm run dev
```

`npm test` checks the rules, saved scores and scatter. `npm run build` makes the production version in `dist/`, and `npm run preview` serves it.

## Where things are

| File | What it does |
| --- | --- |
| `src/main.js` | Game state, input and the frame loop |
| `src/timbang.js` | Timbang, the finale |
| `src/match.js` | Two players on one phone |
| `src/rules.js` | The rules and scores, checked by the tests in `test/` |
| `src/config.js` | Every number that tunes how the game feels |
| `src/physics.js` | The scatter simulation and the fairness check |
| `src/scene.js`, `src/hand.js` | Camera, lights, stones and the hand |
| `src/looks.js`, `src/store.js` | Stone sets, backgrounds, sleeves, coins and challenges |
| `src/text.js` | Every word in the game, in English and Bahasa Melayu |
| `src/sw.js`, `src/install.js` | Saves the game for playing offline, and adds it to the home screen |
| `src/sound.js`, `src/ambience.js`, `src/save.js` | Sound effects, background sounds, vibration and saved progress |
