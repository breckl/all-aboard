import signUrl from './assets/clip-sign.png'
import posterUrl from './assets/clip-poster.png'
import handUrl from './assets/clip-hand.png'
import ranchUrl from './assets/clip-ranch.jpg'
import mountUrl from './assets/clip-mount.png'
import rideUrl from './assets/clip-ride.png'
import logoUrl from './assets/clip-logo.png'
import logoShotUrl from './assets/clip-logo-shot.png'
import gunshotUrl from './assets/gunshot.mp3'
import { duckClipMusic, fadeClipMusic } from './clipMusic'
import './finale.css'

const FADE_MS = 800
const HOLD_MS = 1300
const REACH_MS = 420
const YANK_MS = 520
const RANCH_FADE_MS = 800
const RANCH_OUT_MS = 900
const LOGO_MS = 7000
const LOGO_SHOT_MS = 900
const HAND_FRAMES = 8
const HAND_W = 256
const HAND_H = 144
const MOUNT_FRAMES = 8
const MOUNT_W = 224
const MOUNT_H = 184
const MOUNT_FRAME_MS = 140
const RIDE_FRAMES = 8
const RIDE_W = 186
const RIDE_H = 154
const RIDE_FRAME_MS = 110
const RIDE_MS = 2200
/** Open reach, then close into the pinch as the arm arrives. */
const GRAB_FRAMES = [0, 1, 4, 5, 6]
/** Hand starts fully off-screen, stops short of overshooting the poster. */
const HAND_START = -2.05
const HAND_END = -0.62
/** Center of the horse on the ranch before he rides off. */
const RIDE_START = 0.58
/** One on-screen scale for every horse frame (mount + ride). */
const HORSE_SCALE = 0.72

