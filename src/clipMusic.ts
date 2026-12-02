import musicUrl from './assets/music-1.mp3'

let music: HTMLAudioElement | null = null

function ensureMusic() {
  if (music) return music
  music = new Audio(musicUrl)
  music.preload = 'auto'
  music.loop = false
  music.volume = 0.7
  return music
}

/** Start the western bed (call from a click/tap so the browser allows sound). */
export function startClipMusic() {
  const el = ensureMusic()
  el.currentTime = 0
  el.volume = 0.7
  return el.play()
}

/** Soften under the logo gunshot so the crack still reads. */
export function duckClipMusic(volume = 0.22) {
  if (music) music.volume = volume
}

/** Fade out as the studio card holds. */
export function fadeClipMusic(ms = 2200) {
  const el = music
  if (!el) return
  const startVol = el.volume
  const began = performance.now()
  const tick = (now: number) => {
    const p = Math.min(1, (now - began) / ms)
    el.volume = startVol * (1 - p)
    if (p < 1) {
      requestAnimationFrame(tick)
      return
    }
    el.pause()
    el.currentTime = 0
  }
  requestAnimationFrame(tick)
}
