import Phaser from 'phaser'
import { GAME_HEIGHT, GAME_WIDTH, LEVEL_TWO_PAUSE_MS } from '../config'
import { BULLET_SCALE } from '../graphics/gearSprites'
import { pauseMusic, playGunshot, playMusic, resumeMusic, stopMusic } from '../audio'
import { chamberBusy, fireChamber } from '../chamber'
import { consumeJump, consumeShoot } from '../controls'
import {
  announce,
  beginRun,
  hideHint,
  hideLevel,
  livesLeft,
  publishScore,
  releaseInput,
  saveProgress,
  resetFront,
  type LevelId,
  markLevelCleared,
  setBanditLives,
  setGunLoaded,
  setHandlers,
  setLives,
  setScore,
  setShootReady,
  showDuel,
  showDuelEnd,
  showLevel,
  showPaused,
  showResumeCountdown,
} from '../ui'

const FIELD = 720
const ZOOM = GAME_WIDTH / FIELD
const VIEW_TOP = (GAME_HEIGHT / 2) * (1 / ZOOM - 1)
const VIEW_H = GAME_HEIGHT / ZOOM
/** Top of the dirt walkway in duel-bg (share of the image height). */
const GROUND_RATIO = 0.56
/** World Y of the walkway; camera worldView starts at (0,0) after the zoom scroll. */
const GROUND = VIEW_H * GROUND_RATIO + 20
const YOU_X = 80
const BANDIT_X = FIELD - 90
const HOP_MS = 860
const HOP_LIFT = 180
const BULLET_SPEED = 750
const YOU_BODY = 139
const YOU_SCALE = 0.38
const YOU_ORIGIN_X = 140 / 301
const YOU_MUZZLE_X = 61
const YOU_MUZZLE_Y = 82
const BANDIT_BODY = 164
const BANDIT_SCALE = 0.43
const BANDIT_ORIGIN_X = 200 / 341
const BANDIT_MUZZLE_X = 86
const BANDIT_MUZZLE_Y = 106
const YOU_REACH = 28
const BANDIT_REACH = 38
const BANDIT_LIVES = 10
const YOU_LIVES = 5

type Shot = {
  image: Phaser.GameObjects.Image
  vx: number
  from: 'you' | 'bandit'
  judged: boolean
  dead: boolean
}

export class Duel extends Phaser.Scene {
  private score = 0
  private ended = false
  private paused = false
  private showingLevel = false
  private hinted = true
  private gunLoaded = false
  private shootWait = 0
  private youLives = YOU_LIVES
  private banditLives = BANDIT_LIVES
  private hopLeft = 0
  private lift = 0
  private banditHopLeft = 0
  private banditLift = 0
  private nextAim = 1.15
  private aiming = 0
  private recover = 0
  private you!: Phaser.GameObjects.Image
  private bandit!: Phaser.GameObjects.Image
  private youShadow!: Phaser.GameObjects.Image
  private banditShadow!: Phaser.GameObjects.Image
  private aimMark!: Phaser.GameObjects.Image
  private shots: Shot[] = []

  constructor() {
    super('Duel')
  }

  init(data: { score?: number }) {
    this.score = data.score ?? 0
  }

  create() {
    this.ended = false
    this.paused = true
    this.showingLevel = true
    this.hinted = true
    this.gunLoaded = true
    this.shootWait = 0
    beginRun(8, this.score)
    saveProgress({ lastLevel: 8 })
    this.youLives = YOU_LIVES
    this.banditLives = BANDIT_LIVES
    this.hopLeft = 0
    this.lift = 0
    this.banditHopLeft = 0
    this.banditLift = 0
    this.nextAim = 2.4
    this.aiming = 0
    this.recover = 0
    this.shots = []

    this.cameras.main.setBackgroundColor('#2a1030')
    this.cameras.main.setZoom(ZOOM)
    this.cameras.main.setScroll((GAME_WIDTH / 2) * (1 / ZOOM - 1), VIEW_TOP)
    this.paintDesert()

    this.youShadow = this.add.image(YOU_X, GROUND, 'shadow').setDepth(4).setScale(0.82)
    this.banditShadow = this.add.image(BANDIT_X, GROUND, 'shadow').setDepth(4).setScale(0.95)
    this.you = this.add.image(YOU_X, GROUND, 'gunman').setOrigin(YOU_ORIGIN_X, 1).setScale(YOU_SCALE).setDepth(6)
    this.bandit = this.add.image(BANDIT_X, GROUND, 'bandit').setOrigin(BANDIT_ORIGIN_X, 1).setScale(BANDIT_SCALE).setDepth(6)
    this.aimMark = this.add.image(BANDIT_X - BANDIT_MUZZLE_X, GROUND - BANDIT_MUZZLE_Y, 'puff').setDepth(8).setScale(3).setVisible(false)

    setScore(this.score)
    setLives(this.youLives)
    setBanditLives(this.banditLives)
    setHandlers({
      onTogglePause: () => this.togglePause(),
      onFront: () => this.goFront(),
      onJumpLevel: (level) => this.jumpFromPause(level),
    })
    this.events.once('shutdown', () => {
      releaseInput()
      stopMusic()
    })
    showLevel('The Final Draw', 'Kill the Bandit')
    this.time.delayedCall(LEVEL_TWO_PAUSE_MS, () => this.beginDuel())
  }

