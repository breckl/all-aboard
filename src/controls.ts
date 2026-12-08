export const controls = {
  left: false,
  right: false,
  jumpQueued: false,
  jumpTaps: 0,
  nudge: 0,
  /** True while a finger is swiping left or right. */
  touchMove: false,
  shootQueued: false,
  reloadQueued: false,
}

export function queueJump() {
  controls.jumpQueued = true
  controls.jumpTaps += 1
}

export function consumeJump() {
  const jump = controls.jumpTaps > 0
  controls.jumpQueued = false
  controls.jumpTaps = 0
  return jump
}

/** Every Space or Jump press since the last call. */
export function consumeTaps() {
  const taps = controls.jumpTaps
  controls.jumpQueued = false
  controls.jumpTaps = 0
  return taps
}

export function consumeNudge() {
  const nudge = controls.nudge
  controls.nudge = 0
  return nudge
}

export function queueShoot() {
  controls.shootQueued = true
}

export function consumeShoot() {
  const shoot = controls.shootQueued
  controls.shootQueued = false
  return shoot
}

export function queueReload() {
  controls.reloadQueued = true
}

export function consumeReload() {
  const reload = controls.reloadQueued
  controls.reloadQueued = false
  return reload
}

export function releaseHeld() {
  controls.left = false
  controls.right = false
  controls.touchMove = false
  controls.jumpQueued = false
  controls.jumpTaps = 0
  controls.shootQueued = false
  controls.reloadQueued = false
}
