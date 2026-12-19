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
  LEVEL_ONE_BULLET_EXTRA,
  FAST_BULLET_BONUS,
  LEVEL_FOUR_HARD_SEC,
  LEVEL_FOUR_SCORE,
  LEVEL_FOUR_SEC,
  LEVEL_NINE_SCORE,
  LEVEL_SIX_SCORE,
  LEVEL_TEN_SCORE,
  LEVEL_THREE_SCORE,
  LEVEL_TWO_PAUSE_MS,
  LEVEL_TWO_SCORE,
  trainGoal,
  GOLD_POINTS,
  LIVES,
  TRAIN_LEFT,
  TRAIN_RIGHT,
  TOUCH_MOVE_SCALE,
  prefersReducedMotion,
  playerY,
  midBulletSpeed,
  scrollSpeed,
} from '../config'
import { pauseMusic, playGunshot, playMusic, resumeMusic, stopMusic } from '../audio'
import { chamberBusy, fireChamber } from '../chamber'
import { consumeJump, consumeNudge, consumeShoot, consumeTaps, controls } from '../controls'
import { Bullets } from '../objects/Bullets'
import { Desert } from '../objects/Desert'
import { Player } from '../objects/Player'
import { Targets } from '../objects/Targets'
import { Train } from '../objects/Train'

