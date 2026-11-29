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
export const PLAYER_HIT_RADIUS = 16

export const HOP_MS = 640
export const HOP_LIFT = 28

export const BASE_SCROLL = 280
export const MAX_SCROLL = 560
export const SCROLL_PER_GAP = 12

/** Desert, rocks, and rails, relative to the train. */
export const GROUND_SCROLL = 0.55

export const BULLET_EXTRA_SPEED = 200
/** How much faster Level 2 and Level 7 bullets travel than a Level 1 bullet. */
export const FAST_BULLET_BONUS = 100
/** Score that freezes the run and shows Level 2. */
export const LEVEL_TWO_SCORE = 200
export const LEVEL_TWO_PAUSE_MS = 5000
/** Extra train speed once Level 2 starts. Ground stays at the same fraction of the train. */
export const LEVEL_TWO_SCROLL_BONUS = 140
export const LEVEL_TWO_SCROLL_CAP = 700
/** Score that freezes the run and shows Level 3. */
export const LEVEL_THREE_SCORE = 450
/** Score that freezes the run and shows Level 4, the target practice. */
export const LEVEL_FOUR_SCORE = 650
/** Score that ends Level 5 and starts the horse ride. */
export const LEVEL_SIX_SCORE = 850
/** Score that ends Level 7 and starts the shoot-out. */
export const LEVEL_EIGHT_SCORE = 1050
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
/** Radius of the red circle around a Level 3 bomb. */
export const BOMB_BLAST = 76
export const BULLET_RADIUS = 13

export const LIVES = 3
/** Seconds a bullet cannot take another life after a hit. */
export const HURT_SEC = 1.1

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

export function scrollSpeed(gapsCleared: number, level = 1) {
  const speed = Math.min(MAX_SCROLL, BASE_SCROLL + gapsCleared * SCROLL_PER_GAP)
  if (level === 2) return Math.min(LEVEL_TWO_SCROLL_CAP, speed + LEVEL_TWO_SCROLL_BONUS)
  return speed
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
 * Level 3 gap. Hoppable when the train restarts at 280px/s,
 * and still a fall at 560px/s.
 */
export function levelThreeGap(scroll: number) {
  const deadly = Math.min(88, Math.max(60, scroll * 0.14))
  return Math.round(deadly + GAP_EDGE * 2)
}

/** Gaps taller than this are pulled in when Level 3 starts. */
export const LEVEL_THREE_GAP_LIMIT = 124

export function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}
