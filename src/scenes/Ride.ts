import Phaser from 'phaser'
import { FONT, GAME_HEIGHT, GAME_WIDTH, HURT_SEC, LEVEL_TWO_PAUSE_MS, LIVES, prefersReducedMotion } from '../config'
import { consumeJump } from '../controls'
import { paintRideHorizon, type RideHorizon } from '../graphics/sideDesert'
import {
  announce,
  hideHint,
  hideLevel,
  livesLeft,
  releaseInput,
  resetFront,
  saveProgress,
  setHandlers,
  type LevelId,
  setLives,
  setScore,
  showLevel,
  showPaused,
  showRide,
} from '../ui'

const GROUND = GAME_HEIGHT - 260
const HORSE_X = 168
const HORSE_SCALE = 0.75
const SCROLL = 280
const SKY_SCROLL = 0.06
const BUTTE_SCROLL = 0.14
const HOP_MS = 760
const HOP_LIFT = 155

type Kind = 'barrel' | 'bush' | 'rock'

type Obstacle = {
  kind: Kind
  worldX: number
  reach: number
  clear: number
  image: Phaser.GameObjects.Image
  hit: boolean
}

/** Small barrels and a rock cost one life. The green bush still ends the ride. */
const RIDE_OBSTACLES: { kind: Kind; key: string; scale: number }[] = [
  { kind: 'barrel', key: 'prop-round', scale: 0.72 },
  { kind: 'barrel', key: 'prop-mini', scale: 0.78 },
  { kind: 'bush', key: 'prop-agave', scale: 0.7 },
  { kind: 'rock', key: 'prop-redrock', scale: 0.55 },
]

const FIRST_AT = 820
const GAP = 580

export class Ride extends Phaser.Scene {
  private score = 0
  private ended = false
  private paused = false
  private showingLevel = false
  private reduced = false
  private scroll = 0
  private hopLeft = 0
  private lift = 0
  private hinted = true
  private lives = LIVES
  private hurt = 0
  private nextAt = FIRST_AT
  private nextObstacle = 0
  private horse!: Phaser.GameObjects.Sprite
  private horizon!: RideHorizon
  private obstacles: Obstacle[] = []
  private pool: Obstacle[] = []

  constructor() {
    super('Ride')
  }

  init(data: { score?: number }) {
    this.score = data.score ?? 0
  }

  create() {
    this.ended = false
    this.paused = true
    this.showingLevel = true
    this.reduced = prefersReducedMotion()
    this.scroll = 0
    this.hopLeft = 0
    this.lift = 0
    this.hinted = true
    this.lives = LIVES
    this.hurt = 0
    this.nextAt = FIRST_AT
    this.nextObstacle = 0
    this.obstacles = []
    this.pool = []
    this.horizon = paintRideHorizon(this, { width: GAME_WIDTH, ground: GROUND, bottom: GAME_HEIGHT })
    this.ensureAhead()

    if (!this.anims.exists('horse-gallop')) {
      this.anims.create({
        key: 'horse-gallop',
        frames: this.anims.generateFrameNumbers('horse-run', { start: 0, end: 3 }),
        frameRate: 10,
        repeat: -1,
      })
    }
    this.horse = this.add.sprite(HORSE_X, GROUND, 'horse-run', 0).setOrigin(0.5, 1).setScale(HORSE_SCALE).setDepth(6)
    this.horse.play('horse-gallop')
    setScore(this.score)
    saveProgress({ lastLevel: 6 })
    setHandlers({
      onTogglePause: () => this.togglePause(),
      onFront: () => this.goFront(),
      onJumpLevel: (level) => this.jumpFromPause(level),
    })
    this.events.once('shutdown', () => releaseInput())
    showLevel('Level 6', 'keep riding. a cactus or a rock costs one life', true)
    this.time.delayedCall(LEVEL_TWO_PAUSE_MS, () => this.beginRide())
  }

  private beginRide() {
    if (this.ended) return
    this.showingLevel = false
    this.paused = false
    hideLevel()
    showRide(true)
    setLives(this.lives)
  }