export function runPosterEnding(reduce: boolean, fadeIn: boolean, onEnded?: () => void) {
  const finale = document.querySelector<HTMLElement>('#finale')
  const sign = document.querySelector<HTMLImageElement>('#sign')
  const poster = document.querySelector<HTMLImageElement>('#poster')
  const hand = document.querySelector<HTMLCanvasElement>('#hand')
  const ranch = document.querySelector<HTMLElement>('#ranch')
  const ranchStill = document.querySelector<HTMLImageElement>('#ranch-still')
  const mount = document.querySelector<HTMLCanvasElement>('#mount')
  const ranchStage = document.querySelector<HTMLElement>('.ranch-stage')
  const blackout = document.querySelector<HTMLElement>('#blackout')
  const logo = document.querySelector<HTMLImageElement>('#studio-logo')
  const status = document.querySelector<HTMLElement>('#clip-status')
  const walk = document.querySelector<HTMLElement>('#walk-scene')
  if (!finale || !poster) return

  if (sign) sign.src = signUrl
  poster.src = posterUrl
  if (ranchStill) ranchStill.src = ranchUrl
  if (logo) logo.src = logoUrl

  const gunshot = new Audio(gunshotUrl)
  gunshot.preload = 'auto'
  gunshot.volume = 0.5

  const sheet = new Image()
  sheet.src = handUrl
  const mountSheet = new Image()
  mountSheet.src = mountUrl
  const rideSheet = new Image()
  rideSheet.src = rideUrl

  const snatch = document.querySelector<HTMLElement>('#snatch')
  const ctx = hand?.getContext('2d') ?? null
  const mountCtx = mount?.getContext('2d') ?? null
  const dpr = Math.max(1, Math.round(window.devicePixelRatio || 1))
  let handCssW = HAND_W
  let handCssH = HAND_H

  const layoutHand = () => {
    if (!hand || !ctx || !snatch) return
    const want = Math.round(snatch.clientWidth * 1.28)
    const mult = Math.max(1, Math.round(want / HAND_W))
    handCssW = HAND_W * mult
    handCssH = HAND_H * mult
    hand.style.width = `${handCssW}px`
    hand.style.height = `${handCssH}px`
    hand.width = handCssW * dpr
    hand.height = handCssH * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.imageSmoothingEnabled = false
  }

  const setupHorseCanvas = (frameW: number, frameH: number) => {
    if (!mount || !mountCtx) return
    mount.width = frameW * dpr
    mount.height = frameH * dpr
    mount.style.aspectRatio = `${frameW} / ${frameH}`
    mountCtx.setTransform(dpr, 0, 0, dpr, 0, 0)
    mountCtx.imageSmoothingEnabled = false
  }

  setupHorseCanvas(MOUNT_W, MOUNT_H)

  const drawHand = (frame: number) => {
    if (!hand || !ctx || !sheet.complete) return
    const i = Math.max(0, Math.min(HAND_FRAMES - 1, frame))
    ctx.imageSmoothingEnabled = false
    ctx.clearRect(0, 0, handCssW, handCssH)
    ctx.drawImage(sheet, i * HAND_W, 0, HAND_W, HAND_H, 0, 0, handCssW, handCssH)
  }

  const horseBox = () => {
    const w = Math.round(MOUNT_W * HORSE_SCALE)
    const h = Math.round(MOUNT_H * HORSE_SCALE)
    return {
      w,
      h,
      x: Math.round((MOUNT_W - w) / 2),
      y: MOUNT_H - h,
    }
  }

  const drawMount = (frame: number) => {
    if (!mount || !mountCtx || !mountSheet.complete) return
    const i = Math.max(0, Math.min(MOUNT_FRAMES - 1, frame))
    const box = horseBox()
    mountCtx.imageSmoothingEnabled = false
    mountCtx.clearRect(0, 0, MOUNT_W, MOUNT_H)
    mountCtx.drawImage(
      mountSheet,
      i * MOUNT_W,
      0,
      MOUNT_W,
      MOUNT_H,
      box.x,
      box.y,
      box.w,
      box.h,
    )
  }

  const drawRide = (frame: number) => {
    if (!mount || !mountCtx || !rideSheet.complete) return
    const i = Math.max(0, Math.min(RIDE_FRAMES - 1, frame))
    const box = horseBox()
    mountCtx.imageSmoothingEnabled = false
    mountCtx.clearRect(0, 0, MOUNT_W, MOUNT_H)
    const scale = Math.min(box.w / RIDE_W, box.h / RIDE_H)
    const dw = Math.round(RIDE_W * scale)
    const dh = Math.round(RIDE_H * scale)
    const dx = Math.round((MOUNT_W - dw) / 2)
    const dy = MOUNT_H - dh
    mountCtx.drawImage(rideSheet, i * RIDE_W, 0, RIDE_W, RIDE_H, dx, dy, dw, dh)
  }

  const placeHand = (amount: number) => {
    if (!hand) return
    const x = Math.round(handCssW * amount)
    hand.style.transform = `translateX(${x}px)`
  }

  const placeHorse = (centerX: number) => {
    if (!mount) return
    const x = Math.round(centerX - mount.offsetWidth / 2)
    mount.style.transform = `translateX(${x}px)`
  }

  const playGrab = (onDone: () => void) => {
    if (!hand || reduce) {
      drawHand(6)
      placeHand(HAND_END)
      onDone()
      return
    }
    const began = performance.now()
    const step = (now: number) => {
      const progress = Math.min(1, (now - began) / REACH_MS)
      const eased = 1 - (1 - progress) ** 2
      placeHand(HAND_START + (HAND_END - HAND_START) * eased)
      const index = Math.min(GRAB_FRAMES.length - 1, Math.floor(progress * GRAB_FRAMES.length))
      drawHand(GRAB_FRAMES[index])
      if (progress < 1) requestAnimationFrame(step)
      else {
        placeHand(HAND_END)
        drawHand(6)
        onDone()
      }
    }
    requestAnimationFrame(step)
  }

  const playMount = (onDone: () => void) => {
    if (!mount || reduce) {
      drawMount(MOUNT_FRAMES - 1)
      onDone()
      return
    }
    // Hold the first pose still; motion starts on the 2nd sprite.
    drawMount(0)
    const holdFirst = MOUNT_FRAME_MS * 2
    const began = performance.now() + holdFirst
    const total = (MOUNT_FRAMES - 1) * MOUNT_FRAME_MS
    const step = (now: number) => {
      if (now < began) {
        drawMount(0)
        requestAnimationFrame(step)
        return
      }
      const elapsed = now - began
      const frame = Math.min(MOUNT_FRAMES - 1, 1 + Math.floor(elapsed / MOUNT_FRAME_MS))
      drawMount(frame)
      if (elapsed < total) requestAnimationFrame(step)
      else onDone()
    }
    requestAnimationFrame(step)
  }

  const playRideOff = (onDone: () => void) => {
    if (!mount || !ranchStage) {
      onDone()
      return
    }
    // Keep the mount canvas size — only the trot sheet frames change.
    setupHorseCanvas(MOUNT_W, MOUNT_H)
    drawRide(0)
    const horseW = mount.offsetWidth || ranchStage.clientWidth * 0.22
    const startX = ranchStage.clientWidth * RIDE_START
    // Leave past the right edge of the ranch image, not the whole screen.
    const endX = ranchStage.clientWidth + horseW
    placeHorse(startX)

    if (reduce) {
      placeHorse(endX)
      drawRide(RIDE_FRAMES - 1)
      onDone()
      return
    }

    // Stay put on the first ride frame; only start moving on the 2nd sprite.
    const holdFirst = RIDE_FRAME_MS
    const began = performance.now()
    const step = (now: number) => {
      const elapsed = now - began
      if (elapsed < holdFirst) {
        drawRide(0)
        placeHorse(startX)
        requestAnimationFrame(step)
        return
      }
      const moveElapsed = elapsed - holdFirst
      const progress = Math.min(1, moveElapsed / RIDE_MS)
      placeHorse(startX + (endX - startX) * progress)
      // Cycle the full trot sheet at a fixed size.
      drawRide(Math.floor(moveElapsed / RIDE_FRAME_MS) % RIDE_FRAMES)
      if (progress < 1) requestAnimationFrame(step)
      else {
        placeHorse(endX)
        onDone()
      }
    }
    requestAnimationFrame(step)
  }

  const fireLogoShot = () => {
    if (logo) logo.src = logoShotUrl
    duckClipMusic(0.12)
    if (!reduce) {
      gunshot.currentTime = 0
      void gunshot.play().catch(() => {})
    }
    if (status) {
      status.textContent =
        'A hand snatches the poster. The cowboy mounts his horse and rides away. A gunshot marks Tiny Bandit Games.'
    }
  }

  const showBlackout = () => {
    ranch?.classList.remove('show', 'fade-out')
    ranch?.setAttribute('aria-hidden', 'true')
    if (logo) logo.src = logoUrl
    if (blackout) {
      blackout.classList.add('show', 'logo')
      blackout.removeAttribute('aria-hidden')
    }
    if (status) {
      status.textContent =
        'A hand snatches the poster. The cowboy mounts his horse and rides away. Tiny Bandit Games.'
    }
    window.setTimeout(fireLogoShot, reduce ? 0 : LOGO_SHOT_MS)
    window.setTimeout(() => {
      fadeClipMusic(reduce ? 400 : 2200)
      if (status) {
        status.textContent =
          'A hand snatches the poster. The cowboy mounts his horse and rides away. Tiny Bandit Games. The clip has ended.'
      }
      onEnded?.()
    }, reduce ? 0 : LOGO_MS)
  }

  const finishClip = () => {
    if (!ranch) {
      showBlackout()
      return
    }
    ranch.classList.add('fade-out')
    window.setTimeout(showBlackout, reduce ? 0 : RANCH_OUT_MS)
  }

  const showRanch = () => {
    finale.classList.add('end')
    finale.setAttribute('aria-hidden', 'true')
    if (!ranch || !ranchStage) {
      if (status) status.textContent = 'A hand snatches the poster. The clip has ended.'
      onEnded?.()
      return
    }
    setupHorseCanvas(MOUNT_W, MOUNT_H)
    placeHorse(ranchStage.clientWidth * RIDE_START)
    drawMount(0)
    ranch.classList.add('show')
    ranch.removeAttribute('aria-hidden')
    const beginMount = () => {
      playMount(() => {
        playRideOff(finishClip)
      })
    }
    window.setTimeout(beginMount, reduce ? 0 : RANCH_FADE_MS)
  }

  const end = () => {
    if (reduce) {
      showRanch()
      return
    }
    window.setTimeout(showRanch, 200)
  }

  const yank = () => {
    layoutHand()
    if (reduce) {
      drawHand(6)
      placeHand(HAND_END)
      end()
      return
    }
    drawHand(0)
    placeHand(HAND_START)
    finale.classList.add('reach')
    playGrab(() => {
      finale.classList.add('yank')
      window.setTimeout(end, YANK_MS)
    })
  }

  const hold = () => window.setTimeout(yank, reduce ? 900 : HOLD_MS)

  const start = () => {
    layoutHand()
    if (hand && ctx) ctx.clearRect(0, 0, handCssW, handCssH)
    placeHand(HAND_START)
    if (!fadeIn) {
      finale.classList.add('show')
      finale.removeAttribute('aria-hidden')
      hold()
      return
    }

    walk?.setAttribute('aria-hidden', 'true')
    document.body.classList.add('fade-walk')
    if (!reduce) finale.classList.add('fade')
    finale.classList.add('show')
    finale.removeAttribute('aria-hidden')
    window.setTimeout(hold, reduce ? 0 : FADE_MS)
  }

  let started = false
  const ready = () => {
    if (started || !sheet.complete || !mountSheet.complete || !rideSheet.complete) return
    started = true
    start()
  }
  sheet.addEventListener('load', ready)
  mountSheet.addEventListener('load', ready)
  rideSheet.addEventListener('load', ready)
  ready()
}