  private beginDuel() {
    if (this.ended) return
    this.showingLevel = false
    this.paused = false
    hideLevel()
    showDuel(true)
    setGunLoaded(true)
    playMusic(this, 'music-duel')
  }

  update(_time: number, delta: number) {
    if (this.ended || this.paused) return
    const dt = Math.min(delta, 32) / 1000
    if (this.shootWait > 0) this.shootWait = Math.max(0, this.shootWait - dt)

    if (consumeShoot() && this.shootWait <= 0) {
      if (chamberBusy() || !fireChamber()) {
        if (chamberBusy()) announce('Reloading.')
        return
      }
      this.shootWait = 0.28
      this.fire('you')
      this.dismissHint()
    }
    if (consumeJump() && this.hopLeft <= 0) {
      this.hopLeft = HOP_MS
      this.dismissHint()
    }

    const youHop = this.stepHop(this.hopLeft, dt)
    this.hopLeft = youHop.left
    this.lift = youHop.lift
    const banditHop = this.stepHop(this.banditHopLeft, dt)
    this.banditHopLeft = banditHop.left
    this.banditLift = banditHop.lift
    this.updateBandit(dt)
    this.updateShots(dt)
    this.placeFighters()
  }

  private stepHop(left: number, dt: number) {
    if (left <= 0) return { left: 0, lift: 0 }
    const next = left - dt * 1000
    if (next <= 0) return { left: 0, lift: 0 }
    const t = 1 - next / HOP_MS
    return { left: next, lift: Math.sin(t * Math.PI) * HOP_LIFT }
  }

  private updateBandit(dt: number) {
    if (this.recover > 0) this.recover = Math.max(0, this.recover - dt)
    if (this.aiming > 0) {
      this.aiming -= dt
      this.aimMark.setVisible(true)
      if (this.aiming <= 0) {
        this.aimMark.setVisible(false)
        this.fire('bandit')
        this.recover = 0.4
        this.nextAim = 0.85 + Math.random() * 0.4
        announce('The bandit fired.')
      }
      return
    }
    this.aimMark.setVisible(false)
    if (this.banditHopLeft > 0) return
    this.nextAim -= dt
    if (this.nextAim <= 0) this.aiming = 0.14
  }

  private fire(from: 'you' | 'bandit') {
    if (this.ended) return
    playGunshot(this)
    const goingRight = from === 'you'
    const x = goingRight ? YOU_X + YOU_MUZZLE_X : BANDIT_X - BANDIT_MUZZLE_X
    const y = goingRight ? GROUND - YOU_MUZZLE_Y : GROUND - BANDIT_MUZZLE_Y
    const image = this.add.image(x, y, 'bullet').setDepth(7).setScale(BULLET_SCALE * 0.64)
    image.setRotation(goingRight ? -Math.PI / 2 : Math.PI / 2)
    this.shots.push({
      image,
      vx: goingRight ? BULLET_SPEED : -BULLET_SPEED,
      from,
      judged: false,
      dead: false,
    })
  }

