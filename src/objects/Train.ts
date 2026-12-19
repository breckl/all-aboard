import Phaser from 'phaser'
import {
  BASE_SCROLL,
  BOMB_BLAST,
  BOMB_STEP,
  CHASE_REAR_RATIO,
  FONT,
  GAME_HEIGHT,
  GAP_EDGE,
  GOLD_CHANCE,
  PLAYER_HIT_RADIUS,
  TRAIN_LEFT,
  TRAIN_WIDTH,
  LEVEL_THREE_GAP_LIMIT,
  closeGap,
  gapSize,
  levelThreeGap,
  prefersReducedMotion,
} from '../config'
import { BOMB_ORIGIN_Y, BOMB_SCALE, MEDKIT_SCALE } from '../graphics/gearSprites'

/** Shortest roof between gaps. The screen is 1080px tall. */
const MIN_CAR = 530
const CAR_VARIATION = 140
/** Every other car is a longer one. */
const LONG_CAR = 560
const LONG_CAR_VARIATION = 260

/** Legendary bar is a 1024px sheet; keep it a touch bigger than a med kit. */
const GOLD_SCALE = 0.2
import { drawCar, drawCoupler } from '../graphics/textures'

/** The bomb sprite origin is the round body, so the ring uses the same point. */
const BOMB_CENTER = 0

export type Segment = {
  kind: 'car' | 'gap'
  y: number
  h: number
  view?: Phaser.GameObjects.Container
  /** Roof color chosen when the car is first built. Kept when the car is redrawn. */
  variant?: number
  cleared: boolean
  armed?: boolean
  hasKit?: boolean
  hasGold?: boolean
}

type Bomb = {
  seg: Segment
  localX: number
  localY: number
  ring: Phaser.GameObjects.Graphics
  icon: Phaser.GameObjects.Image
  label: Phaser.GameObjects.Text
  /** Seconds left once the bomb is on screen. Null until then. */
  left: number | null
  step: number
}

type Kit = {
  seg: Segment
  localX: number
  localY: number
  icon: Phaser.GameObjects.Image
}

type Gold = {
  seg: Segment
  localX: number
  localY: number
  icon: Phaser.GameObjects.Image
  glow?: Phaser.Tweens.Tween
}

const BOMB_TIME = BOMB_STEP * 3

export class Train {
  readonly segments: Segment[] = []
  private gapsSpawned = 0
  private bombsOn = false
  private levelThree = false
  private still = false
  private carsMade = 0
  private kitQuota = 0
  private kitsPlaced = 0
  /** Skip attaching kits to the next few generated cars (keeps them off the start). */
  private kitSkipCars = 0
  private readonly bombs: Bomb[] = []
  private readonly kits: Kit[] = []
  private gold: Gold | null = null

  constructor(private readonly scene: Phaser.Scene, chase = false) {
    if (chase) {
      const rear = GAME_HEIGHT * CHASE_REAR_RATIO
      const carH = 900
      this.segments.push(this.makeCar(rear - carH, carH))
      return
    }

    const top = 16
    const bottom = GAME_HEIGHT + 160
    this.segments.push(this.makeCar(top, bottom - top))
    this.fillAhead(230)
  }

  /** Bottom edge of the rearmost car. */
  rearY() {
    let rear = -Infinity
    for (const seg of this.segments) {
      if (seg.kind !== 'car') continue
      rear = Math.max(rear, seg.y + seg.h)
    }
    return rear
  }

  shift(dy: number) {
    for (const seg of this.segments) {
      seg.y += dy
      if (seg.view) seg.view.y = Math.round(seg.y)
    }
  }

  /** Halve the roof in front of the player so the next gap is half as far away. */
  closeUp(atY: number) {
    const car = this.segments.find((seg) => seg.kind === 'car' && atY >= seg.y && atY <= seg.y + seg.h)
    if (!car) return
    const cut = (atY - car.y) / 2
    if (cut < 40) return
    const oldTop = car.y
    const y = car.y + cut
    const h = car.h - cut
    car.view?.destroy()
    const view = drawCar(this.scene, TRAIN_WIDTH, h, car.variant ?? 0)
    view.setPosition(TRAIN_LEFT, Math.round(y)).setDepth(10)
    car.y = y
    car.h = h
    car.view = view
    for (const seg of this.segments) {
      if (seg === car || seg.y + seg.h > oldTop + 2) continue
      seg.y += cut
      if (seg.view) seg.view.y = Math.round(seg.y)
    }
  }

