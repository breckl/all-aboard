import Phaser from 'phaser'
import {
  FONT,
  GAME_HEIGHT,
  GAME_WIDTH,
  GOLD_CHANCE,
  GOLD_POINTS,
  HURT_SEC,
  LEVEL_TWO_PAUSE_MS,
  LIVES,
  prefersReducedMotion,
} from '../config'
import { pauseMusic, playMusic, resumeMusic, stopMusic } from '../audio'
import { consumeJump } from '../controls'
import { paintRideHorizon, type RideHorizon } from '../graphics/sideDesert'
import {
  announce,
  hideHint,
  hideLevel,
  livesLeft,
  markLevelCleared,
  releaseInput,
  resetFront,
  saveProgress,
  setHandlers,
  type LevelId,
  setLives,
  setScore,
  showGoldFound,
  showLevel,
  showPaused,
  showResumeCountdown,
  setRideProgress,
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
const CLEARS_TO_WIN = 10
const CLEAR_POINTS = 5
/** Spacing stays jumpable; each hazard gets a slightly different gap. */
const GAP_CHOICES = [520, 560, 600, 640, 680]

type Kind = 'barrel' | 'bush' | 'rock'

type Obstacle = {
  kind: Kind
  worldX: number
  reach: number
  clear: number
  image: Phaser.GameObjects.Image
  hit: boolean
  scored: boolean
}

/** Three mid-row cacti and the 4th rock from the desert sheet. Each hit costs one life. */
const RIDE_OBSTACLES: { kind: Kind; key: string; scale: number }[] = [
  { kind: 'barrel', key: 'prop-pear', scale: 0.7 },
  { kind: 'barrel', key: 'prop-barrel', scale: 0.68 },
  { kind: 'barrel', key: 'prop-round', scale: 0.72 },
  { kind: 'rock', key: 'prop-outcrop', scale: 0.58 },
]

const FIRST_AT = 820
const GOLD_SCALE = 0.11
/** Mid-run placement between early hazard gaps. */
const GOLD_AT = FIRST_AT + GAP_CHOICES[0] * 3 + 260

type RideGold = {
  worldX: number
  image: Phaser.GameObjects.Image
  glow?: Phaser.Tweens.Tween
}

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
  private clears = 0
  private horse!: Phaser.GameObjects.Sprite
  private horizon!: RideHorizon
  private obstacles: Obstacle[] = []
  private pool: Obstacle[] = []
  private gold: RideGold | null = null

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
    this.clears = 0
    this.obstacles = []
    this.pool = []
    this.clearGold()
    this.horizon = paintRideHorizon(this, { width: GAME_WIDTH, ground: GROUND, bottom: GAME_HEIGHT })
    this.ensureAhead()
    this.maybeSpawnGold()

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
      onForceGold: () => this.forceGoldNow(),
    })
    this.events.once('shutdown', () => {
      releaseInput()
      stopMusic()
    })
    setRideProgress(0, CLEARS_TO_WIN)
    showLevel('Keep Riding', 'Clear 10 hazards.')
    this.time.delayedCall(LEVEL_TWO_PAUSE_MS, () => this.beginRide())
  }

  private beginRide() {
    if (this.ended) return
    this.showingLevel = false
    this.paused = false
    hideLevel()
    showRide(true)
    setLives(this.lives)
    setRideProgress(this.clears, CLEARS_TO_WIN)
    playMusic(this, 'music-1')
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
      if (!obstacle.hit && !obstacle.scored && screenX < HORSE_X - obstacle.reach) {
        this.scoreHazard(obstacle)
      }
    }
    this.obstacles = still
    if (this.ended) return
    if (bush) this.fail('bush')
    if (this.ended) return
    this.tickGold()
  }

  private maybeSpawnGold() {
    if (Math.random() >= GOLD_CHANCE) return
    this.spawnGoldAt(GOLD_AT)
  }

  private spawnGoldAt(worldX: number) {
    this.clearGold()
    if (!this.textures.exists('gold-bar')) return false
    const image = this.add
      .image(worldX - this.scroll, GROUND - 36, 'gold-bar')
      .setOrigin(0.5, 1)
      .setScale(GOLD_SCALE)
      .setDepth(7)
    let glow: Phaser.Tweens.Tween | undefined
    if (!this.reduced) {
      glow = this.tweens.add({
        targets: image,
        scale: GOLD_SCALE * 1.12,
        alpha: 0.82,
        duration: 420,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      })
    }
    this.gold = { worldX, image, glow }
    announce('Legendary gold bar ahead on the trail.')
    return true
  }

  private forceGoldNow() {
    if (this.ended || this.paused || this.showingLevel) return
    const worldX = this.scroll + HORSE_X + 120
    if (this.spawnGoldAt(worldX)) announce('Legendary gold bar ahead. Run into it.')
  }

  private clearGold() {
    if (!this.gold) return
    this.gold.glow?.stop()
    if (this.gold.image.active) this.gold.image.destroy()
    this.gold = null
  }

  private tickGold() {
    const bar = this.gold
    if (!bar || !bar.image.active) return
    const screenX = bar.worldX - this.scroll
    bar.image.setX(screenX)
    if (screenX < -160) {
      this.clearGold()
      return
    }
    const reach = 48
    if (Math.abs(screenX - HORSE_X) > reach) return
    if (this.lift > 90) return
    this.collectGold()
  }

  private collectGold() {
    if (this.ended || !this.gold) return
    this.clearGold()
    this.score += GOLD_POINTS
    setScore(this.score)
    saveProgress({ score: this.score, hasGold: true })
    announce('Legendary gold bar. Plus 1500 points.')
    this.paused = true
    releaseInput()
    pauseMusic()
    this.scene.pause()
    showGoldFound(() => {
      if (this.ended) return
      this.paused = false
      if (this.scene.isPaused()) this.scene.resume()
      resumeMusic()
      showRide(false)
    })
  }

  private ensureAhead() {
    const horizon = this.scroll + GAME_WIDTH + 400
    while (this.nextAt <= horizon) {
      const prop = RIDE_OBSTACLES[this.nextObstacle % RIDE_OBSTACLES.length]
      this.spawn(prop, this.nextAt)
      this.nextObstacle += 1
      this.nextAt += GAP_CHOICES[this.nextObstacle % GAP_CHOICES.length]
    }
  }

  private spawn(prop: (typeof RIDE_OBSTACLES)[number], worldX: number) {
    let obstacle = this.pool.pop()
    if (!obstacle) {
      const image = this.add.image(0, GROUND, prop.key).setOrigin(0.5, 1).setDepth(4)
      obstacle = { kind: prop.kind, worldX, reach: 0, clear: 0, image, hit: false, scored: false }
    }
    obstacle.kind = prop.kind
    obstacle.worldX = worldX
    obstacle.hit = false
    obstacle.scored = false
    obstacle.image.setTexture(prop.key).setScale(prop.scale).setVisible(true).setX(worldX - this.scroll)
    obstacle.reach = obstacle.image.displayWidth * 0.42
    obstacle.clear = obstacle.image.displayHeight
    this.obstacles.push(obstacle)
  }

  private scoreHazard(obstacle: Obstacle) {
    obstacle.scored = true
    this.clears += 1
    this.score += CLEAR_POINTS
    setScore(this.score)
    setRideProgress(this.clears, CLEARS_TO_WIN)
    saveProgress({ score: this.score })
    const left = CLEARS_TO_WIN - this.clears
    if (left <= 0) {
      announce(`Cleared ${CLEARS_TO_WIN}. Score ${this.score}.`)
      this.win()
      return
    }
    if (left === 10 || left === 5 || left === 1) {
      announce(`Hazard clear. ${left} left. Score ${this.score}.`)
    }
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
      this.fail(obstacle.kind === 'rock' ? 'rock' : 'cactus')
      return
    }
    announce(`${name}. ${livesLeft(this.lives)}`)
  }

  private win() {
    if (this.ended) return
    this.ended = true
    releaseInput()
    hideHint()
    this.clearGold()
    setRideProgress(CLEARS_TO_WIN, CLEARS_TO_WIN)
    markLevelCleared(6)
    this.lives = LIVES
    setLives(this.lives)
    const text = this.add
      .text(HORSE_X, GROUND - 200, 'Clear!', {
        fontFamily: FONT,
        fontSize: '32px',
        color: '#1c140c',
      })
      .setOrigin(0.5)
      .setDepth(8)
    if (!this.reduced) {
      this.tweens.add({ targets: text, y: text.y - 24, alpha: 0, duration: 500 })
    }
    this.time.delayedCall(900, () => {
      if (this.scene.isPaused()) this.scene.resume()
      this.scene.start('Play', { jumpLevel: 7 as LevelId, score: this.score })
    })
  }

  private fail(reason: 'cactus' | 'bush' | 'rock') {
    if (this.ended) return
    this.ended = true
    releaseInput()
    hideHint()
    this.clearGold()
    setRideProgress(null)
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
    setRideProgress(null)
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
    setRideProgress(null)
    resetFront()
    if (this.scene.isPaused()) this.scene.resume()
    this.scene.start('Menu')
  }

  private togglePause() {
    if (this.ended || this.showingLevel) return
    if (!document.getElementById('gold-card')?.hidden) return
    if (!this.paused) {
      this.paused = true
      releaseInput()
      pauseMusic()
      this.scene.pause()
      showPaused()
      return
    }
    this.showingLevel = true
    showResumeCountdown(() => {
      if (this.ended) return
      this.showingLevel = false
      this.paused = false
      this.scene.resume()
      resumeMusic()
      showRide(false)
    })
  }
}
