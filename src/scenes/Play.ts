import Phaser from 'phaser'
import {
  BOARD_PRESSES,
  BOARD_SEC,
  CHASE_REAR_RATIO,
  COYOTE_SEC,
  FONT,
  HURT_SEC,
  GAME_HEIGHT,
  BULLET_EXTRA_SPEED,
  FAST_BULLET_BONUS,
  LEVEL_EIGHT_SCORE,
  LEVEL_FOUR_HARD_SEC,
  LEVEL_FOUR_ROUND_MS,
  LEVEL_FOUR_SCORE,
  LEVEL_FOUR_SEC,
  LEVEL_SIX_SCORE,
  LEVEL_THREE_SCORE,
  LEVEL_TWO_PAUSE_MS,
  LEVEL_TWO_SCORE,
  LIVES,
  TRAIN_LEFT,
  TRAIN_RIGHT,
  prefersReducedMotion,
  playerY,
  scrollSpeed,
} from '../config'
import { consumeJump, consumeNudge, consumeReload, consumeShoot, consumeTaps, controls } from '../controls'
import { Bullets } from '../objects/Bullets'
import { Desert } from '../objects/Desert'
import { Player } from '../objects/Player'
import { Targets } from '../objects/Targets'
import { Train } from '../objects/Train'
import {
  announce,
  hideHint,
  hideLevel,
  releaseInput,
  resetFront,
  setHandlers,
  livesLeft,
  setGunLoaded,
  setLives,
  setRangeTime,
  saveProgress,
  setScore,
  setJumpEnabled,
  setShootReady,
  showHint,
  showLevel,
  showPaused,
  showPlay,
  type FailReason,
  type LevelId,
} from '../ui'

export class Play extends Phaser.Scene {
  private desert!: Desert
  private train!: Train
  private player!: Player
  private bullets!: Bullets
  private targets!: Targets
  private reduced = false
  private ended = false
  private paused = false
  private coyote = COYOTE_SEC
  private gaps = 0
  private gapsAtStretch = 0
  private score = 0
  private lives = LIVES
  private hurt = 0
  private spawnTimer = 1.15
  private shotsFired = 0
  private shootWait = 0
  private rangeLeft = LEVEL_FOUR_SEC
  private rangeShown = LEVEL_FOUR_SEC
  private rangeRound: 1 | 2 | 3 = 1
  private rangeTimed = false
  private gunLoaded = true
  private level = 1
  private showingLevel = false
  private pendingLevel = 0
  private hinted = true
  private phase: 'chase' | 'board' | 'mount' | 'play' = 'chase'
  private boardTaps = 0
  private boardLeft = BOARD_SEC
  private boardShown = BOARD_SEC
  private mountFrom = 0
  private mountTo = 0
  private mountLeft = 0
  private jumpStart: LevelId | null = null
  private carryScore: number | null = null

  constructor() {
    super('Play')
  }

  init(data: { jumpLevel?: LevelId; score?: number }) {
    this.jumpStart = data.jumpLevel ?? null
    this.carryScore = data.score ?? null
  }

  create() {
    this.reduced = prefersReducedMotion()
    this.ended = false
    this.paused = false
    this.coyote = COYOTE_SEC
    this.gaps = 0
    this.gapsAtStretch = 0
    this.score = 0
    this.lives = LIVES
    this.hurt = 0
    this.spawnTimer = 1.15
    this.shotsFired = 0
    this.shootWait = 0
    this.rangeLeft = LEVEL_FOUR_SEC
    this.rangeShown = LEVEL_FOUR_SEC
    this.rangeRound = 1
    this.rangeTimed = false
    this.gunLoaded = true
    this.level = 1
    this.showingLevel = false
    this.pendingLevel = 0
    this.hinted = true
    this.phase = 'chase'
    this.boardTaps = 0
    this.boardLeft = BOARD_SEC
    this.boardShown = BOARD_SEC
    this.mountLeft = 0
    releaseInput()

    this.cameras.main.setBackgroundColor('#e7c78a')
    this.desert = new Desert(this)
    this.train = new Train(this, true)
    this.player = new Player(this)
    this.player.setY(GAME_HEIGHT * CHASE_REAR_RATIO + 272)
    this.bullets = new Bullets(this)
    this.targets = new Targets(this)
    setShootReady(false)

    setScore(0)
    setLives(LIVES)
    showPlay(false)
    setHandlers({
      onTogglePause: () => this.togglePause(),
      onFront: () => this.goFront(),
      onJumpLevel: (level) => this.jumpToLevel(level),
    })
    this.events.once('shutdown', () => releaseInput())
    if (this.jumpStart) {
      const level = this.jumpStart
      this.jumpStart = null
      this.jumpToLevel(level)
      return
    }
    saveProgress({ lastLevel: 1 })
    this.showingLevel = true
    this.paused = true
    showLevel('Level 1', 'all aboard!')
    this.time.delayedCall(LEVEL_TWO_PAUSE_MS, () => this.finishLevelOne())
  }

