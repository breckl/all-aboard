import Phaser from 'phaser'
import bandit from '../assets/bandit.png'
import cowboy from '../assets/cowboy.png'
import cowboyRun from '../assets/cowboy-run.png'
import cowboyShoot from '../assets/cowboy-shoot.png'
import desertSheet from '../assets/desert-props.png'
import gearSheet from '../assets/gear-sheet.png'
import gunshot from '../assets/gunshot.mp3'
import music1 from '../assets/music-1.mp3'
import music2 from '../assets/music-2.mp3'
import musicDuel from '../assets/music-duel.mp3'
import horseRun from '../assets/horse-run.png'
import rideButtes from '../assets/ride-buttes.png'
import rideSky from '../assets/ride-sky.jpg'
import sand from '../assets/sand.jpg'
import duelBg from '../assets/duel-bg.jpg'
import goldBar from '../assets/gold-bar.png'
import { DESERT_PROPS } from '../graphics/desertProps'
import { GEAR_SPRITES } from '../graphics/gearSprites'
import { paintTextures } from '../graphics/textures'

export class Boot extends Phaser.Scene {
  constructor() {
    super('Boot')
  }

  preload() {
    this.load.image('gunman', cowboy)
    this.load.image('bandit', bandit)
    this.load.spritesheet('cowboy-run', cowboyRun, { frameWidth: 112, frameHeight: 176 })
    this.load.spritesheet('cowboy-shoot', cowboyShoot, { frameWidth: 192, frameHeight: 376 })
    this.load.spritesheet('horse-run', horseRun, { frameWidth: 203, frameHeight: 156 })
    this.load.image('desert-sheet', desertSheet)
    this.load.image('gear-sheet', gearSheet)
    this.load.image('sand', sand)
    this.load.image('ride-sky', rideSky)
    this.load.image('ride-buttes', rideButtes)
    this.load.image('duel-bg', duelBg)
    this.load.image('gold-bar', goldBar)
    this.load.audio('gunshot', gunshot)
    this.load.audio('music-1', music1)
    this.load.audio('music-2', music2)
    this.load.audio('music-duel', musicDuel)
  }

  create() {
    this.cameras.main.setBackgroundColor('#000000')
    try {
      this.sliceDesertProps()
      this.sliceGear()
    } catch (err) {
      console.error(err)
    }

    let started = false
    const openMenu = () => {
      if (started) return
      started = true
      try {
        paintTextures(this)
        for (const key of ['sand', 'ride-sky', 'ride-buttes', 'gunman', 'bandit', 'cowboy-run', 'cowboy-shoot', 'horse-run', 'medkit', 'bomb', 'bullet', 'gold-bar']) {
          if (this.textures.exists(key)) {
            this.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST)
          }
        }
        if (this.textures.exists('cowboy-run') && !this.anims.exists('cowboy-run')) {
          this.anims.create({
            key: 'cowboy-run',
            frames: this.anims.generateFrameNumbers('cowboy-run', { frames: [0, 2] }),
            frameRate: 8,
            repeat: -1,
            skipMissedFrames: false,
          })
        }
        if (this.textures.exists('cowboy-shoot') && !this.anims.exists('cowboy-shoot')) {
          this.anims.create({
            key: 'cowboy-shoot',
            frames: this.anims.generateFrameNumbers('cowboy-shoot', { start: 2, end: 3 }),
            frameRate: 8,
            repeat: 0,
          })
        }
      } catch (err) {
        console.error(err)
      }
      this.scene.start('Menu')
    }

    document.fonts.ready.then(openMenu)
    this.time.delayedCall(1500, openMenu)
  }

  private sliceDesertProps() {
    const source = this.textures.get('desert-sheet').getSourceImage() as CanvasImageSource
    for (const frame of DESERT_PROPS) {
      if (this.textures.exists(frame.key)) continue
      const canvas = document.createElement('canvas')
      canvas.width = frame.w
      canvas.height = frame.h
      const ctx = canvas.getContext('2d')
      if (!ctx) continue
      ctx.imageSmoothingEnabled = false
      ctx.drawImage(source, frame.x, frame.y, frame.w, frame.h, 0, 0, frame.w, frame.h)
      this.textures.addCanvas(frame.key, canvas)
      this.textures.get(frame.key).setFilter(Phaser.Textures.FilterMode.NEAREST)
    }
  }

  private sliceGear() {
    const source = this.textures.get('gear-sheet').getSourceImage() as CanvasImageSource
    for (const frame of GEAR_SPRITES) {
      if (this.textures.exists(frame.key)) continue
      const canvas = document.createElement('canvas')
      canvas.width = frame.w
      canvas.height = frame.h
      const ctx = canvas.getContext('2d')
      if (!ctx) continue
      ctx.imageSmoothingEnabled = false
      ctx.drawImage(source, frame.x, frame.y, frame.w, frame.h, 0, 0, frame.w, frame.h)
      this.textures.addCanvas(frame.key, canvas)
      this.textures.get(frame.key).setFilter(Phaser.Textures.FilterMode.NEAREST)
    }
  }
}
