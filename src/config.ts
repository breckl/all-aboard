export const GAME_WIDTH = 540
export const GAME_HEIGHT = 1080

/** Player anchor, measured from the top of the screen. */
export const PLAYER_Y_RATIO = 0.7

export const TRAIN_WIDTH = 292
export const TRAIN_LEFT = (GAME_WIDTH - TRAIN_WIDTH) / 2
export const TRAIN_RIGHT = TRAIN_LEFT + TRAIN_WIDTH
export const TRACK_WIDTH = 280

export const PLAYER_HALF = 30
export const PLAYER_SPEED = 460
/** A sideways swipe covers twice as much ground as holding an arrow key. */
export const TOUCH_MOVE_SCALE = 2
export const PLAYER_HIT_RADIUS = 16

export const HOP_MS = 640
export const HOP_LIFT = 28

export const BASE_SCROLL = 280

/** Desert, rocks, and rails, relative to the train. */
export const GROUND_SCROLL = 0.55

export const BULLET_EXTRA_SPEED = 200
/** Level 1 shots. Slower than the other train levels. */
export const LEVEL_ONE_BULLET_EXTRA = 120
/** How much faster mid/fast train bullets travel than a Level 1 bullet. */
export const FAST_BULLET_BONUS = 100
/** Level 3 and Level 4 bullet speed in px/s. Ramps across the stretch. */
export const MID_BULLET_SPEED_START = 500
export const MID_BULLET_SPEED_END = 530
/** Points needed on Level 1 and Level 2 (the bomb stretch). */
export const TRAIN_LEVEL_GOAL = 75
/** Points needed on Level 3, the faster bullet stretch. */
export const LEVEL_TWO_GOAL = 200
/** Points needed on Level 4, the faster train stretch. */
export const FAST_TRAIN_GOAL = 250
/** Points needed on Level 5. Levels 6 and 7 use this same goal. */
export const LAST_TRAIN_GOAL = FAST_TRAIN_GOAL + 100
/** Absolute scores used when jumping into a level from the menu. */
export const LEVEL_TWO_SCORE = 75
export const LEVEL_TWO_PAUSE_MS = 5000
/** Score when entering Level 3 (faster bullets) from a jump. */
export const LEVEL_THREE_SCORE = 150
/** Score when entering Target Practice / Level 4 from a jump. */
export const LEVEL_FOUR_SCORE = 400
/** Score when entering Keep Riding / Level 5 from a jump. */
export const LEVEL_SIX_SCORE = 650
/** Score when entering Level 6 from a jump. */
export const LEVEL_NINE_SCORE = LEVEL_SIX_SCORE + LAST_TRAIN_GOAL
/** Score when entering Level 7 from a jump. */
export const LEVEL_TEN_SCORE = LEVEL_NINE_SCORE + LAST_TRAIN_GOAL
/** Score when entering The Final Draw from a jump. */
export const LEVEL_EIGHT_SCORE = 900

/** Relative score needed to clear a train stretch. */
export function trainGoal(level: number) {
  if (level === 3) return LEVEL_TWO_GOAL
  if (level === 7 || level === 9 || level === 10) return LAST_TRAIN_GOAL
  if (level === 5) return FAST_TRAIN_GOAL
  return TRAIN_LEVEL_GOAL
}

/** Gaps to go from a level's start speed to its top speed. */
const SCROLL_RAMP_GAPS = 10
/** Seconds to shoot the Medium round of Level 4. */
export const LEVEL_FOUR_SEC = 10
/** Seconds to shoot the Hard round of Level 4. */
export const LEVEL_FOUR_HARD_SEC = 5
/** Pause between Level 4 rounds, long enough to read the card. */
export const LEVEL_FOUR_ROUND_MS = 3000
/** Bullseyes on the stopped Level 4 train. */
export const TARGET_COUNT = 4
export const TARGET_RADIUS = 28
/** Shortest countdown, in seconds, after a bomb comes into sight. */
export const BOMB_STEP = 0.55
/** Radius of the red circle around a bomb. */
export const BOMB_BLAST = 76
export const BULLET_RADIUS = 13

export const LIVES = 3
/** Seconds a bullet cannot take another life after a hit. */
export const HURT_SEC = 1.1

/** Chance a legendary gold bar appears on a train stretch or Keep Riding. */
export const GOLD_CHANCE = 0.1
/** Points awarded when the gold bar is collected. */
export const GOLD_POINTS = 1500

export const GAP_EDGE = 16
export const COYOTE_SEC = 0.1

/** Presses needed to jump from the ground onto the train. */
export const BOARD_PRESSES = 3
/** Seconds you have to finish those presses once you catch the train. */
export const BOARD_SEC = 5
/** Back of the train during the opening, measured from the top of the screen. */
export const CHASE_REAR_RATIO = 0.55

export const FONT = '"Rye", "Trebuchet MS", sans-serif'

export function playerY() {
  return GAME_HEIGHT * PLAYER_Y_RATIO
}

function rampScroll(start: number, end: number, gapsCleared: number) {
  const t = Math.min(1, Math.max(0, gapsCleared) / SCROLL_RAMP_GAPS)
  return start + (end - start) * t
}

/** Level 3 and Level 4 shots, from 500 to 530 px/s over the stretch. */
export function midBulletSpeed(gapsCleared: number) {
  const t = Math.min(1, Math.max(0, gapsCleared) / SCROLL_RAMP_GAPS)
  return MID_BULLET_SPEED_START + (MID_BULLET_SPEED_END - MID_BULLET_SPEED_START) * t
}

/** Train scroll speed in px/s. Levels ramp with gaps cleared on that stretch. */
export function scrollSpeed(gapsCleared: number, level = 1) {
  if (level === 1) return rampScroll(280, 300, gapsCleared)
  if (level === 2) return 300
  if (level === 3) return rampScroll(300, 330, gapsCleared)
  if (level === 5) return rampScroll(300, 330, gapsCleared)
  if (level === 7 || level === 9 || level === 10) return rampScroll(330, 350, gapsCleared)
  return BASE_SCROLL
}

export function gapSize(scroll: number, early: boolean) {
  // Still wide enough that coasting off the roof falls, and short enough to hop.
  if (early) return 88
  return Math.round(Math.max(96, Math.min(140, scroll * 0.2 + 48)))
}

/**
 * Opening between the longer cars. Closer than a normal gap, still a fall if you don't hop.
 */
export function closeGap(scroll: number) {
  const deadly = Math.min(96, Math.max(64, scroll * 0.16))
  return Math.round(deadly + GAP_EDGE * 2)
}

/**
 * Bomb-level gap. Hoppable when the train restarts at 280px/s,
 * and still a fall at 560px/s.
 */
export function levelThreeGap(scroll: number) {
  const deadly = Math.min(88, Math.max(60, scroll * 0.14))
  return Math.round(deadly + GAP_EDGE * 2)
}

/** Gaps taller than this are pulled in when a bomb level starts. */
export const LEVEL_THREE_GAP_LIMIT = 124

export function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}