  private finishLevelOne() {
    if (this.ended) return
    this.showingLevel = false
    this.paused = false
    hideLevel()
    showPlay(true)
    showHint('Chase the train.')
  }

  update(_time: number, delta: number) {
    if (this.ended || this.paused) return

    const dt = Math.min(delta, 32) / 1000
    if (this.phase !== 'play') {
      this.updateIntro(dt)
      return
    }

    const gapsForSpeed = this.stretchGaps()
    const scroll = this.level === 4 ? 0 : scrollSpeed(gapsForSpeed, this.level)

    this.desert.update(dt, scroll)
    this.train.update(dt, scroll)
    const holdRoof = this.level === 4 && this.rangeRound === 3
    this.player.update(dt, controls.left, controls.right, consumeNudge(), holdRoof)

    if (this.hinted && (controls.left || controls.right || this.player.hopping)) {
      this.dismissHint()
    }

    if (this.player.x < TRAIN_LEFT || this.player.x > TRAIN_RIGHT) {
      this.lives = 0
      setLives(0)
      this.die('side')
      return
    }

    const grounded = this.train.kindAt(this.player.y) === 'car'

    if (this.level === 4) {
      consumeJump()
      this.updateRange(dt)
      return
    }

    if (consumeJump() && (grounded || this.coyote > 0) && this.player.tryJump()) {
      this.burst(this.player.x, this.player.y, 0xfff4c2, 5)
    }

    if (grounded) this.coyote = COYOTE_SEC
    else this.coyote = Math.max(0, this.coyote - dt)

    if (!this.player.hopping && !grounded && this.coyote <= 0) {
      this.lives = 0
      setLives(0)
      this.die('gap')
      return
    }

    if (this.hurt > 0) {
      this.hurt = Math.max(0, this.hurt - dt)
      if (this.hurt === 0) this.player.sprite.clearTint()
    }

    this.bullets.update(dt, scroll, this.bulletExtra(scroll, gapsForSpeed))
    if (this.hurt <= 0 && this.bullets.takeHit(this.player.x, this.player.y)) {
      this.lives -= 1
      setLives(this.lives)
      this.addScore(-5)
      if (this.lives <= 0) {
        this.die('bullet')
        return
      }
      this.hurt = HURT_SEC
      this.player.sprite.setTint(0xff8b7a)
      if (!this.reduced) this.cameras.main.shake(120, 0.004)
      this.popup('Ouch!')
      announce(`Hit. Lost 5 points. ${livesLeft(this.lives)}`)
    }

    const passed = this.bullets.collectPassed(this.player.y)
    if (passed > 0) this.addScore(passed * 5)

    const cleared = this.train.collectCleared(this.player.y)
    if (cleared > 0) {
      this.gaps += cleared
      this.addScore(cleared * 5)
      this.popup('Nice!')
      this.burst(this.player.x, this.player.y - 20, 0xffe14a, 8)
      announce(`Cleared a gap. Score ${this.score}.`)
    }

    if (this.pendingLevel > 0) {
      this.startLevelUp()
      return
    }

    if (this.level === 3 || this.level === 5 || this.level === 7) {
      if (this.train.tickKits(this.player.x, this.player.y)) {
        this.lives = Math.min(LIVES, Math.round((this.lives + 1) * 2) / 2)
        setLives(this.lives)
        this.popup('Heal!')
        announce(`Med kit. ${livesLeft(this.lives)}`)
      }
      const blasted = this.train.tickBombs(dt, scroll, this.player.x, this.player.y, this.reduced)
      if (blasted && this.hurt <= 0) {
        this.lives = Math.max(0, this.lives - 1)
        setLives(this.lives)
        if (this.lives <= 0) {
          this.die('bomb')
          return
        }
        this.hurt = HURT_SEC
        this.player.sprite.setTint(0xff8b7a)
        if (!this.reduced) this.cameras.main.shake(160, 0.006)
        this.popup('Boom!')
        announce(`A bomb hit you. Lost a heart. ${livesLeft(this.lives)}`)
      }
    }

    if (this.level === 1 || this.level === 2 || this.level === 5 || this.level === 7) this.spawnBullets(dt)
  }

