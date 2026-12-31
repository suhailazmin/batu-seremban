import { MATCH_GOAL, TIMBANG } from './config.js';
import { words } from './text.js';

// Two players on one phone. Each clears Buah 1 to 4 and then collects points in Timbang. A miss passes the phone.
// It keeps its own score, and never touches the saved scores, coins or unlocked Buah.

// game: the live state from main.js; its `match` is null for one player. endRound: the function of main.js with that name.
export function createMatch({ game, endRound }) {
  const player = () => game.match.players[game.match.turn];
  const name = (turn = game.match.turn) => words.player(turn + 1);
  const points = (one) => `${one.points} / ${MATCH_GOAL}`;
  function start() {
    game.match = {
      turn: 0, // whose turn it is: 0 or 1
      players: [0, 1].map(() => ({ buah: 1, points: 0 })),
      underway: false, // the first stones were scattered, so the start board stays away
      missed: false, // the last round ended in a miss
      over: false, // someone won
      leaving: false, // the arrow was tapped once
    };
    game.buah = 1;
  }
  return {
    start,
    stop() { game.match = null; },
    name,
    points: () => points(player()),
    // A round ended. The turn changes in next(), so the result card still shows who just played.
    finish(won, text) {
      if (won) player().buah++;
      else game.match.missed = true;
      endRound(won, won ? text : `${text}.\n${words.passTo(name(1 - game.match.turn))}`);
    },
    // Timbang points. Returns true if they win the match.
    score(caught) {
      player().points += caught;
      if (player().points < MATCH_GOAL) return false;
      game.match.over = true;
      endRound(true, words.matchWins(name(), player().points));
      return true;
    },
    // After the result card: the same player goes on, or the other one plays the Buah they had reached.
    next() {
      const { match } = game;
      if (match.over) return start();
      if (match.missed) match.turn = 1 - match.turn;
      match.missed = false;
      game.buah = player().buah;
    },
    // What the button on the result card says.
    nextText(levelName) {
      const { over, missed, turn } = game.match;
      return over ? words.again : missed ? words.turnOf(name(1 - turn)) : words.play(levelName(player().buah));
    },
    // Rows for the result card: how far each player is.
    stats: (levelName) => Object.fromEntries(game.match.players.map((one, turn) => [name(turn), one.buah === TIMBANG ? points(one) : levelName(one.buah)])),
  };
}
