import sheetUrl from './assets/cylinder-sheet.png'

const CAPACITY = 6
const FRAMES = CAPACITY + 1
const RELOAD_MS = 3000
const STEP_DEG = 60

let loaded = CAPACITY
let reloading = false
let deg = 0
let spinEl: HTMLElement | null = null
let frameEl: HTMLElement | null = null
let reloadFrame = 0

function hud() {
  return document.getElementById('cylinder-hud')
}

function spin() {
  if (!spinEl) spinEl = document.getElementById('cylinder-spin')
  return spinEl
}

function applyRotation(animate: boolean) {
  const el = spin()
  if (!el) return
  el.style.transition = animate ? 'transform 160ms ease-out' : 'none'
  el.style.transform = `rotate(${deg}deg)`
}

/** Show the sprite frame for how many rounds are left (0–6). */
function paintFrame() {
  if (!frameEl) return
  const index = Math.max(0, Math.min(CAPACITY, loaded))
  const x = FRAMES <= 1 ? 0 : (index / (FRAMES - 1)) * 100
  frameEl.style.backgroundPosition = `${x}% 50%`
}

/** Build the chamber DOM once from the loading-stages sprite sheet. */
export function initChamber() {
  const root = hud()
  const el = spin()
  if (!root || !el || frameEl) return

  const frame = document.createElement('div')
  frame.className = 'cylinder-frame'
  frame.setAttribute('aria-hidden', 'true')
  frame.style.backgroundImage = `url(${sheetUrl})`
  el.appendChild(frame)
  frameEl = frame
  paintFrame()
  applyRotation(false)
}

export function showChamber() {
  initChamber()
  const root = hud()
  if (!root) return
  cancelReload()
  loaded = CAPACITY
  reloading = false
  deg = Math.round(deg / STEP_DEG) * STEP_DEG
  paintFrame()
  applyRotation(false)
  root.hidden = false
  root.setAttribute('aria-hidden', 'false')
}

export function hideChamber() {
  cancelReload()
  const root = hud()
  if (!root) return
  root.hidden = true
  root.setAttribute('aria-hidden', 'true')
}

export function chamberBusy() {
  return reloading
}

export function chamberLoaded() {
  return loaded
}

/**
 * Spend one round and rotate the cylinder.
 * Returns false while reloading or if the chamber was empty.
 */
export function fireChamber() {
  if (reloading) return false
  if (loaded <= 0) {
    beginReload()
    return false
  }
  loaded -= 1
  paintFrame()
  deg += STEP_DEG
  applyRotation(true)
  if (loaded <= 0) beginReload()
  return true
}

function cancelReload() {
  if (reloadFrame) {
    cancelAnimationFrame(reloadFrame)
    reloadFrame = 0
  }
  reloading = false
}

function beginReload() {
  cancelReload()
  reloading = true
  loaded = 0
  paintFrame()
  const el = spin()
  if (!el) {
    loaded = CAPACITY
    reloading = false
    paintFrame()
    return
  }
  el.style.transition = 'none'
  const started = performance.now()
  const startDeg = deg
  let filled = 0

  const tick = (now: number) => {
    const t = Math.min(1, (now - started) / RELOAD_MS)
    deg = startDeg + t * 360
    el.style.transform = `rotate(${deg}deg)`
    const should = Math.min(CAPACITY, Math.floor(t * CAPACITY + 0.0001))
    if (should !== filled) {
      filled = should
      loaded = filled
      paintFrame()
    }
    if (t < 1) {
      reloadFrame = requestAnimationFrame(tick)
      return
    }
    reloadFrame = 0
    loaded = CAPACITY
    reloading = false
    deg = Math.round(deg / STEP_DEG) * STEP_DEG
    paintFrame()
    applyRotation(false)
  }
  reloadFrame = requestAnimationFrame(tick)
}
