import Phaser from 'phaser'
import { BULLET_EXTRA_SPEED, BULLET_RADIUS, GAME_HEIGHT, PLAYER_HIT_RADIUS } from '../config'
import { BULLET_SCALE } from '../graphics/gearSprites'

type Shot = {
  image: Phaser.GameObjects.Image
  x: number
  y: number
  prevY: number
  active: boolean
  scored: boolean
}

const HIT = BULLET_RADIUS + PLAYER_HIT_RADIUS

export class Bullets {
  private readonly shots: Shot[] = []

  constructor(private readonly scene: Phaser.Scene) {}

  flying() {
    return this.shots.some((shot) => shot.active)
  }

  clear() {
    for (const shot of this.shots) this.retire(shot)
  }

  spawn(x: number) {
    const shot = this.shots.find((item) => !item.active) ?? this.make()
    shot.active = true
    shot.scored = false
    shot.x = x
    shot.y = -36
    shot.prevY = -36
    shot.image.setVisible(true).setPosition(x, -36).setRotation(0)
  }

  update(dt: number, scroll: number, extra = BULLET_EXTRA_SPEED) {
    const vy = scroll + extra
    for (const shot of this.shots) {
      if (!shot.active) continue
      shot.prevY = shot.y
      shot.y += vy * dt
      shot.image.setPosition(shot.x, shot.y)
      if (shot.y > GAME_HEIGHT + 50) this.retire(shot)
    }
  }

  takeHit(px: number, py: number) {
    for (const shot of this.shots) {
      if (!shot.active) continue
      const dx = shot.x - px
      const dy = shot.y - py
      const crossed = shot.prevY < py && shot.y >= py && Math.abs(dx) <= HIT
      if (dx * dx + dy * dy <= HIT * HIT || crossed) {
        this.retire(shot)
        return true
      }
    }
    return false
  }

  collectPassed(py: number) {
    let count = 0
    for (const shot of this.shots) {
      if (!shot.active || shot.scored) continue
      if (shot.y > py + 40) {
        shot.scored = true
        count += 1
      }
    }
    return count
  }

  private make() {
    const image = this.scene.add.image(0, 0, 'bullet').setDepth(16).setScale(BULLET_SCALE).setVisible(false)
    const shot: Shot = { image, x: 0, y: 0, prevY: 0, active: false, scored: false }
    this.shots.push(shot)
    return shot
  }

  private retire(shot: Shot) {
    shot.active = false
    shot.image.setVisible(false)
  }
}