  /** Gaps cleared since this train stretch started. Level 2 keeps Level 1's pace. */
  private stretchGaps() {
    if (this.level <= 2) return this.gaps
    return Math.max(0, this.gaps - this.gapsAtStretch)
  }

  /**
   * Level 2 and Level 7 bullets outrun a Level 1 bullet by the same amount.
   * Level 2's faster train is taken out so the bullet itself is only a little quicker.
   */
  private bulletExtra(scroll: number, gapsForSpeed: number) {
    const calm = scrollSpeed(gapsForSpeed, 1)
    if (this.level === 2 || this.level === 7) return BULLET_EXTRA_SPEED + FAST_BULLET_BONUS - (scroll - calm)
    return BULLET_EXTRA_SPEED
  }

  private updateIntro(dt: number) {
    if (this.phase === 'chase') {
      consumeTaps()
      this.desert.update(dt, 260)
      this.train.update(dt, 0)
      this.player.y -= 210 * dt
      const rear = this.train.rearY()
      if (this.player.y <= rear + 36) {
        this.player.y = rear + 36
        this.phase = 'board'
        this.boardTaps = 0
        this.boardLeft = BOARD_SEC
        this.boardShown = BOARD_SEC
        showHint(this.boardHint())
        announce(`Caught the train. Press space ${BOARD_PRESSES} times to jump on. You have ${BOARD_SEC} seconds.`)
      }
    } else if (this.phase === 'board') {
      this.desert.update(dt, 80)
      const targetRear = GAME_HEIGHT * CHASE_REAR_RATIO
      const rearNow = this.train.rearY()
      if (rearNow < targetRear - 1) {
        const step = this.reduced ? targetRear - rearNow : Math.min(targetRear - rearNow, 520 * dt)
        this.train.shift(step)
      }
      this.player.y = this.train.rearY() + 36
      const taps = consumeTaps()
      if (taps > 0) {
        this.boardTaps = Math.min(BOARD_PRESSES, this.boardTaps + taps)
        this.player.hop()
        showHint(this.boardHint())
        announce(`${this.boardTaps} of ${BOARD_PRESSES}.`)
        if (this.boardTaps >= BOARD_PRESSES) this.startMount()
      }
      if (this.phase === 'board') {
        this.boardLeft -= dt
        if (this.boardLeft <= 0) {
          this.lives = 0
          setLives(0)
          this.die('miss')
        } else {
          const shown = Math.ceil(this.boardLeft)
          if (shown !== this.boardShown) {
            this.boardShown = shown
            showHint(this.boardHint())
            if (shown === 3) announce('3 seconds left.')
          }
        }
      }
    } else {
      this.desert.update(dt, 140)
      consumeTaps()
      this.mountLeft -= dt
      const duration = this.reduced ? 0.2 : 0.48
      const t = 1 - Math.max(this.mountLeft, 0) / duration
      this.player.y = Phaser.Math.Linear(this.mountFrom, this.mountTo, Math.min(1, t))
      if (this.mountLeft <= 0) this.finishMount()
    }

    this.player.update(dt, controls.left, controls.right, consumeNudge())
  }

  private boardHint() {
    const left = Math.max(1, Math.ceil(this.boardLeft))
    const seconds = left === 1 ? '1 second' : `${left} seconds`
    return `${seconds} left. Jumps ${this.boardTaps} of ${BOARD_PRESSES}.`
  }

  private startMount() {
    this.phase = 'mount'
    this.mountFrom = this.player.y
    this.mountTo = this.train.rearY() - 80
    this.mountLeft = this.reduced ? 0.2 : 0.48
    this.player.hop()
    hideHint()
  }

  private finishMount() {
    const delta = playerY() - this.mountTo
    this.player.y = playerY()
    this.train.shift(delta)
    this.train.closeUp(playerY())
    this.phase = 'play'
    this.hinted = true
    this.coyote = COYOTE_SEC
    showHint('Dodge left and right. Jump the gaps. Stay on the roof.')
    announce('You jumped on. Three lives. A bullet costs one. Falling off the train costs all three.')
    this.time.delayedCall(5000, () => this.dismissHint())
  }

