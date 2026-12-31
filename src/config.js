// All the "feel" numbers live here, so they are easy to tune.
export const STONE_R = 0.24;

// gravity: lower = stone floats longer.
// catchWindow: seconds before landing when a tap counts as a catch.
export const SPEEDS = {
  slow: { gravity: 5, catchWindow: 0.4 },
  normal: { gravity: 8, catchWindow: 0.3 },
  fast: { gravity: 13, catchWindow: 0.22 },
};

export const TOSS_MIN = 2.2; // height of the softest toss
export const TOSS_MAX = 4.8; // height of the hardest toss
export const LOW_TOSS = 3; // a toss this high or lower counts for the low toss bonus
export const TOSS_SIDE = 0.8; // how far left or right a toss can land
export const LATE_GRACE = 0.08; // seconds after landing when a catch still counts
export const EARLY_LOCK = 0.25; // seconds the hand is frozen after tapping too early
export const RESUME_COUNT = 3; // seconds counted down after leaving the game in the middle of a toss

// Swipes. Speeds are in screen heights per second.
export const SWIPE_MIN = 0.05; // shorter than this part of the screen = just a tap
export const SWIPE_SLOW = 0.6; // this speed or slower = softest throw
export const SWIPE_FAST = 3.2; // this speed or faster = hardest throw
export const SWIPE_MIN_TIME = 0.03; // seconds; the shortest a swipe can count as, and a longer gap in movement = finger held still
export const SWIPE_STEER = 1.6; // how much a sideways swipe moves the toss

// Stones to pick up on each toss, for Buah 1, 2, 3 and 4. Each adds up to the 4 floor stones.
export const BUAH = [[1, 1, 1, 1], [2, 2], [1, 3], [4]];

// Timbang, the finale, comes after the last Buah.
export const TIMBANG = BUAH.length + 1;
// How far from the perfect moment a tap may be to catch 5, 4, 3, 2 and 1 stones. 1 = the whole catchWindow.
export const TIMBANG_CATCH = [0.25, 0.4, 0.6, 0.8, 1];
// Each full turn takes away this part of the catchWindow, until only the smallest part is left.
export const TIMBANG_SHRINK = 0.05;
export const TIMBANG_SMALLEST = 0.5;
export const TIMBANG_FAN = 0.9; // how far the stones spread out in the air
export const TIMBANG_RING = 1.4; // how much bigger the ring is for each second left
export const TIMBANG_SPILL = 2; // sideways speed of the stones that were not caught

export const MATCH_GOAL = 10; // Timbang points that win a match of two players

// The first toss ever, in Buah 1 and in Timbang, is practice.
export const PRACTICE_GREEN = 2.5; // seconds the ring stays green before the landing, at any speed
export const PUT_BACK = 0.35; // seconds for the practice stone of Buah 1 to go back to the floor

export const TAP_RADIUS = 0.55; // how near a tap must be to a stone
export const DRAG_RADIUS = 0.34; // how near a sliding finger must pass to pick up one more stone
export const TOUCH_RADIUS = 0.27; // this near to a second stone = you touched it

export const GRAB_DOWN = 0.12; // hand travel time to the stone
export const GRAB_UP = 0.18; // hand travel time back

export const HAND_SPEED = 18; // how quickly the hand moves into place
export const CATCH_DIP = 0.18; // how far the hand gives when it catches
export const CATCH_DIP_SPEED = 4; // higher = shorter dip

// Phone vibration in milliseconds: shake, or [shake, rest, shake].
export const BUZZ = { catch: 30, lose: [70, 50, 110] };

export const AREA = { x: 2.1, back: -2.1, front: 0.75 }; // where stones may land
export const STONE_GAP = 2.1; // closest two stones may land, in stone sizes (STONE_R)

// How stones fall, bounce and roll on the floor. The toss uses SPEEDS instead.
export const FLOOR = {
  gravity: 12,
  friction: 0.9,
  bounce: 0.3,
  slow: 0.5, // how quickly a moving stone loses speed
  slowSpin: 5, // how quickly a spinning stone stops
};

// The opening throw. Pairs are [lowest, highest], picked at random for each stone.
export const SCATTER = {
  side: 0.9, // sideways speed of a soft throw
  sidePower: 1.5, // extra for the hardest throw
  lift: [0, 1.2],
  forward: [3.2, 6],
  forwardPower: 2, // added to the highest forward speed for the hardest throw
  spinX: [-6, 2],
  spinY: [-4, 4],
  spinZ: [-4, 4],
};

// A missed stone as it drops: speed away from the player, and spin.
export const MISS = { forward: 0.8, spin: { x: -3, y: 0, z: 1 } };

// ---------- Store ----------
// Coins only come from challenges. 0 = free from the start; each shelf needs one free item.
export const PRICES = {
  stones: { river: 0, cloth: 60, marble: 120, kuih: 160, gold: 300 },
  backgrounds: { kampung: 0, beach: 80, padang: 120, tiles: 180, night: 250 },
  sleeves: { hibiscus: 0, pelikat: 100, awan: 180, wau: 240, songket: 400 },
};
// repeat: can be finished again and again, so nobody runs out of ways to earn.
export const CHALLENGES = {
  first: { goal: 1, coins: 60 },
  clean: { goal: 1, coins: 60 },
  buah2: { goal: 1, coins: 80 },
  buah3: { goal: 1, coins: 100 },
  buah4: { goal: 1, coins: 150 },
  caught: { goal: 40, coins: 80 },
  normal: { goal: 1, coins: 100 },
  streak: { goal: 3, coins: 100 },
  fast: { goal: 1, coins: 150 },
  bigStreak: { goal: 5, coins: 200 },
  timbang: { goal: 15, coins: 200 },
  low: { goal: 12, coins: 40, repeat: true },
  // One for each Buah. Harder ones pay more.
  regular: { goal: 3, coins: 40, repeat: true },
  regular2: { goal: 3, coins: 60, repeat: true },
  regular3: { goal: 3, coins: 80, repeat: true },
  regular4: { goal: 3, coins: 100, repeat: true },
};
