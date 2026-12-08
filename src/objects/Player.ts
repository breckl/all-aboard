import Phaser from 'phaser'
import {
  GAME_WIDTH,
  HOP_LIFT,
  HOP_MS,
  PLAYER_HALF,
  PLAYER_SPEED,
  TRAIN_LEFT,
  TRAIN_RIGHT,
  playerY,
  prefersReducedMotion,
} from '../config'

export class Player {
  x: number
  y = playerY()
  hopping = false
  alive = true
  readonly sprite: Phaser.GameObjects.Sprite
  readonly shadow: Phaser.GameObjects.Image
  private hopLeft = 0
  private lift = 0
  private squash = 1
  private aiming = false

  constructor(scene: Phaser.Scene) {
    this.x = (TRAIN_LEFT + TRAIN_RIGHT) / 2
    this.shadow = scene.add.image(this.x, this.y + 8, 'shadow').setDepth(19)
    this.sprite = scene.add.sprite(this.x, this.y, 'cowboy-run', 0).setDepth(20).setOrigin(0.5, RUN_ORIGIN_Y)
    this.sprite.on('animationcomplete-cowboy-shoot', () => {
      if (this.aiming && !this.sprite.anims.isPlaying) this.sprite.setFrame(0)
    })
    // Stay still until the level countdown finishes.
    this.place()
  }

  /** Top-down aim pose used for target practice. */
  aim() {
    this.aiming = true
    this.sprite.anims.stop()
    this.sprite.setTexture('cowboy-shoot', 0).setOrigin(0.5, SHOOT_ORIGIN_Y)
    this.place()
  }

  /** Side-view run pose on the train (animation starts via startRunning). */
  run() {
    this.aiming = false
    this.sprite.anims.stop()
    this.sprite.setTexture('cowboy-run', 0).setOrigin(0.5, RUN_ORIGIN_Y)
    this.place()
  }

  /** Begin the run cycle after a level intro countdown. */
  startRunning() {
    if (this.aiming || prefersReducedMotion()) return
    this.sprite.play('cowboy-run')
  }

  /** Freeze on a still frame during level intros. */
  stopRunning() {
    if (this.aiming) return
    this.sprite.anims.stop()
    this.sprite.setTexture('cowboy-run', 0).setOrigin(0.5, RUN_ORIGIN_Y)
    this.place()
  }

  /** Play the raise, flash, and smoke frames once. */
  shoot() {
    if (!this.aiming || prefersReducedMotion()) return
    if (!this.sprite.scene.anims.exists('cowboy-shoot')) return
    this.sprite.play('cowboy-shoot')
  }

  /** Where the bullet leaves the raised gun. */
  muzzle() {
    return {
      x: this.sprite.x + SHOOT_MUZZLE_X * this.sprite.scaleX,
      y: this.sprite.y - SHOOT_MUZZLE_Y * this.sprite.scaleY,
    }
  }

  tryJump() {
    if (!this.alive || this.hopping) return false
    this.hopping = true
    this.hopLeft = HOP_MS
    this.freezeRun()
    return true
  }

  /** Start a hop even if one is already playing, so a fast tap still shows. */
  hop() {
    if (!this.alive) return
    this.hopping = true
    this.hopLeft = HOP_MS
    this.freezeRun()
  }

  setY(y: number) {
    this.y = y
    this.place()
  }

  update(
    dt: number,
    left: boolean,
    right: boolean,
    nudge: number,
    stayOnRoof = true,
    speedScale = 1,
  ) {
    if (!this.alive) return

    let dir = 0
    if (left) dir -= 1
    if (right) dir += 1

    const minX = stayOnRoof ? TRAIN_LEFT + PLAYER_HALF : PLAYER_HALF
    const maxX = stayOnRoof ? TRAIN_RIGHT - PLAYER_HALF : GAME_WIDTH - PLAYER_HALF
    const step = dir * PLAYER_SPEED * speedScale * dt + nudge * 48
    this.x = Phaser.Math.Clamp(this.x + step, minX, maxX)

    if (this.hopping) {
      this.hopLeft -= dt * 1000
      const t = 1 - Math.max(this.hopLeft, 0) / HOP_MS
      this.lift = Math.sin(Math.max(0, Math.min(1, t)) * Math.PI) * HOP_LIFT
      if (this.hopLeft <= 0) {
        this.hopping = false
        this.lift = 0
        this.squash = 0.8
        this.resumeRun()
      }
    }

    if (this.squash < 1) this.squash = Math.min(1, this.squash + dt * 3.2)

    this.place()
  }

  private place() {
    const rise = this.lift
    const feet = this.y - rise + 22
    this.sprite.setPosition(this.x, feet)
    const scale = this.aiming ? SHOOT_SCALE : RUN_SCALE
    // Grow with hop height so the jump reads clearly (feet stay planted via origin).
    const hopGrow = 1 + (rise / HOP_LIFT) * JUMP_SCALE_BOOST
    const wide = scale * (1 + (1 - this.squash) * 0.12) * hopGrow
    this.sprite.setScale(wide, scale * this.squash * hopGrow)
    const shadowScale = 1 - (rise / HOP_LIFT) * 0.6
    this.shadow.setPosition(this.x, feet + 6)
    this.shadow.setScale(shadowScale, shadowScale * 0.9)
  }

  /** Hold the current run frame so the legs stop mid-air. */
  private freezeRun() {
    if (this.aiming || prefersReducedMotion()) return
    if (this.sprite.anims.isPlaying) this.sprite.anims.pause()
  }

  private resumeRun() {
    if (this.aiming || prefersReducedMotion()) return
    if (this.sprite.anims.isPaused) this.sprite.anims.resume()
    else this.sprite.play('cowboy-run', true)
  }
}

const RUN_SCALE = 0.62
const RUN_ORIGIN_Y = 0.965
/** Extra size at the top of a train hop — timing unchanged, only the draw scale. */
const JUMP_SCALE_BOOST = 0.38
/** Top-down sheet is taller because the muzzle flash sits above the hat. */
const SHOOT_SCALE = 0.5
const SHOOT_ORIGIN_Y = 368 / 376
/** Gun tip on the ready frame, in pixels from the sprite origin. */
const SHOOT_MUZZLE_X = 49
const SHOOT_MUZZLE_Y = 213
