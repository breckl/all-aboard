import Phaser from 'phaser'
import { Desert } from '../objects/Desert'
import { Train } from '../objects/Train'
import {
  announce,
  continueLevel,
  continueScore,
  publishScore,
  rememberBest,
  setHandlers,
  showOver,
  type FailReason,
  type LevelId,
} from '../ui'

export class GameOver extends Phaser.Scene {
  private desert!: Desert
  private train!: Train
  private score = 0
  private reason: FailReason = 'gap'

  constructor() {
    super('GameOver')
  }

  init(data: { score?: number; reason?: FailReason }) {
    this.score = data.score ?? 0
    this.reason = data.reason ?? 'gap'
  }

  create() {
    this.cameras.main.setBackgroundColor('#e7c78a')
    this.desert = new Desert(this)
    this.train = new Train(this)
    const best = rememberBest(this.score)
    const title =
      this.reason === 'win' || this.reason === 'duel'
        ? 'You got them!'
        : this.reason === 'ride'
          ? 'You made it'
          : this.reason === 'bullet' || this.reason === 'bomb' || this.reason === 'outgunned'
            ? 'Wasted'
            : 'Game over'
    let reasonText = 'A bullet hit you.'
    if (this.reason === 'gap') reasonText = 'You fell between the train cars.'
    else if (this.reason === 'side') reasonText = 'You fell off the train.'
    else if (this.reason === 'miss') reasonText = 'You did not jump on in time.'
    else if (this.reason === 'bomb') reasonText = 'A bomb got you.'
    else if (this.reason === 'time') reasonText = 'You ran out of time.'
    else if (this.reason === 'win') reasonText = 'You cleared Easy, Medium, and Hard.'
    else if (this.reason === 'cactus') reasonText = 'You hit a cactus.'
    else if (this.reason === 'rock') reasonText = 'You hit a rock.'
    else if (this.reason === 'bush') reasonText = 'You hit a bush.'
    else if (this.reason === 'ride') reasonText = 'You jumped the cacti and bushes.'
    else if (this.reason === 'duel') reasonText = 'You won the duel.'
    else if (this.reason === 'outgunned') reasonText = 'The bandit shot you.'
    showOver({ score: this.score, best, title, reason: reasonText })
    publishScore(this.score)
    announce(`${title}. ${reasonText} Score ${this.score}. Best ${best}.`)
    setHandlers({
      onAgain: () => {
        const level = continueLevel()
        const score = continueScore()
        if (level === 6) this.scene.start('Ride', { score })
        else if (level === 8) this.scene.start('Duel', { score })
        else if (level === 1) this.scene.start('Play')
        else this.scene.start('Play', { jumpLevel: level as LevelId, score })
      },
      onMenu: () => this.scene.start('Menu'),
    })
  }

  update(_time: number, delta: number) {
    const dt = Math.min(delta, 32) / 1000
    this.desert.update(dt, 60)
    this.train.update(dt, 60)
  }
}
