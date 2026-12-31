import * as THREE from 'three';
import * as C from './config.js';
import { beatLink, beats, inWindow, practiceTime, readBeat, readTimbang, tapTiming, timbangCatch, withRound } from './rules.js';
import { load, loadJson, save } from './save.js';
import { buzz, cheer, clack } from './sound.js';
import { words } from './text.js';

// Timbang, the finale. All five stones go up and land on the back of the hand, then those go up again and must all land in the palm.
const BEST_KEY = 'batu-seremban-timbang';
const OPEN_KEY = 'batu-seremban-timbang-open';
const isPerfect = (toss) => timbangCatch(toss, 5) === 5;

// game: the live state from main.js; Timbang adds its own part to it. match: two players, from match.js. home: where the hand waits.
// say, setPhase, endRound and dropToss: the functions of main.js with those names.
export function createTimbang({ game, match, stones, hand, home, scene, say, setPhase, endRound, dropToss }) {
  const best = readTimbang(loadJson(BEST_KEY)); // for each speed
  // A friend's score to beat, from a shared link. It opens Timbang for good, even for a new player.
  const rival = readBeat(location.search);
  if (rival) save(OPEN_KEY, 'yes');
  Object.assign(game, {
    back: false, // the back of the hand is up
    points: 0, // caught so far this round
    rival, // { speed, points } to beat, until it is beaten
    beaten: false, // the round that just ended beat it
    guide: load('knowsTimbang') !== 'yes' && !Object.values(best).some(Boolean), // the first turn is for practice
  });
  // A match of two players has no practice turn, no friend to beat and no best score.
  const isGuiding = () => game.buah === C.TIMBANG && game.guide && !game.match;
  // After every turn, so closing the page in the middle of a round loses nothing.
  // `best` itself waits for the end of the round, which compares with it.
  const keepBest = () => save(BEST_KEY, JSON.stringify(withRound(best, game.roundSpeed, game.points)));
  const beatsRival = () => !!game.rival && beats(game.rival, game.roundSpeed, game.points);

  // Stays still, to show the size the ring has at the perfect moment.
  const ringGoal = new THREE.Mesh(
    new THREE.TorusGeometry(0.75, 0.025, 10, 48),
    new THREE.MeshBasicMaterial({ color: 0xffd25e, transparent: true, depthTest: false }),
  );
  ringGoal.rotation.x = Math.PI / 2;
  ringGoal.renderOrder = 6;
  scene.add(ringGoal);

  // What to do now, for each phase.
  const prompts = {
    scatter() {
      if (game.match) return words.matchTimbang(C.MATCH_GOAL);
      const { rival } = game;
      const beat = rival && [rival.points, words.speeds[rival.speed]];
      if (game.guide) return rival ? words.scatterGuideRival(...beat) : words.scatterGuide;
      return rival ? words.scatterRival(...beat) : words.scatterTimbang;
    },
    aim() {
      if (!game.back) return words.timbangToss;
      if (isGuiding()) return words.guideBack;
      return words.timbangBack(stones.filter((s) => s.where === 'hand').length);
    },
    air: () => (isGuiding() ? words.guideAir : words.timbangAir),
  };

  // ---------- The practice turn ----------
  // It cannot be lost: the stones slow down, then wait at the landing for the tap.
  function guideToss(toss, dt) {
    const before = toss.t;
    toss.t = practiceTime(toss, dt, true);
    const now = (test) => test(toss) && !test({ ...toss, t: before });
    if (now(isPerfect)) say(words.guideNow);
    else if (now(inWindow)) say(words.guideGreen);
  }
  function endGuide() {
    Object.assign(game, { guide: false, roundSpeed: null }); // the real round may use another speed
    save('knowsTimbang', 'yes');
    setPhase('aim');
    say(words.guideDone);
    cheer();
  }

  // ---------- A round ----------
  // Tosses every stone in the hand, and turns the hand over. Shuffled, so it is not always the same ones that fall.
  function fly() {
    game.back = !game.back;
    const held = stones.filter((s) => s.where === 'hand').map((stone) => ({ stone, order: Math.random() })).sort((a, b) => a.order - b.order);
    return held.map(({ stone }, i) => {
      const rest = hand.rest(i, game.back);
      return {
        stone,
        from: stone.mesh.position.clone(),
        to: rest.clone().add(home).setX(game.homeX + rest.x),
        fan: new THREE.Vector3(rest.x, (Math.random() - 0.5) * 0.4, rest.z).multiplyScalar(C.TIMBANG_FAN),
      };
    });
  }
  function catchStones() {
    const { flying } = game.toss;
    const caught = timbangCatch(game.toss, flying.length);
    flying.slice(0, caught).forEach(({ stone }, slot) => {
      Object.assign(stone, { where: 'hand', slot });
      clack(0.25);
    });
    game.pulse = 1;
    buzz(C.BUZZ.catch);
    const missed = flying.slice(caught);
    const when = words.tapped[tapTiming(game.toss)];
    if (missed.length) dropToss(missed);
    game.toss = null;
    if (game.back) {
      setPhase('aim');
      if (missed.length) say(words.timbangFew(when, caught));
      return;
    }
    if (missed.length) return finish(words.dropped(when, words.stones(missed.length)));
    if (isGuiding()) return endGuide();
    game.points += caught;
    if (!game.match) keepBest();
    else if (match.score(caught)) return;
    game.turn++; // the next one leaves less time to catch
    // Pick the others up from the floor, ready to toss all five again.
    game.replay = null;
    stones.filter((s) => s.where !== 'hand').forEach((stone, i) => Object.assign(stone, { where: 'hand', slot: caught + i }));
    setPhase('aim');
    const justBeaten = !game.match && beatsRival() && game.points - caught <= game.rival.points;
    if (justBeaten) cheer();
    const news = justBeaten ? words.timbangBeat(game.rival.points) : game.turn === 1 ? words.timbangHarder : '';
    say(`${words.timbangCaught(caught)} ${news && `${news}\n`}${prompts.aim()}`);
  }
  // A round ends with a miss or by leaving it, so a new best or a beaten friend is what counts as a win.
  function finish(reason) {
    if (game.match) return match.finish(false, reason);
    const isBest = game.points > best[game.roundSpeed];
    if (isBest) best[game.roundSpeed] = game.points;
    keepBest();
    game.beaten = beatsRival();
    if (game.beaten) history.replaceState(null, '', location.pathname); // so a reload does not ask again
    let text = reason;
    if (game.beaten) text += words.butBeat(game.rival.points, game.points);
    else if (game.points > game.rival?.points) text += words.wrongSpeed(game.rival.points, words.speeds[game.rival.speed]);
    else if (isBest) text += words.butBest(game.points);
    endRound(isBest || game.beaten, text);
  }

  return {
    best,
    prompts,
    isOpen: !!rival || load(OPEN_KEY) === 'yes', // by a link, before the Buah are cleared
    isGuiding,
    guideToss,
    fly,
    catchStones,
    finish,
    // The practice turn takes only a perfect tap.
    mustWait: () => isGuiding() && !isPerfect(game.toss),
    newRound() {
      if (game.beaten) Object.assign(game, { rival: null, beaten: false });
      Object.assign(game, { back: false, points: 0 });
    },
    // toss: the one in the air now, if there is one.
    showGoal(toss) {
      ringGoal.visible = !!toss && game.buah === C.TIMBANG;
      if (toss) ringGoal.position.copy(toss.at);
    },
    // The gold stone on the board at the top.
    showPoints(node) {
      if (game.match) {
        node.classList.add('goal');
        node.textContent = match.points();
        node.removeAttribute('aria-label');
        return;
      }
      const { guide, points, rival } = game;
      node.classList.toggle('goal', !!rival || guide);
      node.textContent = guide ? words.practice : rival ? `${points} / ${rival.points}` : points;
      node.setAttribute('aria-label', guide ? words.practiceTurn : words.pointsNow(points, rival?.points));
    },
    // Rows for the result card. over: the round has ended.
    stats: (over) => ({
      ...(over && { [words.score]: game.points }),
      [words.best]: best[game.scoreSpeed],
      ...(over && game.rival && { [words.toBeat]: game.rival.points }),
    }),
    // address: the game's own. The link challenges a friend to beat this score.
    share: (address) => ({
      text: words.shareTimbang(game.points, words.speeds[game.roundSpeed]),
      url: beatLink(address, game.roundSpeed, game.points),
    }),
  };
}