  kindAt(y: number): 'car' | 'gap' {
    for (const seg of this.segments) {
      if (seg.kind !== 'car') continue
      if (y >= seg.y - GAP_EDGE && y <= seg.y + seg.h + GAP_EDGE) return 'car'
    }
    const inside = this.segments.some((seg) => y >= seg.y && y < seg.y + seg.h)
    return inside ? 'gap' : 'car'
  }

  /** How many gaps have fully passed under the player. */
  collectCleared(y: number) {
    let count = 0
    for (const seg of this.segments) {
      if (seg.kind !== 'gap' || seg.cleared) continue
      if (seg.y > y) {
        seg.cleared = true
        count += 1
      }
    }
    return count
  }

  gapAheadOf(y: number) {
    return this.segments.some((seg) => seg.kind === 'gap' && seg.y + seg.h < y && seg.y > -20)
  }

  /** Pull cars that are still ahead close enough to jump, then arm Level 3 hazards. */
  beginLevelThree(playerY: number, scroll: number) {
    this.levelThree = true
    this.tightenAhead(playerY, scroll)
    this.enableBombs(playerY, scroll)
  }

  isStill() {
    return this.still
  }

  /** One car covering the screen. Nothing ahead of it, and nothing scrolls. */
  beginLevelFour() {
    this.leaveLevelThree()
    this.still = true
    this.levelThree = false
    for (const seg of this.segments) seg.view?.destroy()
    this.segments.length = 0
    this.gapsSpawned = 0
    const y = -160
    const h = GAME_HEIGHT + 420
    this.segments.push(this.makeCar(y, h))
  }

  /** Put a moving train back under the player after Level 4. */
  restoreMoving(playerY: number) {
    this.still = false
    this.leaveLevelThree()
    for (const seg of this.segments) seg.view?.destroy()
    this.segments.length = 0
    this.gapsSpawned = 2
    const ahead = 230
    const h = Math.max(MIN_CAR, ahead + 180)
    const y = playerY - ahead
    this.segments.push(this.makeCar(y, h))
    this.fillAhead(BASE_SCROLL)
  }

  /** Remove Level 3 bombs and med kits so an earlier level stays clear of them. */
  leaveLevelThree() {
    this.levelThree = false
    this.bombsOn = false
    for (const bomb of this.bombs) this.dropBomb(bomb)
    this.bombs.length = 0
    this.clearKits()
    this.clearGold()
    for (const seg of this.segments) {
      seg.armed = false
    }
  }

  /** After Level 3, some cars ahead of the player grow a bomb. */
  enableBombs(playerY: number, scroll: number) {
    this.bombsOn = true
    const farEnough = playerY - scroll * BOMB_TIME
    const ahead = this.segments
      .filter((seg) => seg.kind === 'car' && seg.y + seg.h < farEnough)
      .sort((a, b) => b.y - a.y)
    ahead.forEach((seg, index) => {
      if (index % 3 === 0) this.attachBomb(seg)
    })
  }

  /**
   * Place up to `count` med kits on cars ahead, skipping the near stretch so packs
   * sit in the middle and toward the end. Remaining quota fills as farther cars spawn.
   */
  beginKits(count: number, playerY: number) {
    this.clearKits()
    this.kitQuota = Math.max(0, count)
    this.kitsPlaced = 0
    this.kitSkipCars = 5
    if (this.kitQuota === 0) return
    const upcoming = this.segments
      .filter((seg) => seg.kind === 'car' && seg.y + seg.h < playerY - 40)
      .sort((a, b) => b.y - a.y)
    // Drop the nearest cars so nothing sits at the start of the stretch.
    const skip = Math.max(2, Math.floor(upcoming.length * 0.4))
    const pool = upcoming.slice(skip)
    if (pool.length === 0) return
    for (let n = 0; n < this.kitQuota; n++) {
      // Spread through middle → end (never index 0 of the near pool).
      const t = (n + 1) / (this.kitQuota + 1)
      const index = Math.min(pool.length - 1, Math.floor(pool.length * (0.35 + t * 0.65)))
      this.attachKit(pool[index])
    }
  }

  private clearKits() {
    for (const kit of this.kits) {
      if (kit.icon.active) kit.icon.destroy()
    }
    this.kits.length = 0
    this.kitQuota = 0
    this.kitsPlaced = 0
    this.kitSkipCars = 0
    for (const seg of this.segments) seg.hasKit = false
  }