  private spawnBullets(dt: number) {
    this.spawnTimer -= dt
    if (this.spawnTimer > 0) return

    const fast = this.level === 2 || this.level === 7
    const tension = Phaser.Math.Clamp(this.stretchGaps() / 12, 0, 1)
    const interval = Phaser.Math.Linear(1.05, 0.48, tension)
    this.spawnTimer = fast ? interval * 0.85 : interval

    if (this.gaps < 1 && this.train.gapAheadOf(this.player.y)) {
      this.spawnTimer = 0.25
      return
    }
    if (this.train.gapNear(this.player.y)) {
      this.spawnTimer = 0.2
      return
    }

    const left = TRAIN_LEFT + 42
    const right = TRAIN_RIGHT - 42

    if (this.shotsFired === 0) {
      this.bullets.spawn(left + Phaser.Math.FloatBetween(0, 28))
    } else if (this.shotsFired === 1) {
      this.bullets.spawn(right - Phaser.Math.FloatBetween(0, 28))
    } else if (this.stretchGaps() >= 4 && Math.random() < (fast ? 0.38 : 0.3) + tension * 0.28) {
      const span = right - left
      const x1 = Phaser.Math.FloatBetween(left, left + span * 0.38)
      const x2 = Math.min(right, x1 + Phaser.Math.FloatBetween(124, 168))
      this.bullets.spawn(x1)
      if (x2 - x1 >= 110) this.bullets.spawn(x2)
    } else {
      this.bullets.spawn(Phaser.Math.FloatBetween(left, right))
    }

    this.shotsFired += 1
  }

  private addScore(amount: number) {
    const previous = this.score
    this.score = Math.max(0, this.score + amount)
    setScore(this.score)
    saveProgress({ score: this.score })
    if (this.level === 1 && previous < LEVEL_TWO_SCORE && this.score >= LEVEL_TWO_SCORE) this.pendingLevel = 2
    if (this.level === 2 && previous < LEVEL_THREE_SCORE && this.score >= LEVEL_THREE_SCORE) this.pendingLevel = 3
    if (this.level === 3 && previous < LEVEL_FOUR_SCORE && this.score >= LEVEL_FOUR_SCORE) this.pendingLevel = 4
    if (this.level === 5 && previous < LEVEL_SIX_SCORE && this.score >= LEVEL_SIX_SCORE) this.pendingLevel = 6
    if (this.level === 7 && previous < LEVEL_EIGHT_SCORE && this.score >= LEVEL_EIGHT_SCORE) this.pendingLevel = 8
  }

  private updateRange(dt: number) {
    if (this.ended) return
    if (this.shootWait > 0) this.shootWait = Math.max(0, this.shootWait - dt)
    if (this.rangeRound < 3 && consumeReload() && !this.gunLoaded) {
      this.gunLoaded = true
      setGunLoaded(true)
      announce('Reloaded.')
    }
    if (consumeShoot() && this.shootWait <= 0) {
      if (this.rangeRound < 3 && !this.gunLoaded) {
        announce('Reload to shoot again.')
      } else {
        this.shootWait = 0.32
        this.player.shoot()
        const muzzle = this.player.muzzle()
        this.targets.shoot(muzzle.x, muzzle.y)
        this.dismissHint()
        if (this.rangeRound < 3) {
          this.gunLoaded = false
          setGunLoaded(false)
          announce('Reload to shoot again.')
        }
      }
    }

    const hits = this.targets.update(dt, this.reduced)
    if (hits > 0) {
      const left = this.targets.remaining()
      if (left === 0) {
        if (this.rangeRound < 3) {
          this.beginRangeRound((this.rangeRound + 1) as 2 | 3)
          return
        }
        this.rangeTimed = false
        setRangeTime(null)
        setShootReady(false)
        releaseInput()
        hideHint()
        this.popup('Got them!')
        announce('You cleared Easy, Medium, and Hard.')
        this.pendingLevel = 5
        this.startLevelUp()
        return
      }
      this.popup('Got it!')
      announce(left === 1 ? 'Target hit. 1 target left.' : `Target hit. ${left} targets left.`)
    }

    if (!this.rangeTimed) return
    this.rangeLeft -= dt
    if (this.rangeLeft <= 0) {
      this.lives = 0
      setLives(0)
      this.die('time')
      return
    }
    const shown = Math.ceil(this.rangeLeft)
    if (shown !== this.rangeShown) {
      this.rangeShown = shown
      setRangeTime(shown)
      if (shown === 5 || shown === 3) announce(`${shown} seconds left.`)
    }
  }

