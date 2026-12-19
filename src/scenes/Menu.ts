import Phaser from 'phaser'
import { Desert } from '../objects/Desert'
import { Train } from '../objects/Train'
import {
  clearLevelProgress,
  consumeLevelOneStart,
  continueLevel,
  continueScore,
  markReady,
  openFront,
  resumeSavedPlayer,
  saveProgress,
  setHandlers,
  type LevelId,
} from '../ui'

export class Menu extends Phaser.Scene {
  private desert?: Desert
  private train?: Train

  constructor() {
    super('Menu')
  }

  create() {
    this.cameras.main.setBackgroundColor('#000000')
    try {
      this.desert = new Desert(this)
      this.train = new Train(this)
    } catch (err) {
      console.error(err)
    }
    const startLevel = (level: LevelId) => {
      if (level === 6) this.scene.start('Ride', { score: continueScore() })
      else if (level === 8) this.scene.start('Duel', { score: continueScore() })
      else if (level === 1) this.scene.start('Play', {})
      else this.scene.start('Play', { jumpLevel: level })
    }
    setHandlers({
      onPlay: () => startLevel(continueLevel()),
      onRestart: () => {
        clearLevelProgress()
        saveProgress({ lastLevel: 1 })
        this.scene.start('Play', {})
      },
      onJumpLevel: (level) => startLevel(level),
    })
    markReady()
    if (consumeLevelOneStart()) {
      void resumeSavedPlayer().finally(() => {
        if (this.scene.isActive()) this.scene.start('Play', {})
      })
      return
    }
    openFront()
  }

  update(_time: number, delta: number) {
    if (!this.desert || !this.train) return
    const dt = Math.min(delta, 32) / 1000
    this.desert.update(dt, 80)
    this.train.update(dt, 80)
  }
}