  /**
   * 5% chance to place one legendary gold bar on the roof.
   * Returns true when a bar was placed.
   */
  beginGold(playerY: number) {
    if (Math.random() >= GOLD_CHANCE) return false
    return this.placeGold(playerY)
  }

  /** Always place a gold bar on the car under the player (or the next one). */
  placeGold(playerY: number) {
    this.clearGold()
    if (!this.scene.textures.exists('gold-bar')) return false
    // Prefer the car under the player so the bar is on screen immediately.
    const under = this.segments.find(
      (seg) => seg.kind === 'car' && seg.view && seg.y - 20 <= playerY && seg.y + seg.h + 20 >= playerY,
    )
    const ahead = this.segments
      .filter((seg) => seg.kind === 'car' && seg.view && seg.y + seg.h < playerY)
      .sort((a, b) => b.y - a.y)
    const anyCar = this.segments.filter((seg) => seg.kind === 'car' && seg.view).sort((a, b) => b.y - a.y)
    const target = under ?? ahead[0] ?? anyCar[0]
    if (!target?.view) return false
    const localY = under
      ? Phaser.Math.Clamp(playerY - target.y, 70, Math.max(80, target.h - 70))
      : Math.min(140, Math.max(80, target.h * 0.3))
    return this.attachGold(target, localY)
  }

  private clearGold() {
    if (!this.gold) return
    this.gold.glow?.stop()
    if (this.gold.icon.active) this.gold.icon.destroy()
    if (this.gold.seg) this.gold.seg.hasGold = false
    this.gold = null
  }

  /** Returns true when the player touches the gold bar. */
  tickGold(px: number, py: number) {
    const bar = this.gold
    if (!bar) return false
    if (!bar.seg.view?.active || !bar.icon.active) {
      this.clearGold()
      return false
    }
    const x = TRAIN_LEFT + bar.localX
    const y = bar.seg.y + bar.localY
    const reach = 56 + PLAYER_HIT_RADIUS
    if ((x - px) ** 2 + (y - py) ** 2 > reach * reach) return false
    bar.glow?.stop()
    bar.icon.destroy()
    bar.seg.hasGold = false
    this.gold = null
    return true
  }

  private attachGold(seg: Segment, localY: number) {
    if (this.gold || !seg.view) return false
    seg.hasGold = true
    const localX = TRAIN_WIDTH * 0.62
    const icon = this.scene.add.image(localX, localY, 'gold-bar').setScale(GOLD_SCALE).setDepth(30)
    seg.view.add(icon)
    let glow: Phaser.Tweens.Tween | undefined
    if (!prefersReducedMotion()) {
      glow = this.scene.tweens.add({
        targets: icon,
        scale: GOLD_SCALE * 1.14,
        alpha: 0.85,
        duration: 420,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      })
    }
    this.gold = { seg, localX, localY, icon, glow }
    return true
  }