/** Lift the aim pose so the cowboy clears the bullet wheel. */
const RANGE_LIFT = 96
import {
  announce,
  beginRun,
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
  showResumeCountdown,
  showPlay,
  usesTouchControls,
  levelLabel,
  markLevelCleared,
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
  private levelBaseScore = 0
  private score = 0
  private lives = LIVES
  private hurt = 0
  /** Score and hit words still floating up. Hit words stay above the others. */
  private floaters: Phaser.GameObjects.Text[] = []
  private hurtFloaters = new Set<Phaser.GameObjects.Text>()
  private spawnTimer = 1.15
  private shotsFired = 0
  private shootWait = 0
  private rangeLeft = LEVEL_FOUR_SEC
  private rangeTotal = LEVEL_FOUR_SEC
  private rangeShown = LEVEL_FOUR_SEC
  private rangeRound: 1 | 2 | 3 = 1
  private rangeTimed = false
  private level = 1
  private showingLevel = false
  private pendingLevel = 0
  /** Level card or round timer. Cleared when the player picks another level. */
  private pendingCall?: Phaser.Time.TimerEvent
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
  private wasHopping = false
  private pendingLandScore = 0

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
    this.levelBaseScore = 0
    this.score = 0
    this.lives = LIVES
    this.hurt = 0
    this.floaters = []
    this.hurtFloaters.clear()
    this.spawnTimer = 1.15
    this.shotsFired = 0
    this.shootWait = 0
    this.rangeLeft = LEVEL_FOUR_SEC
    this.rangeTotal = LEVEL_FOUR_SEC
    this.rangeShown = LEVEL_FOUR_SEC
    this.rangeRound = 1
    this.rangeTimed = false
    this.level = 1
    this.showingLevel = false
    this.pendingLevel = 0
    this.pendingCall = undefined
    this.hinted = true
    this.phase = 'chase'
    this.boardTaps = 0
    this.boardLeft = BOARD_SEC
    this.boardShown = BOARD_SEC
    this.mountLeft = 0
    this.wasHopping = false
    this.pendingLandScore = 0
    releaseInput()

    this.cameras.main.setBackgroundColor('#000000')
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
      onJumpLevel: (level) => this.leaveForLevel(level),
      onForceGold: () => this.forceGoldNow(),
    })
    this.events.once('shutdown', () => {
      releaseInput()
      stopMusic()
    })
    if (this.jumpStart) {
      const level = this.jumpStart
      this.jumpStart = null
      this.jumpToLevel(level)
      return
    }
    this.showingLevel = true
    this.paused = true
    beginRun(1, 0)
    showLevel(
      'Level 1',
      'All Aboard!',
      false,
      usesTouchControls() ? 'Swipe to move. Swipe up to jump.' : 'Press the spacebar to jump.',
    )
    this.callLater(LEVEL_TWO_PAUSE_MS, () => this.finishLevelOne())
  }

  private syncLevelMusic() {
    if (this.level === 1 || this.level === 2 || this.level === 3) playMusic(this, 'music-1')
    else if (this.level === 4 || this.fastBullets()) playMusic(this, 'music-2')
    else stopMusic()
  }

  private finishLevelOne() {
    if (this.ended) return
    this.showingLevel = false
    this.paused = false
    hideLevel()
    showPlay(true)
    this.syncLevelMusic()
    this.player.startRunning()
    showHint(
      usesTouchControls()
        ? 'Chase the train. Swipe to move. Swipe up to jump.'
        : 'Chase the train. Press the spacebar to jump.',
    )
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
    this.steer(dt)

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
      this.popup('Ouch!', true)
      announce(`Hit. Lost 5 points. ${livesLeft(this.lives)}`)
    }

    const passed = this.bullets.collectPassed(this.player.y)
    // Level 1 scores on landing, not for dodging bullets.
    if (passed > 0 && this.level !== 1) this.addScore(passed * 5)

    const cleared = this.train.collectCleared(this.player.y)
    if (cleared > 0) {
      this.gaps += cleared
      if (this.level === 1) {
        // Hold the points until the hop lands on the next car.
        if (this.player.hopping) this.pendingLandScore += cleared * 5
        else this.scoreLand(cleared * 5)
      } else {
        this.addScore(cleared * 5)
        this.popup('Nice!')
        this.burst(this.player.x, this.player.y - 20, 0xffe14a, 8)
        announce(`Cleared a gap. Score ${this.score}.`)
      }
    }

    if (this.level === 1 && this.wasHopping && !this.player.hopping && grounded && this.pendingLandScore > 0) {
      this.scoreLand(this.pendingLandScore)
      this.pendingLandScore = 0
    }
    this.wasHopping = this.player.hopping

    if (this.pendingLevel > 0) {
      this.startLevelUp()
      return
    }

    if (this.train.tickKits(this.player.x, this.player.y)) {
      this.lives = Math.min(LIVES, Math.round((this.lives + 1) * 2) / 2)
      setLives(this.lives)
      this.popup('Heal!')
      announce(`Med kit. ${livesLeft(this.lives)}`)
    }
    if (this.train.tickGold(this.player.x, this.player.y)) {
      this.collectGold()
      return
    }
    if (this.bombLevel()) {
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
        this.popup('Ouch!', true)
        announce(`A bomb hit you. Lost a heart. ${livesLeft(this.lives)}`)
      }
    }

    if (this.level === 1 || this.fastBullets()) this.spawnBullets(dt)
  }

  /** Gaps cleared since this train stretch started. Level 1 and the bomb stretch share one count. */
  private stretchGaps() {
    if (this.level <= 2) return this.gaps
    return Math.max(0, this.gaps - this.gapsAtStretch)
  }

  /** Levels 3–7. Level 6 and Level 7 use Level 5's bullet speed. */
  private fastBullets() {
    return this.level === 3 || this.level === 5 || this.level === 7 || this.level === 9 || this.level === 10
  }

  /** Level 6 and Level 7. Three staggered shots per one Level 1 shot. */
  private tripleBullets() {
    return this.level === 9 || this.level === 10
  }

  /** Bombs on Level 2, Level 4, Level 5, and Level 7. */
  private bombLevel() {
    return this.level === 2 || this.level === 5 || this.level === 7 || this.level === 10
  }

  /** Extra downward speed so the shot hits the intended px/s at the current train speed. */
  private bulletExtra(scroll: number, gapsForSpeed: number) {
    const calm = scrollSpeed(gapsForSpeed, 1)
    // Level 3 and Level 4 stay in the 500–530 range. Later levels keep the faster shot.
    if (this.level === 3 || this.level === 5) return midBulletSpeed(gapsForSpeed) - scroll
    if (this.fastBullets()) {
      return BULLET_EXTRA_SPEED + FAST_BULLET_BONUS - (scroll - calm)
    }
    if (this.level === 1) return LEVEL_ONE_BULLET_EXTRA
    return BULLET_EXTRA_SPEED
  }

  /** Seconds for one bullet to cross the screen at the current speed. */
  private bulletFlight(scroll: number, gapsForSpeed: number) {
    const vy = Math.max(1, scroll + this.bulletExtra(scroll, gapsForSpeed))
    return (GAME_HEIGHT + 86) / vy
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
        announce(
          usesTouchControls()
            ? `Caught the train. Swipe up ${BOARD_PRESSES} times to jump on. You have ${BOARD_SEC} seconds.`
            : `Caught the train. Press space ${BOARD_PRESSES} times to jump on. You have ${BOARD_SEC} seconds.`,
        )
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

    this.steer(dt)
  }

  /** Sideways swipes move twice as fast, and the roof edges stop the cowboy. */
  private steer(dt: number) {
    const scale = controls.touchMove ? TOUCH_MOVE_SCALE : 1
    this.player.update(dt, controls.left, controls.right, consumeNudge(), true, scale)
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
    this.levelBaseScore = this.score
    this.train.beginKits(2, playerY())
    if (this.train.beginGold(playerY())) announce('Legendary gold bar ahead on the roof.')
    showHint('Jump the gaps. Land for 5 points. A bullet costs 5 points and a life.')
    announce(
      'You jumped on. Three lives. Land after a gap for 5 points. A bullet costs 5 points and one life. Falling off the train costs all three.',
    )
    this.time.delayedCall(5000, () => this.dismissHint())
  }

  private spawnBullets(dt: number) {
    this.spawnTimer -= dt
    if (this.spawnTimer > 0) return

    const fast = this.fastBullets()

    // Level 1 keeps a single shot in the air. The next waits until it is gone.
    if (!fast && this.bullets.flying()) {
      this.spawnTimer = 0.15
      return
    }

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
    } else {
      this.bullets.spawn(Phaser.Math.FloatBetween(left, right))
    }

    this.shotsFired += 1

    if (fast) {
      // One shot at a time, staggered. Levels 3–5 start the next halfway down.
      // Levels 6 and 7 start it a third of the way down, so three times Level 1.
      const gapsForSpeed = this.stretchGaps()
      const flight = this.bulletFlight(scrollSpeed(gapsForSpeed, this.level), gapsForSpeed)
      this.spawnTimer = flight / (this.tripleBullets() ? 3 : 2)
      return
    }

    const tension = Phaser.Math.Clamp(this.stretchGaps() / 12, 0, 1)
    this.spawnTimer = Phaser.Math.Linear(1.05, 0.48, tension)
  }

  private addScore(amount: number) {
    const previous = this.score
    this.score = Math.max(0, this.score + amount)
    setScore(this.score)
    saveProgress({ score: this.score })
    const goal = this.levelBaseScore + trainGoal(this.level)
    if (this.level === 1 && previous < goal && this.score >= goal) this.pendingLevel = 2
    if (this.level === 2 && previous < goal && this.score >= goal) this.pendingLevel = 3
    if (this.level === 3 && previous < goal && this.score >= goal) this.pendingLevel = 4
    if (this.level === 5 && previous < goal && this.score >= goal) this.pendingLevel = 6
    if (this.level === 7 && previous < goal && this.score >= goal) this.pendingLevel = 9
    if (this.level === 9 && previous < goal && this.score >= goal) this.pendingLevel = 10
    if (this.level === 10 && previous < goal && this.score >= goal) this.pendingLevel = 8
  }

  /** Level 1: +5 when the cowboy lands after clearing a gap. */
  private scoreLand(amount: number) {
    this.addScore(amount)
    this.popup('Nice!')
    this.burst(this.player.x, this.player.y - 20, 0xffe14a, 8)
    announce(`Landed. Score ${this.score}.`)
  }

  private updateRange(dt: number) {
    if (this.ended) return
    if (this.shootWait > 0) this.shootWait = Math.max(0, this.shootWait - dt)
    if (consumeShoot() && this.shootWait <= 0) {
      if (chamberBusy() || !fireChamber()) {
        if (chamberBusy()) announce('Reloading.')
        return
      }
      this.shootWait = 0.32
      this.player.shoot()
      playGunshot(this)
      const muzzle = this.player.muzzle()
      this.targets.shoot(muzzle.x, muzzle.y)
      this.dismissHint()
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
    setRangeTime(this.rangeLeft / this.rangeTotal)
    const shown = Math.ceil(this.rangeLeft)
    if (shown !== this.rangeShown) {
      this.rangeShown = shown
      if (shown === 5 || shown === 3) announce(`${shown} seconds left.`)
    }
  }

  private startLevelFour() {
    this.player.aim()
    this.player.setY(playerY() - RANGE_LIFT)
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
    if (round === 2) showLevel('Medium', 'Moving Targets. 10 Seconds')
    else showLevel('Hard', 'Quick Targets. 5 Seconds')
    this.callLater(LEVEL_TWO_PAUSE_MS, () => this.openRangeRound())
  }

  private openRangeRound() {
    if (this.ended) return
    this.showingLevel = false
    this.paused = false
    this.shootWait = 0
    this.hinted = true
    hideLevel()
    showPlay(false)
    setShootReady(true, false)
    setJumpEnabled(false)
    setGunLoaded(true)
    if (this.rangeRound === 1) {
      this.rangeTimed = false
      this.targets.place('still')
      setRangeTime(null)
      showHint(usesTouchControls() ? 'Easy. Tap to shoot.' : 'Easy. Space or F to shoot.')
      announce(
        usesTouchControls()
          ? 'Easy. The targets stay still. Tap to shoot. Six shots, then a reload.'
          : 'Easy. The targets stay still. Press Space or F to shoot. Six shots, then a reload.',
      )
      return
    }
    const seconds = this.rangeRound === 2 ? LEVEL_FOUR_SEC : LEVEL_FOUR_HARD_SEC
    this.rangeTimed = true
    this.rangeLeft = seconds
    this.rangeTotal = seconds
    this.rangeShown = seconds
    this.targets.place(this.rangeRound === 2 ? 'move' : 'quick')
    setRangeTime(1)
    if (this.rangeRound === 2) {
      showHint(usesTouchControls() ? 'Medium. Tap to shoot.' : 'Medium. Space or F to shoot.')
      announce(
        usesTouchControls() ? 'Medium. 10 seconds. Tap to shoot.' : 'Medium. 10 seconds. Press Space or F to shoot.',
      )
      return
    }
    showHint(usesTouchControls() ? 'Hard. Tap to shoot.' : 'Hard. Space or F to shoot.')
    announce(usesTouchControls() ? 'Hard. 5 seconds. Tap to shoot.' : 'Hard. 5 seconds. Press Space or F to shoot.')
  }

  private refillLives() {
    this.lives = LIVES
    setLives(this.lives)
  }

  private startLevelUp() {
    if (this.showingLevel || this.ended) return
    const next = this.pendingLevel
    this.pendingLevel = 0
    markLevelCleared(this.level as LevelId)
    this.refillLives()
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
    this.player.stopRunning()
    if (next === 10) showLevel('Level 7', 'Triple Bullets and Bombs')
    else if (next === 9) showLevel('Level 6', 'Triple Bullets')
    else if (next === 7) showLevel('Level 5', 'Faster Bullets and Bombs')
    else if (next === 5) showLevel('Level 4', 'Bullets and Bombs')
    else if (next === 4) showLevel('Target Practice', 'Shoot the targets')
    else if (next === 3) showLevel('Level 3', 'Faster Bullets')
    else showLevel('Level 2', 'Bombs Away')
    this.callLater(LEVEL_TWO_PAUSE_MS, () => this.finishLevelUp(next))
  }

  private finishLevelUp(next: number) {
    if (this.ended) return
    this.level = next
    beginRun(next as LevelId, this.score)
    this.pendingLandScore = 0
    this.wasHopping = false
    this.refillLives()
    saveProgress({ lastLevel: next as LevelId })
    this.showingLevel = false
    this.paused = false
    hideLevel()
    showPlay(false)
    this.syncLevelMusic()
    if (next === 4) {
      this.startLevelFour()
      return
    }
    this.armTrainLevel()
    this.player.startRunning()
  }

  /** Bombs on 2, 5, and 7. Bullets stay off for the bombs-only stretch. */
  private armTrainLevel() {
    this.player.setY(playerY())
    this.player.run()
    setShootReady(false)
    this.targets.clear()
    if (this.train.isStill()) this.train.restoreMoving(this.player.y)
    this.levelBaseScore = this.score
    const bombs = this.bombLevel()
    if (this.level === 2) this.bullets.clear()
    if (bombs) {
      this.gapsAtStretch = this.gaps
      this.train.beginLevelThree(this.player.y, scrollSpeed(0, this.level))
    } else {
      this.train.leaveLevelThree()
    }
    const kits =
      this.level === 1 ? 2 : this.level === 2 || this.level === 3 || this.fastBullets() ? 5 : 0
    this.train.beginKits(kits, this.player.y)
    if (this.train.beginGold(this.player.y)) announce('Legendary gold bar ahead on the roof.')
  }

  private collectGold() {
    if (this.ended) return
    this.addScore(GOLD_POINTS)
    this.burst(this.player.x, this.player.y - 28, 0xffe14a, 14)
    this.burst(this.player.x, this.player.y - 28, 0xb44cff, 10)
    this.popup('+1500!')
    announce('Legendary gold bar. Plus 1500 points.')
    saveProgress({ score: this.score, hasGold: true })
  }

  /** Debug/test: put a gold bar on the roof next to you right now. Press G. */
  private forceGoldNow() {
    if (this.ended || this.paused || this.showingLevel || this.phase !== 'play') return
    if (this.level === 4 || this.level === 6 || this.level === 8) {
      announce('Gold is only on train levels and Keep Riding.')
      return
    }
    if (this.train.placeGold(this.player.y)) {
      announce('Legendary gold bar on your car. Walk into it.')
    } else {
      announce('Could not place the gold bar.')
    }
  }

  private dismissHint() {
    if (!this.hinted) return
    this.hinted = false
    hideHint()
  }

  private callLater(delay: number, fn: () => void) {
    this.pendingCall?.remove(false)
    this.pendingCall = this.time.delayedCall(delay, () => {
      this.pendingCall = undefined
      fn()
    })
  }

  /** Start the chosen level in a fresh scene so a paused game cannot ignore the click. */
  private leaveForLevel(level: LevelId) {
    if (this.ended) return
    this.pendingCall?.remove(false)
    this.pendingCall = undefined
    releaseInput()
    if (this.scene.isPaused()) this.scene.resume()
    const score = this.carryScore ?? this.score
    if (level === 6) this.scene.start('Ride', { score })
    else if (level === 8) this.scene.start('Duel', { score })
    else this.scene.start('Play', { jumpLevel: level })
  }

  private jumpToLevel(level: LevelId) {
    this.pendingCall?.remove(false)
    this.pendingCall = undefined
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
    this.pendingLandScore = 0
    this.wasHopping = false
    this.refillLives()
    // Replays do not move Continue — only campaign advances update lastLevel.
    const fromRide = this.carryScore !== null && level === 7
    this.score = this.carryScore ?? this.scoreFor(level)
    this.carryScore = null
    setScore(this.score)
    beginRun(level, this.score)
    this.hinted = true
    this.shootWait = 0

    this.paused = false
    this.scene.resume()
    hideLevel()
    showPlay(false)
    this.syncLevelMusic()

    if (level === 4) {
      this.startLevelFour()
      return
    }

    this.armTrainLevel()
    if (fromRide) {
      this.showingLevel = true
      this.paused = true
      this.player.stopRunning()
      showLevel('Level 5', 'Faster Bullets and Bombs')
      this.callLater(LEVEL_TWO_PAUSE_MS, () => {
        if (this.ended) return
        this.showingLevel = false
        this.paused = false
        hideLevel()
        showPlay(false)
        this.player.startRunning()
      })
      return
    }
    this.player.startRunning()
    const label = levelLabel(level)
    showHint(label)
    announce(`${label}.`)
    this.time.delayedCall(2500, () => this.dismissHint())
  }

  private scoreFor(level: LevelId) {
    if (level === 2) return LEVEL_TWO_SCORE
    if (level === 3) return LEVEL_THREE_SCORE
    if (level === 4 || level === 5) return LEVEL_FOUR_SCORE
    if (level === 7) return LEVEL_SIX_SCORE
    if (level === 9) return LEVEL_NINE_SCORE
    if (level === 10) return LEVEL_TEN_SCORE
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
      showPlay(false)
      if (this.level === 4) setJumpEnabled(false)
    })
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
      this.scene.start('GameOver', { score: this.score, reason, level: this.level as LevelId })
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

  private popup(message: string, hurt = false) {
    // One line of this font, so a hit word clears the score word under it.
    const line = 56
    let y = this.player.y - 54
    this.floaters = this.floaters.filter((item) => item.active)
    if (hurt) {
      for (const item of this.floaters) y = Math.min(y, item.y - line)
    } else if (this.hurtFloaters.size > 0) {
      let lowestHurt = Number.NEGATIVE_INFINITY
      for (const item of this.hurtFloaters) {
        if (item.active) lowestHurt = Math.max(lowestHurt, item.y)
      }
      if (lowestHurt !== Number.NEGATIVE_INFINITY) y = Math.max(y, lowestHurt + line)
    }

    const text = this.add
      .text(this.player.x, y, message, {
        fontFamily: FONT,
        fontSize: '32px',
        color: hurt ? '#ffffff' : '#1c140c',
        stroke: hurt ? '#ff2d2d' : '#ffe14a',
        strokeThickness: 8,
        padding: { x: 8, y: 6 },
      })
      .setOrigin(0.5)
      .setDepth(hurt ? 50 : 40)

    this.floaters.push(text)
    if (hurt) this.hurtFloaters.add(text)
    const remove = () => {
      this.hurtFloaters.delete(text)
      this.floaters = this.floaters.filter((item) => item !== text)
      text.destroy()
    }

    if (this.reduced) {
      this.time.delayedCall(450, remove)
      return
    }

    this.tweens.add({
      targets: text,
      y: text.y - 36,
      alpha: 0,
      duration: 520,
      onComplete: remove,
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