  private startLevelFour() {
    this.player.aim()
    this.bullets.clear()
    this.train.beginLevelFour()
    this.rangeRound = 1
    this.openRangeRound()
  }

  private beginRangeRound(round: 2 | 3) {
    this.rangeRound = round
    this.targets.clear()
    this.showingLevel = true
    this.paused = true
    this.rangeTimed = false
    releaseInput()
    hideHint()
    setShootReady(false)
    if (round === 2) showLevel('Medium', 'moving targets. 10 seconds')
    else showLevel('Hard', 'quick targets. 5 seconds')
    this.time.delayedCall(LEVEL_FOUR_ROUND_MS, () => this.openRangeRound())
  }

  private openRangeRound() {
    if (this.ended) return
    this.showingLevel = false
    this.paused = false
    this.shootWait = 0
    this.hinted = true
    hideLevel()
    showPlay(false)
    const mustReload = this.rangeRound < 3
    this.gunLoaded = !mustReload
    setShootReady(true, mustReload)
    setJumpEnabled(false)
    setGunLoaded(this.gunLoaded)
    if (this.rangeRound === 1) {
      this.rangeTimed = false
      this.targets.place('still')
      setRangeTime(null)
      showHint('Easy. Press Reload, then shoot.')
      announce('Easy. The targets stay still. Press Reload, then shoot.')
      return
    }
    const seconds = this.rangeRound === 2 ? LEVEL_FOUR_SEC : LEVEL_FOUR_HARD_SEC
    this.rangeTimed = true
    this.rangeLeft = seconds
    this.rangeShown = seconds
    this.targets.place(this.rangeRound === 2 ? 'move' : 'quick')
    setRangeTime(seconds)
    if (this.rangeRound === 2) {
      showHint('Medium. Press Reload, then shoot.')
      announce('Medium. 10 seconds. Press Reload, then shoot. The targets are moving.')
      return
    }
    showHint('Hard. The targets are quick.')
    announce('Hard. 5 seconds. The targets are quick.')
  }

  private startLevelUp() {
    if (this.showingLevel || this.ended) return
    const next = this.pendingLevel
    this.pendingLevel = 0
    if (next === 6 || next === 8) {
      this.ended = true
      releaseInput()
      if (this.scene.isPaused()) this.scene.resume()
      this.scene.start(next === 6 ? 'Ride' : 'Duel', { score: this.score })
      return
    }
    this.showingLevel = true
    this.paused = true
    releaseInput()
    hideHint()
    if (next === 7) showLevel('Level 7', 'faster bullets and bombs.')
    else if (next === 5) showLevel('Level 5', 'bullets and bombs.')
    else if (next === 4) showLevel('Level 4', 'target practice.')
    else if (next === 3) showLevel('Level 3', 'bombs away.')
    else showLevel('Level 2', 'faster bullets.')
    this.time.delayedCall(LEVEL_TWO_PAUSE_MS, () => this.finishLevelUp(next))
  }

  private finishLevelUp(next: number) {
    if (this.ended) return
    this.level = next
    saveProgress({ lastLevel: next as LevelId })
    this.showingLevel = false
    this.paused = false
    hideLevel()
    showPlay(false)
    if (next === 4) {
      this.startLevelFour()
      return
    }
    this.armTrainLevel()
  }

  /** Bombs on 3, 5, and 7. Bullets stay off for the bombs-only stretch. */
  private armTrainLevel() {
    this.player.run()
    setShootReady(false)
    this.targets.clear()
    if (this.train.isStill()) this.train.restoreMoving(this.player.y)
    const bombs = this.level === 3 || this.level === 5 || this.level === 7
    if (this.level === 3) this.bullets.clear()
    if (bombs) {
      this.gapsAtStretch = this.gaps
      this.train.beginLevelThree(this.player.y, scrollSpeed(0, 1))
      return
    }
    this.train.leaveLevelThree()
  }

  private dismissHint() {
    if (!this.hinted) return
    this.hinted = false
    hideHint()
  }