  /**
   * Counts 3, 2, 1 only after the bomb scrolls into view.
   * Returns true when the player is inside the red circle as it blows.
   */
  tickBombs(dt: number, scroll: number, px: number, py: number, reduced: boolean) {
    let hit = false
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const bomb = this.bombs[i]
      if (!bomb.seg.view?.active || !bomb.icon.active) {
        this.dropBomb(bomb)
        this.bombs.splice(i, 1)
        continue
      }
      const worldY = bomb.seg.y + bomb.localY
      if (bomb.left === null) {
        if (worldY < -24) continue
        const travel = Math.max(BOMB_STEP, (py - worldY) / Math.max(scroll, 1))
        bomb.left = travel
        bomb.step = travel / 3
        bomb.label.setVisible(true).setText('3')
      }
      const left = bomb.left - dt
      bomb.left = left
      if (left <= 0) {
        const worldX = TRAIN_LEFT + bomb.localX
        const ringY = worldY + BOMB_CENTER
        const caught = (worldX - px) ** 2 + (ringY - py) ** 2 <= BOMB_BLAST ** 2
        this.explodeBomb(bomb, worldX, worldY, reduced)
        this.bombs.splice(i, 1)
        if (caught) hit = true
        continue
      }
      const shown = Math.min(3, Math.max(1, Math.ceil(left / bomb.step)))
      bomb.label.setText(String(shown))
    }
    return hit
  }

  /** Returns true when the player touches a med kit. */
  tickKits(px: number, py: number) {
    const reach = 36 + PLAYER_HIT_RADIUS
    for (let i = this.kits.length - 1; i >= 0; i--) {
      const kit = this.kits[i]
      if (!kit.seg.view?.active || !kit.icon.active) {
        this.kits.splice(i, 1)
        continue
      }
      const x = TRAIN_LEFT + kit.localX
      const y = kit.seg.y + kit.localY
      if ((x - px) ** 2 + (y - py) ** 2 <= reach * reach) {
        kit.icon.destroy()
        this.kits.splice(i, 1)
        return true
      }
    }
    return false
  }

  /** A gap is close enough that a new bullet would arrive with the jump. */
  gapNear(y: number) {
    return this.segments.some((seg) => {
      if (seg.kind !== 'gap') return false
      const bottom = seg.y + seg.h
      return bottom > y - 150 && seg.y < y + 30
    })
  }

  update(dt: number, scroll: number) {
    const dy = scroll * dt
    for (const seg of this.segments) {
      seg.y += dy
      if (seg.view) seg.view.y = Math.round(seg.y)
    }

    for (let i = this.segments.length - 1; i >= 0; i--) {
      const seg = this.segments[i]
      if (seg.y <= GAME_HEIGHT + 100) continue
      seg.view?.destroy()
      this.segments.splice(i, 1)
    }

    this.fillAhead(scroll)
  }

  private fillAhead(scroll: number) {
    if (this.still) return
    let guard = 0
    while (this.topEdge() > -320 && guard < 12) {
      guard += 1
      const top = this.topEdge()
      if (!Number.isFinite(top)) return
      const early = this.gapsSpawned < 2
      const close = !early && this.gapsSpawned % 2 === 0
      const gapH = this.levelThree ? levelThreeGap(scroll) : close ? closeGap(scroll) : gapSize(scroll, early)
      this.gapsSpawned += 1
      const gapY = top - gapH
      const link = drawCoupler(this.scene, gapH)
      link.setPosition(TRAIN_LEFT + TRAIN_WIDTH / 2, Math.round(gapY)).setDepth(9)
      this.segments.push({ kind: 'gap', y: gapY, h: gapH, view: link, cleared: false })
      const carH = close
        ? LONG_CAR + Math.random() * LONG_CAR_VARIATION
        : MIN_CAR + Math.random() * CAR_VARIATION
      this.segments.push(this.makeCar(top - gapH - carH, carH))
    }
  }

  /** Shrink gaps that have not reached the player yet. */
  private tightenAhead(playerY: number, scroll: number) {
    for (let guard = 0; guard < 24; guard += 1) {
      let gap: Segment | undefined
      for (const seg of this.segments) {
        if (seg.kind !== 'gap' || seg.h <= LEVEL_THREE_GAP_LIMIT) continue
        if (seg.y + seg.h >= playerY - 24) continue
        if (!gap || seg.y > gap.y) gap = seg
      }
      if (!gap) return
      const nextH = levelThreeGap(scroll)
      const delta = gap.h - nextH
      const oldTop = gap.y
      gap.h = nextH
      gap.y += delta
      gap.view?.destroy()
      const link = drawCoupler(this.scene, nextH)
      link.setPosition(TRAIN_LEFT + TRAIN_WIDTH / 2, Math.round(gap.y)).setDepth(9)
      gap.view = link
      for (const seg of this.segments) {
        if (seg === gap || seg.y + seg.h > oldTop + 2) continue
        seg.y += delta
        if (seg.view) seg.view.y = Math.round(seg.y)
      }
    }
  }

  private topEdge() {
    let top = Infinity
    for (const seg of this.segments) top = Math.min(top, seg.y)
    return top
  }

  private makeCar(y: number, h: number): Segment {
    const variant = Math.floor(Math.random() * 4)
    const view = drawCar(this.scene, TRAIN_WIDTH, h, variant)
    view.setPosition(TRAIN_LEFT, Math.round(y))
    view.setDepth(10)
    this.carsMade += 1
    const seg: Segment = { kind: 'car', y, h, view, cleared: false, variant }
    if (this.bombsOn && this.carsMade % 3 === 0) this.attachBomb(seg)
    if (this.kitSkipCars > 0) this.kitSkipCars -= 1
    else if (this.kitsPlaced < this.kitQuota && this.carsMade % 4 === 0) this.attachKit(seg)
    return seg
  }

  private attachBomb(seg: Segment) {
    if (seg.armed || !seg.view || seg.h < 140) return
    seg.armed = true
    const localX = TRAIN_WIDTH * Phaser.Math.FloatBetween(0.32, 0.68)
    const localY = Phaser.Math.FloatBetween(90, Math.max(110, seg.h - 90))
    const ring = this.dangerRing(localX, localY)
    const icon = this.scene.add
      .image(localX, localY, 'bomb')
      .setOrigin(0.5, BOMB_ORIGIN_Y)
      .setScale(BOMB_SCALE)
    const label = this.scene.add
      .text(localX, localY + 6, '3', {
        fontFamily: FONT,
        fontSize: '30px',
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setVisible(false)
    seg.view.add([ring, icon, label])
    this.bombs.push({ seg, localX, localY, ring, icon, label, left: null, step: BOMB_STEP })
  }

  /** Dark red blast circle, centered on the bomb and pulsing toward clear. */
  private dangerRing(localX: number, localY: number) {
    const ring = this.scene.add.graphics()
    ring.fillStyle(0x8a1016, 0.72)
    ring.fillCircle(localX, localY + BOMB_CENTER, BOMB_BLAST)
    if (!prefersReducedMotion()) {
      this.scene.tweens.add({
        targets: ring,
        alpha: 0,
        duration: 400,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      })
    }
    return ring
  }

  private dropBomb(bomb: Bomb) {
    if (bomb.ring.active) bomb.ring.destroy()
    if (bomb.icon.active) bomb.icon.destroy()
    if (bomb.label.active) bomb.label.destroy()
  }

  private attachKit(seg: Segment) {
    if (this.kitsPlaced >= this.kitQuota) return
    if (seg.hasKit || !seg.view || seg.h < 120) return
    seg.hasKit = true
    this.kitsPlaced += 1
    const localX = 52
    const localY = Phaser.Math.FloatBetween(100, Math.max(120, seg.h - 100))
    const icon = this.scene.add.image(localX, localY, 'medkit').setScale(MEDKIT_SCALE)
    seg.view.add(icon)
    this.kits.push({ seg, localX, localY, icon })
  }

  private explodeBomb(bomb: Bomb, x: number, y: number, reduced: boolean) {
    this.dropBomb(bomb)
    const cx = x
    const cy = y + BOMB_CENTER
    const boom = this.scene.add
      .image(cx, cy, 'bomb')
      .setOrigin(0.5, BOMB_ORIGIN_Y)
      .setScale(BOMB_SCALE)
      .setDepth(24)
      .setTint(0xff5a1f)
    const flash = this.scene.add.image(cx, cy, 'puff').setDepth(23).setTint(0x8a1016).setScale(7).setAlpha(0.85)
    const core = this.scene.add.image(cx, cy, 'puff').setDepth(26).setTint(0xffb03a).setScale(2.2)
    if (reduced) {
      this.scene.tweens.add({
        targets: [boom, flash, core],
        alpha: 0,
        duration: 180,
        onComplete: () => {
          if (boom.active) boom.destroy()
          if (flash.active) flash.destroy()
          if (core.active) core.destroy()
        },
      })
      return
    }
    this.scene.tweens.add({
      targets: boom,
      scale: BOMB_SCALE * 2.2,
      alpha: 0,
      duration: 280,
      onComplete: () => boom.destroy(),
    })
    this.scene.tweens.add({
      targets: flash,
      scale: 12,
      alpha: 0,
      duration: 460,
      ease: 'Cubic.easeOut',
      onComplete: () => flash.destroy(),
    })
    this.scene.tweens.add({
      targets: core,
      scale: 4.5,
      alpha: 0,
      duration: 240,
      onComplete: () => core.destroy(),
    })
    const sparks = [0xffe14a, 0xff7a1a, 0x1a1a1a, 0xfff1c2]
    for (let i = 0; i < 10; i++) {
      const puff = this.scene.add
        .image(cx, cy, 'puff')
        .setDepth(25)
        .setTint(sparks[i % sparks.length])
        .setScale(i % 3 === 0 ? 1.4 : 0.9)
      const angle = (i / 10) * Math.PI * 2 + 0.2
      const reach = 36 + (i % 4) * 16
      this.scene.tweens.add({
        targets: puff,
        x: cx + Math.cos(angle) * reach,
        y: cy + Math.sin(angle) * reach * 0.8,
        scale: 0.3,
        alpha: 0,
        duration: 280 + (i % 3) * 70,
        delay: i % 2 === 0 ? 0 : 40,
        onComplete: () => puff.destroy(),
      })
    }
  }
}
