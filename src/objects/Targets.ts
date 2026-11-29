import Phaser from 'phaser'
import { BULLET_RADIUS, TARGET_RADIUS, TRAIN_LEFT, TRAIN_RIGHT } from '../config'
import { BULLET_SCALE } from '../graphics/gearSprites'

type Mark = {
  image: Phaser.GameObjects.Image
  x: number
  y: number
  alive: boolean
  speed: number
  dir: number
}

type Shot = {
  image: Phaser.GameObjects.Image
  x: number
  y: number
  active: boolean
}

const HIT = BULLET_RADIUS + TARGET_RADIUS
const LANE_LEFT = TRAIN_LEFT + 44
const LANE_RIGHT = TRAIN_RIGHT - 44

export class Targets {
  private readonly marks: Mark[] = []
  private readonly shots: Shot[] = []

  constructor(private readonly scene: Phaser.Scene) {}

  remaining() {
    return this.marks.filter((mark) => mark.alive).length
  }

  /**
   * Four bullseyes on the roof.
   * Still targets stay put. Moving ones slide back and forth.
   * Quick is the same path, much faster.
   */
  place(pace: 'still' | 'move' | 'quick' = 'move') {
    this.clear()
    const span = LANE_RIGHT - LANE_LEFT
    const paceScale = pace === 'quick' ? 2.4 : pace === 'still' ? 0 : 1
    const lanes = [
      { y: 140, speed: 46, dir: -1, along: pace === 'still' ? 0.18 : 1 },
      { y: 260, speed: 32, dir: 1, along: pace === 'still' ? 0.82 : 0.15 },
      { y: 390, speed: 58, dir: -1, along: pace === 'still' ? 0.32 : 0.55 },
      { y: 510, speed: 24, dir: 1, along: pace === 'still' ? 0.7 : 0.3 },
    ]
    for (const lane of lanes) {
      const x = LANE_LEFT + span * lane.along
      const image = this.scene.add.image(x, lane.y, 'target').setDepth(14)
      this.marks.push({
        image,
        x,
        y: lane.y,
        alive: true,
        speed: lane.speed * paceScale,
        dir: lane.dir,
      })
    }
  }

  clear() {
    for (const mark of this.marks) {
      if (mark.image.active) mark.image.destroy()
    }
    this.marks.length = 0
    for (const shot of this.shots) {
      if (shot.image.active) shot.image.destroy()
    }
    this.shots.length = 0
  }

  shoot(x: number, y: number) {
    const shot = this.shots.find((item) => !item.active) ?? this.make()
    shot.active = true
    shot.x = x
    shot.y = y - 36
    shot.image.setVisible(true).setPosition(shot.x, shot.y).setRotation(Math.PI)
  }

  /** Moves shots up the train. Returns how many targets were hit. */
  update(dt: number, reduced: boolean) {
    this.drift(dt)
    let hits = 0
    for (const shot of this.shots) {
      if (!shot.active) continue
      shot.y -= 640 * dt
      shot.image.setPosition(shot.x, shot.y)
      for (const mark of this.marks) {
        if (!mark.alive) continue
        const dx = shot.x - mark.x
        const dy = shot.y - mark.y
        if (dx * dx + dy * dy > HIT * HIT) continue
        mark.alive = false
        this.pop(mark, reduced)
        shot.active = false
        shot.image.setVisible(false)
        hits += 1
        break
      }
      if (shot.active && shot.y < -40) {
        shot.active = false
        shot.image.setVisible(false)
      }
    }
    return hits
  }

  private drift(dt: number) {
    for (const mark of this.marks) {
      if (!mark.alive) continue
      mark.x += mark.dir * mark.speed * dt
      if (mark.x <= LANE_LEFT) {
        mark.x = LANE_LEFT
        mark.dir = 1
      } else if (mark.x >= LANE_RIGHT) {
        mark.x = LANE_RIGHT
        mark.dir = -1
      }
      mark.image.setPosition(mark.x, mark.y)
    }
  }

  private make() {
    const image = this.scene.add.image(0, 0, 'bullet').setDepth(18).setScale(BULLET_SCALE * 0.5).setVisible(false)
    const shot: Shot = { image, x: 0, y: 0, active: false }
    this.shots.push(shot)
    return shot
  }

  private pop(mark: Mark, reduced: boolean) {
    if (reduced) {
      mark.image.destroy()
      return
    }
    this.scene.tweens.add({
      targets: mark.image,
      scale: 1.35,
      alpha: 0,
      duration: 180,
      onComplete: () => mark.image.destroy(),
    })
  }
}