  private updateShots(dt: number) {
    for (const shot of this.shots) {
      shot.image.x += shot.vx * dt
      if (shot.from === 'you' && !shot.judged && shot.image.x > BANDIT_X - 330 && this.onBody(0, BANDIT_BODY, shot.image.y)) {
        shot.judged = true
        const locked = this.aiming > 0 || this.recover > 0 || this.banditHopLeft > 0
        if (!locked && Math.random() < 0.82) this.banditHopLeft = HOP_MS
      }
      if (shot.image.x < -40 || shot.image.x > FIELD + 40) {
        shot.dead = true
        shot.image.destroy()
        continue
      }
      if (shot.from === 'bandit' && this.struck(this.lift, YOU_BODY, YOU_X, YOU_REACH, shot)) {
        shot.dead = true
        shot.image.destroy()
        this.hurtYou()
      } else if (shot.from === 'you' && this.struck(this.banditLift, BANDIT_BODY, BANDIT_X, BANDIT_REACH, shot)) {
        shot.dead = true
        shot.image.destroy()
        this.hurtBandit()
      }
    }
    if (this.ended) return
    this.shots = this.shots.filter((shot) => !shot.dead)
  }

  private onBody(feetLift: number, body: number, bulletY: number) {
    const feet = GROUND - feetLift
    return bulletY > feet - body + 8 && bulletY < feet - 10
  }

  private struck(feetLift: number, body: number, centerX: number, reach: number, shot: Shot) {
    if (Math.abs(shot.image.x - centerX) > reach) return false
    return this.onBody(feetLift, body, shot.image.y)
  }

  private hurtYou() {
    if (this.ended) return
    this.youLives -= 1
    setLives(this.youLives)
    this.you.setTint(0xffb4b4)
    this.time.delayedCall(140, () => {
      if (this.you.active) this.you.clearTint()
    })
    if (this.youLives <= 0) {
      this.finish('outgunned')
      return
    }
    announce(`The bandit hit you. ${livesLeft(this.youLives)}.`)
  }

  private hurtBandit() {
    if (this.ended) return
    this.banditLives -= 1
    setBanditLives(this.banditLives)
    this.bandit.setTint(0xffb4b4)
    this.time.delayedCall(140, () => {
      if (this.bandit.active) this.bandit.clearTint()
    })
    if (this.banditLives <= 0) {
      this.finish('duel')
      return
    }
    const left = this.banditLives === 1 ? 'Bandit has 1 life left.' : `Bandit has ${this.banditLives} lives left.`
    announce(`You hit the bandit. ${left}`)
  }

  private paintDesert() {
    // Camera zoom scroll puts worldView at (0,0)..(viewW,VIEW_H). Pin the bg there.
    const viewW = GAME_WIDTH / ZOOM
    this.add
      .image(viewW / 2, VIEW_H / 2, 'duel-bg')
      .setDisplaySize(viewW, VIEW_H)
      .setDepth(0)
      .setScrollFactor(1)
  }

  private placeFighters() {
    this.you.setY(GROUND - this.lift)
    this.bandit.setY(GROUND - this.banditLift)
    const youScale = Math.max(0.37, 0.82 - this.lift / 240)
    const banditScale = Math.max(0.42, 0.95 - this.banditLift / 240)
    this.youShadow.setScale(youScale, youScale * 0.8)
    this.banditShadow.setScale(banditScale, banditScale * 0.8)
  }

  private dismissHint() {
    if (!this.hinted) return
    this.hinted = false
    hideHint()
  }

  private finish(reason: 'duel' | 'outgunned') {
    if (this.ended) return
    this.ended = true
    releaseInput()
    hideHint()
    setShootReady(false)
    this.aimMark.setVisible(false)
    if (reason === 'duel') markLevelCleared(8)
    showDuelEnd(reason === 'duel' ? 'win' : 'lose')
    publishScore(this.score)
    setHandlers({
      onAgain: () => {
        if (this.scene.isPaused()) this.scene.resume()
        this.scene.restart({ score: this.score })
      },
      onMenu: () => {
        if (this.scene.isPaused()) this.scene.resume()
        this.scene.start('Menu')
      },
    })
  }

  private jumpFromPause(level: LevelId) {
    if (this.ended) return
    this.ended = true
    releaseInput()
    if (this.scene.isPaused()) this.scene.resume()
    if (level === 6) this.scene.start('Ride', { score: this.score })
    else if (level === 8) this.scene.restart({ score: this.score })
    else if (level === 1) this.scene.start('Play', { jumpLevel: 1 })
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
      showDuel(false)
      setGunLoaded(this.gunLoaded)
    })
  }
}
