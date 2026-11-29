import '@fontsource/rye/latin-400.css'
import still from './assets/clip-sunset.jpg'
import walk from './assets/clip-walk.png'
import './clip.css'
import { runPosterEnding } from './finale'

const FRAME_W = 128
const FRAME_H = 232
const FRAMES = 6

const picture = document.querySelector<HTMLImageElement>('#clip-still')
const walker = document.querySelector<HTMLCanvasElement>('#walker')

if (picture) picture.src = still

if (walker) {
  const ctx = walker.getContext('2d')
  const sheet = new Image()
  sheet.src = walk
  const start = 11
  const end = 38
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  const draw = (frame: number) => {
    if (!ctx) return
    ctx.imageSmoothingEnabled = false
    ctx.clearRect(0, 0, FRAME_W, FRAME_H)
    ctx.drawImage(sheet, frame * FRAME_W, 0, FRAME_W, FRAME_H, 0, 0, FRAME_W, FRAME_H)
  }

  let gone = false
  const arrive = () => {
    if (gone) return
    gone = true
    runPosterEnding(reduce, true)
  }

  const play = () => {
    if (reduce) {
      walker.style.left = `${end}%`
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
      walker.style.left = `${start + (end - start) * progress}%`
      draw(progress < 1 ? Math.floor(elapsed / frameMs) % FRAMES : 0)
      if (progress < 1) requestAnimationFrame(step)
      else arrive()
    }
    requestAnimationFrame(step)
  }

  if (sheet.complete) play()
  else sheet.addEventListener('load', play, { once: true })
}