  private jumpToLevel(level: LevelId) {
    if (this.ended) return
    if (level === 6 || level === 8) {
      this.ended = true
      releaseInput()
      if (this.scene.isPaused()) this.scene.resume()
      this.scene.start(level === 6 ? 'Ride' : 'Duel', { score: this.carryScore ?? this.score })
      return
    }

    this.pendingLevel = 0
    this.showingLevel = false

    if (this.phase !== 'play') {
      const stood = this.train.rearY() - 80
      this.player.setY(playerY())
      this.train.shift(playerY() - stood)
      this.train.closeUp(playerY())
      this.phase = 'play'
      this.coyote = COYOTE_SEC
    }

    this.level = level
    saveProgress({ lastLevel: level })
    const fromRide = this.carryScore !== null && level === 7
    this.score = this.carryScore ?? this.scoreFor(level)
    this.carryScore = null
    setScore(this.score)
    this.hinted = true
    this.shootWait = 0

    this.paused = false
    this.scene.resume()
    hideLevel()
    showPlay(false)

    if (level === 4) {
      this.startLevelFour()
      return
    }

    this.armTrainLevel()
    if (fromRide) {
      this.showingLevel = true
      this.paused = true
      showLevel('Level 7', 'faster bullets and bombs.')
      this.time.delayedCall(LEVEL_TWO_PAUSE_MS, () => {
        if (this.ended) return
        this.showingLevel = false
        this.paused = false
        hideLevel()
        showPlay(false)
      })
      return
    }
    showHint(`Level ${level}`)
    announce(`Level ${level}.`)
    this.time.delayedCall(2500, () => this.dismissHint())
  }

  private scoreFor(level: LevelId) {
    if (level === 2) return LEVEL_TWO_SCORE
    if (level === 3) return LEVEL_THREE_SCORE
    if (level === 4 || level === 5) return LEVEL_FOUR_SCORE
    if (level === 7) return LEVEL_SIX_SCORE
    return 0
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
      showPlay(false)
      if (this.level === 4) setJumpEnabled(false)
    }
  }

  private die(reason: FailReason) {
    if (this.ended) return
    this.ended = true
    this.player.alive = false
    releaseInput()
    hideHint()
    setShootReady(false)

    if (!this.reduced) this.cameras.main.shake(180, 0.005)
    const hit = reason === 'bullet' || reason === 'bomb'
    if (hit) this.player.sprite.setTint(0xff8b7a)
    else this.player.sprite.clearTint()

    const finish = () => {
      this.scene.start('GameOver', { score: this.score, reason })
    }

    if (this.reduced) {
      this.time.delayedCall(220, finish)
      return
    }

    const fell = reason === 'gap' || reason === 'side' || reason === 'miss'
    const aiming = this.player.sprite.texture.key === 'cowboy-shoot'
    const base = aiming ? this.player.sprite.scaleY : 1
    this.tweens.add({
      targets: this.player.sprite,
      x: this.player.sprite.x + (reason === 'side' ? (this.player.x < TRAIN_LEFT ? -72 : 72) : 0),
      y: this.player.sprite.y + (fell ? 96 : 10),
      alpha: 0,
      scale: fell ? base * 0.2 : base * 1.05,
      duration: 420,
      onComplete: finish,
    })
    this.tweens.add({
      targets: this.player.shadow,
      alpha: 0,
      duration: 320,
    })
  }

  private popup(message: string) {
    const text = this.add
      .text(this.player.x, this.player.y - 54, message, {
        fontFamily: FONT,
        fontSize: '32px',
        color: '#1c140c',
        stroke: '#ffe14a',
        strokeThickness: 8,
        padding: { x: 8, y: 6 },
      })
      .setOrigin(0.5)
      .setDepth(40)

    if (this.reduced) {
      this.time.delayedCall(450, () => text.destroy())
      return
    }

    this.tweens.add({
      targets: text,
      y: text.y - 36,
      alpha: 0,
      duration: 520,
      onComplete: () => text.destroy(),
    })
  }

  private burst(x: number, y: number, color: number, count: number) {
    if (this.reduced) return
    for (let i = 0; i < count; i++) {
      const dot = this.add.image(x, y, 'puff').setDepth(30).setTint(color)
      const angle = (i / count) * Math.PI * 2
      this.tweens.add({
        targets: dot,
        x: x + Math.cos(angle) * 36,
        y: y + Math.sin(angle) * 24,
        alpha: 0,
        duration: 360,
        onComplete: () => dot.destroy(),
      })
    }
  }
}