  update(_time: number, delta: number) {
    if (this.ended || this.paused) return
    const dt = Math.min(delta, 32) / 1000
    const step = SCROLL * dt
    this.scroll += step
    this.ensureAhead()
    this.horizon.sky.tilePositionX += step * SKY_SCROLL
    this.horizon.buttes.tilePositionX += step * BUTTE_SCROLL

    if (consumeJump() && this.hopLeft <= 0) {
      this.hopLeft = HOP_MS
      if (this.hinted) {
        this.hinted = false
        hideHint()
      }
    }
    if (this.hopLeft > 0) {
      this.hopLeft -= dt * 1000
      const t = 1 - Math.max(this.hopLeft, 0) / HOP_MS
      this.lift = Math.sin(Math.max(0, Math.min(1, t)) * Math.PI) * HOP_LIFT
      if (this.hopLeft <= 0) this.lift = 0
    }
    if (this.hopLeft > 0) {
      if (!this.horse.anims.isPaused) this.horse.anims.pause()
    } else if (this.horse.anims.isPaused) {
      this.horse.anims.resume()
    }

    this.horse.setY(Math.round(GROUND - this.lift))
    if (this.hurt > 0) {
      this.hurt = Math.max(0, this.hurt - dt)
      if (this.hurt === 0) this.horse.clearTint()
    }

    let bush = false
    const still: Obstacle[] = []
    for (const obstacle of this.obstacles) {
      const screenX = obstacle.worldX - this.scroll
      if (screenX < -160) {
        obstacle.image.setVisible(false)
        this.pool.push(obstacle)
        continue
      }
      still.push(obstacle)
      obstacle.image.setX(screenX)
      const overlapping = Math.abs(screenX - HORSE_X) < obstacle.reach
      if (overlapping && this.lift < obstacle.clear) {
        if (obstacle.kind === 'bush') bush = true
        else if (!obstacle.hit) this.sting(obstacle)
      }
    }
    this.obstacles = still
    if (this.ended) return
    if (bush) this.finish('bush')
  }

  private ensureAhead() {
    const horizon = this.scroll + GAME_WIDTH + 400
    while (this.nextAt <= horizon) {
      const prop = RIDE_OBSTACLES[this.nextObstacle % RIDE_OBSTACLES.length]
      this.spawn(prop, this.nextAt)
      this.nextObstacle += 1
      this.nextAt += GAP
    }
  }

  private spawn(prop: (typeof RIDE_OBSTACLES)[number], worldX: number) {
    let obstacle = this.pool.pop()
    if (!obstacle) {
      const image = this.add.image(0, GROUND, prop.key).setOrigin(0.5, 1).setDepth(4)
      obstacle = { kind: prop.kind, worldX, reach: 0, clear: 0, image, hit: false }
    }
    obstacle.kind = prop.kind
    obstacle.worldX = worldX
    obstacle.hit = false
    obstacle.image.setTexture(prop.key).setScale(prop.scale).setVisible(true).setX(worldX - this.scroll)
    obstacle.reach = obstacle.image.displayWidth * 0.42
    obstacle.clear = obstacle.image.displayHeight
    this.obstacles.push(obstacle)
  }

  private sting(obstacle: Obstacle) {
    obstacle.hit = true
    this.lives -= 1
    setLives(this.lives)
    this.hurt = HURT_SEC
    this.horse.setTint(0xff8b7a)
    if (!this.reduced) this.cameras.main.shake(120, 0.004)
    const name = obstacle.kind === 'rock' ? 'Rock' : 'Cactus'
    if (this.lives <= 0) {
      announce(`${name}. 0 lives left.`)
      this.finish(obstacle.kind === 'rock' ? 'rock' : 'cactus')
      return
    }
    announce(`${name}. ${livesLeft(this.lives)}`)
  }

  private finish(reason: 'cactus' | 'bush' | 'rock') {
    if (this.ended) return
    this.ended = true
    releaseInput()
    hideHint()
    const message = reason === 'cactus' ? 'Cactus!' : reason === 'rock' ? 'Rock!' : 'Bush!'
    const text = this.add
      .text(HORSE_X, GROUND - 200, message, {
        fontFamily: FONT,
        fontSize: '32px',
        color: '#1c140c',
      })
      .setOrigin(0.5)
      .setDepth(8)
    if (!this.reduced) {
      this.tweens.add({ targets: text, y: text.y - 24, alpha: 0, duration: 500 })
    }
    this.time.delayedCall(700, () => {
      this.scene.start('GameOver', { score: this.score, reason })
    })
  }

  private jumpFromPause(level: LevelId) {
    if (this.ended) return
    this.ended = true
    releaseInput()
    if (this.scene.isPaused()) this.scene.resume()
    if (level === 6) this.scene.restart({ score: this.score })
    else if (level === 8) this.scene.start('Duel', { score: this.score })
    else if (level === 1) this.scene.start('Play')
    else this.scene.start('Play', { jumpLevel: level })
  }

  private goFront() {
    if (this.ended) return
    this.ended = true
    releaseInput()
    resetFront()
    if (this.scene.isPaused()) this.scene.resume()
    this.scene.start('Menu')
  }

  private togglePause() {
    if (this.ended || this.showingLevel) return
    this.paused = !this.paused
    if (this.paused) {
      releaseInput()
      this.scene.pause()
      showPaused()
    } else {
      this.scene.resume()
      showRide(false)
    }
  }
}
