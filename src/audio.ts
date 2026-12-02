import type Phaser from 'phaser'

let bed: Phaser.Sound.BaseSound | null = null
let bedKey: string | null = null

/** Play a gunshot; each call can overlap so duel crossfire still cracks. */
export function playGunshot(scene: Phaser.Scene) {
  if (!scene.cache.audio.exists('gunshot')) return
  const shot = scene.sound.add('gunshot', { volume: 0.5 })
  shot.once('complete', () => shot.destroy())
  shot.play()
}

/** Loop a music bed. Same key keeps playing; a new key replaces it. */
export function playMusic(scene: Phaser.Scene, key: string, volume = 0.35) {
  if (!scene.cache.audio.exists(key)) return
  if (bed && bedKey === key) {
    if (!bed.isPlaying) bed.play()
    return
  }
  stopMusic()
  bed = scene.sound.add(key, { loop: true, volume })
  bedKey = key
  bed.play()
}

export function stopMusic() {
  if (!bed) return
  bed.stop()
  bed.destroy()
  bed = null
  bedKey = null
}

export function pauseMusic() {
  if (bed?.isPlaying) bed.pause()
}

export function resumeMusic() {
  if (bed && !bed.isPlaying) bed.resume()
}
