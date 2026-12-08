import '@fontsource/rye/latin-400.css'
import still from './assets/clip-sunset.jpg'
import walk from './assets/clip-walk.png'
import './clip.css'
import { startClipMusic } from './clipMusic'
import { runPosterEnding } from './finale'

const FRAME_W = 140
const FRAME_H = 222
const FRAMES = 6

const intro = new URLSearchParams(location.search).get('intro') === '1'
const picture = document.querySelector<HTMLImageElement>('#clip-still')
const walker = document.querySelector<HTMLCanvasElement>('#walker')
const stage = document.querySelector<HTMLElement>('#walk-scene')
const exitLink = document.querySelector<HTMLAnchorElement>('#clip-exit')

let leftIntro = false
function enterLevelOne() {
  if (leftIntro) return
  leftIntro = true
  const url = new URL('./', location.href)
  url.searchParams.set('play', '1')
  location.assign(url.href)
}

if (intro && exitLink) {
  const url = new URL('./', location.href)
  url.searchParams.set('play', '1')
  exitLink.href = url.href
  exitLink.setAttribute('aria-label', 'Skip Intro')
  exitLink.addEventListener('click', (event) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    leftIntro = true
  })
}

if (picture) picture.src = still

if (walker && stage) {
  const ctx = walker.getContext('2d')
  const sheet = new Image()
  sheet.src = walk
  const start = 0.11
  const end = 0.38
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  let cssW = FRAME_W
  let cssH = FRAME_H
  let started = false

  /** Size him to the scene, but keep the canvas on whole pixels. */
  const layout = () => {
    if (!ctx) return
    cssH = Math.max(48, Math.round(stage.clientHeight * 0.14))
    cssW = Math.max(28, Math.round(cssH * (FRAME_W / FRAME_H)))
    const dpr = Math.max(1, Math.round(window.devicePixelRatio || 1))
    walker.style.width = `${cssW}px`
    walker.style.height = `${cssH}px`
    walker.width = cssW * dpr
    walker.height = cssH * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.imageSmoothingEnabled = false
  }

  const place = (progress: number) => {
    const x = Math.round(stage.clientWidth * (start + (end - start) * progress))
    const y = Math.round(stage.clientHeight * 0.78 - cssH)
    walker.style.transform = `translate(${x}px, ${y}px)`
  }

  const draw = (frame: number) => {
    if (!ctx) return
    ctx.imageSmoothingEnabled = false
    ctx.clearRect(0, 0, cssW, cssH)
    ctx.drawImage(
      sheet,
      frame * FRAME_W,
      0,
      FRAME_W,
      FRAME_H,
      0,
      0,
      cssW,
      cssH,
    )
  }

  let gone = false
  const arrive = () => {
    if (gone) return
    gone = true
    runPosterEnding(reduce, true, intro ? enterLevelOne : undefined)
  }

  const play = () => {
    if (started) return
    started = true
    layout()
    void startClipMusic().catch(() => {})
    if (reduce) {
      place(1)
      draw(0)
      window.setTimeout(arrive, 600)
      return
    }
    const travel = 4600
    const frameMs = 160
    const began = performance.now()
    const step = (now: number) => {
      const elapsed = now - began
      const progress = Math.min(1, elapsed / travel)
      place(progress)
      draw(progress < 1 ? Math.floor(elapsed / frameMs) % FRAMES : 0)
      if (progress < 1) requestAnimationFrame(step)
      else arrive()
    }
    requestAnimationFrame(step)
  }

  const showStill = () => {
    layout()
    place(0)
    draw(0)
    play()
  }

  window.addEventListener('resize', () => {
    if (gone) return
    layout()
    if (!started) {
      place(0)
      draw(0)
    }
  })

  if (sheet.complete) showStill()
  else sheet.addEventListener('load', showStill, { once: true })
}
