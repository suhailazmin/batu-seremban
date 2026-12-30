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
export const LATE_GRACE = 0.08; // seconds after landing when a catch still counts
export const EARLY_LOCK = 0.25; // seconds the hand is frozen after tapping too early

export const TAP_RADIUS = 0.55; // how near a tap must be to a stone
export const TOUCH_RADIUS = 0.27; // this near to a second stone = you touched it

export const GRAB_DOWN = 0.12; // hand travel time to the stone
export const GRAB_UP = 0.18; // hand travel time back

export const AREA = { x: 2.1, back: -2.1, front: 0.75 }; // where stones may land
