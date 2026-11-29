import Phaser from 'phaser'
import {
  GAME_HEIGHT,
  GAME_WIDTH,
  GROUND_SCROLL,
  TRACK_WIDTH,
  TRAIN_LEFT,
  TRAIN_RIGHT,
} from '../config'
import { GROUND_PROPS, DESERT_PROP_SCALE } from '../graphics/desertProps'

type Band = 'left' | 'right'

type Prop = {
  image: Phaser.GameObjects.Image
  band: Band
  width: number
  wide: boolean
}

const SPACING = 120

export class Desert {
  private readonly sand: Phaser.GameObjects.TileSprite
  private readonly rails: Phaser.GameObjects.TileSprite
  private readonly props: Prop[] = []

  constructor(scene: Phaser.Scene) {
    this.sand = scene.add
      .tileSprite(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 'sand')
      .setDepth(0)

    this.rails = scene.add
      .tileSprite(GAME_WIDTH / 2, GAME_HEIGHT / 2, TRACK_WIDTH, GAME_HEIGHT, 'rails')
      .setDepth(4)

    for (let i = 0; i < GROUND_PROPS.length * 2; i++) {
      const frame = GROUND_PROPS[i % GROUND_PROPS.length]
      const y = i * SPACING - 120
      this.addProp(scene, frame.key, i % 2 === 0 ? 'left' : 'right', frame.w, DESERT_PROP_SCALE, false, y)
    }
  }

  private addProp(
    scene: Phaser.Scene,
    key: string,
    band: Band,
    width: number,
    scale: number,
    wide: boolean,
    y: number,
  ) {
    const image = scene.add.image(0, 0, key).setDepth(wide ? 1 : 3).setScale(scale)
    const prop = { image, band, width, wide }
    image.setPosition(this.randomX(prop), y)
    this.props.push(prop)
  }

  private randomX(prop: Prop) {
    if (prop.wide) {
      if (prop.band === 'left') return Phaser.Math.FloatBetween(-30, TRAIN_LEFT - 16)
      return Phaser.Math.FloatBetween(TRAIN_RIGHT + 16, GAME_WIDTH + 30)
    }

    const half = (prop.width * Math.abs(prop.image.scaleX)) / 2
    if (prop.band === 'left') {
      const min = half + 4
      const max = Math.max(min + 4, TRAIN_LEFT - half - 6)
      return Phaser.Math.FloatBetween(min, max)
    }
    const max = GAME_WIDTH - half - 4
    const min = Math.min(max - 4, TRAIN_RIGHT + half + 6)
    return Phaser.Math.FloatBetween(min, max)
  }

  update(dt: number, scroll: number) {
    const shift = scroll * GROUND_SCROLL * dt
    // Tile offset samples the opposite way from sprite y, so the sand and
    // rails stay on the same plane as the rocks and cacti.
    this.sand.tilePositionY -= shift
    this.rails.tilePositionY -= shift

    for (const prop of this.props) {
      prop.image.y += shift
      if (prop.image.y - 40 > GAME_HEIGHT) {
        let top = 0
        for (const other of this.props) top = Math.min(top, other.image.y)
        prop.image.y = top - SPACING
        prop.image.x = this.randomX(prop)
      }
    }
  }
}
