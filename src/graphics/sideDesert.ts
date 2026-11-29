import Phaser from 'phaser'
import { pixelEllipse, pixelRect } from './textures'

type Drift = {
  target: { x: number }
  speed: number
  limit: number
  span: number
}

export type SideDesert = {
  sand: Phaser.GameObjects.TileSprite
  drift: Drift[]
}

// An original side-view desert: dusty blue sky, a high morning sun,
// stepped buttes, and a sand floor. Used by the duel.
export function paintSideDesert(
  scene: Phaser.Scene,
  layout: { width: number; ground: number; bottom: number },
): SideDesert {
  const { width, ground, bottom } = layout
  const s = ground / 820
  const drift: Drift[] = []

  scene.cameras.main.setBackgroundColor('#7eb6d6')
  scene.add.rectangle(width / 2, ground / 2, width, ground, 0x7eb6d6).setDepth(0)
  scene.add.rectangle(width / 2, ground - ground * 0.07, width, ground * 0.14, 0xf6d7a8).setDepth(0)

  const sunX = width * 0.22
  const sunY = ground * 0.16
  const sun = scene.add.graphics().setDepth(0)
  pixelEllipse(sun, 0xfff1c2, sunX, sunY, 72 * s, 72 * s)
  pixelEllipse(sun, 0xffe7a3, sunX, sunY, 40 * s, 40 * s)

  const clouds = [
    [width * 0.38, ground * 0.12, 1],
    [width * 0.72, ground * 0.2, 0.8],
    [width * 0.56, ground * 0.3, 0.62],
  ] as const
  for (const [x, y, scale] of clouds) {
    const cloud = scene.add.graphics().setDepth(0)
    pixelEllipse(cloud, 0xfff8ee, 0, 0, 80 * s * scale, 28 * s * scale)
    pixelEllipse(cloud, 0xfff8ee, -32 * s * scale, 6 * s * scale, 44 * s * scale, 20 * s * scale)
    pixelEllipse(cloud, 0xfff8ee, 32 * s * scale, 8 * s * scale, 48 * s * scale, 20 * s * scale)
    cloud.setPosition(x, y)
    drift.push({ target: cloud, speed: 0.06, limit: -80 * s, span: width + 160 * s })
  }

  const buttes = [
    { x: width * 0.12, w: 150, h: 210, body: 0xb56a58, cap: 0xd89274 },
    { x: width * 0.4, w: 96, h: 150, body: 0xc47b66, cap: 0xe2a88a },
    { x: width * 0.68, w: 180, h: 250, body: 0xa85a42, cap: 0xd48a68 },
    { x: width * 0.92, w: 70, h: 120, body: 0xc4846a, cap: 0xe0b090 },
  ]
  for (const spot of buttes) {
    const rock = scene.add.graphics().setDepth(1)
    const w = spot.w * s
    const h = spot.h * s
    pixelRect(rock, spot.body, -w / 2, -h, w, h)
    pixelRect(rock, spot.body, -w / 2 - 12 * s, -h * 0.28, 12 * s, h * 0.28)
    pixelRect(rock, spot.body, w / 2, -h * 0.22, 12 * s, h * 0.22)
    pixelRect(rock, spot.cap, -w / 2, -h, w, 16 * s)
    pixelRect(rock, 0xfff1dc, -w / 2 + 8 * s, -h, w * 0.28, 8 * s)
    rock.setPosition(spot.x, ground)
    drift.push({ target: rock, speed: 0.14, limit: -w, span: width + w * 2 })
  }

  const dunes = [
    { x: width * 0.08, w: 220, h: 46 },
    { x: width * 0.36, w: 280, h: 58 },
    { x: width * 0.64, w: 240, h: 42 },
    { x: width * 0.9, w: 200, h: 50 },
  ]
  for (const spot of dunes) {
    const dune = scene.add.graphics().setDepth(2)
    pixelEllipse(dune, 0xd7a15c, 0, 0, spot.w * s, spot.h * s)
    pixelEllipse(dune, 0xf0c98a, -spot.w * 0.08 * s, -spot.h * 0.12 * s, spot.w * 0.55 * s, spot.h * 0.4 * s)
    dune.setPosition(spot.x, ground - 6 * s)
    drift.push({ target: dune, speed: 0.34, limit: -spot.w * s, span: width + spot.w * s })
  }

  const cacti = [width * 0.24, width * 0.52, width * 0.8]
  for (const x of cacti) {
    const plant = scene.add.graphics().setDepth(2)
    pixelRect(plant, 0x2f7a42, -8 * s, -80 * s, 16 * s, 80 * s)
    pixelRect(plant, 0x2f7a42, -28 * s, -52 * s, 24 * s, 12 * s)
    pixelRect(plant, 0x2f7a42, -28 * s, -72 * s, 12 * s, 28 * s)
    pixelRect(plant, 0x2f7a42, 4 * s, -40 * s, 24 * s, 12 * s)
    pixelRect(plant, 0x2f7a42, 16 * s, -60 * s, 12 * s, 24 * s)
    pixelRect(plant, 0x6ea85a, -4 * s, -76 * s, 4 * s, 68 * s)
    plant.setPosition(x, ground)
    drift.push({ target: plant, speed: 0.34, limit: -40 * s, span: width + 80 * s })
  }

  const sandH = bottom - ground
  const sand = scene.add
    .tileSprite(width / 2, ground + sandH / 2, width, sandH, 'sand')
    .setDepth(3)
  scene.add.rectangle(width / 2, ground, width, 10 * s, 0xc49658).setDepth(3)

  return { sand, drift }
}

export type RideHorizon = {
  sky: Phaser.GameObjects.TileSprite
  buttes: Phaser.GameObjects.TileSprite
}

/** Sky behind, buttes in front. The band is shorter than half the screen so the art stays zoomed out. */
export function paintRideHorizon(
  scene: Phaser.Scene,
  layout: { width: number; ground: number; bottom: number },
): RideHorizon {
  const { width, ground, bottom } = layout
  scene.cameras.main.setBackgroundColor('#000000')
  const source = scene.textures.get('ride-sky').getSourceImage() as { width: number; height: number }
  const bandH = Math.round(bottom * 0.3)
  const scale = bandH / source.height
  const centerY = ground - bandH / 2
  const sky = scene.add
    .tileSprite(width / 2, centerY, width, bandH, 'ride-sky')
    .setTileScale(scale, scale)
    .setDepth(0)
  const buttes = scene.add
    .tileSprite(width / 2, centerY, width, bandH, 'ride-buttes')
    .setTileScale(scale, scale)
    .setDepth(1)
  return { sky, buttes }
}
