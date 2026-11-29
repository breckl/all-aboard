import Phaser from 'phaser'
import { TRACK_WIDTH } from '../config'

const PIXEL = 4

export function pixelRect(
  g: Phaser.GameObjects.Graphics,
  color: number,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const sx = Math.round(x / PIXEL) * PIXEL
  const sy = Math.round(y / PIXEL) * PIXEL
  const sw = Math.max(PIXEL, Math.round(w / PIXEL) * PIXEL)
  const sh = Math.max(PIXEL, Math.round(h / PIXEL) * PIXEL)
  g.fillStyle(color, 1)
  g.fillRect(sx, sy, sw, sh)
}

export function pixelEllipse(
  g: Phaser.GameObjects.Graphics,
  color: number,
  cx: number,
  cy: number,
  w: number,
  h: number,
) {
  const rx = Math.max(PIXEL, w) / 2
  const ry = Math.max(PIXEL, h) / 2
  g.fillStyle(color, 1)
  const top = Math.round((cy - ry) / PIXEL) * PIXEL
  const bottom = cy + ry
  for (let y = top; y < bottom; y += PIXEL) {
    const ny = (y + PIXEL / 2 - cy) / ry
    const span = Math.sqrt(Math.max(0, 1 - ny * ny))
    const rw = Math.max(PIXEL, Math.round((rx * span * 2) / PIXEL) * PIXEL)
    const x = Math.round((cx - rw / 2) / PIXEL) * PIXEL
    g.fillRect(x, y, rw, PIXEL)
  }
}

function bake(
  scene: Phaser.Scene,
  key: string,
  width: number,
  height: number,
  draw: (g: Phaser.GameObjects.Graphics) => void,
  filter = Phaser.Textures.FilterMode.NEAREST,
) {
  const g = scene.add.graphics()
  g.setVisible(false)
  draw(g)
  g.generateTexture(key, width, height)
  g.destroy()
  scene.textures.get(key).setFilter(filter)
}

const TRAIN_PIXEL = 8

function trainBlock(
  g: Phaser.GameObjects.Graphics,
  color: number,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const s = TRAIN_PIXEL
  const sx = Math.round(x / s) * s
  const sy = Math.round(y / s) * s
  const sw = Math.max(s, Math.round(w / s) * s)
  const sh = Math.max(s, Math.round(h / s) * s)
  g.fillStyle(color, 1)
  g.fillRect(sx, sy, sw, sh)
}

export function paintTextures(scene: Phaser.Scene) {
  const smooth = Phaser.Textures.FilterMode.LINEAR
  bake(scene, 'rails', TRACK_WIDTH, 64, (g) => {
    g.fillStyle(0x6a4630, 1)
    for (let y = 4; y < 64; y += 16) g.fillRect(22, y, TRACK_WIDTH - 44, 5)
    g.fillStyle(0x8a6244, 1)
    for (let y = 5; y < 64; y += 16) g.fillRect(24, y, TRACK_WIDTH - 48, 2)
    const leftRail = 36
    const rightRail = TRACK_WIDTH - 42
    g.fillStyle(0x3e434a, 1)
    g.fillRect(leftRail, 0, 6, 64)
    g.fillRect(rightRail, 0, 6, 64)
    g.fillStyle(0xd5dbe2, 1)
    g.fillRect(leftRail + 1, 0, 2, 64)
    g.fillRect(rightRail + 1, 0, 2, 64)
  }, smooth)

  bake(scene, 'shadow', 80, 32, (g) => {
    g.fillStyle(0x000000, 0.62)
    g.fillEllipse(40, 16, 72, 24)
  }, smooth)

  bake(scene, 'puff', 16, 16, (g) => {
    g.fillStyle(0xffe14a, 1)
    g.fillCircle(8, 8, 6)
  })

  bake(scene, 'target', 64, 64, (g) => {
    g.fillStyle(0x1c140c, 1)
    g.fillCircle(32, 32, 31)
    g.fillStyle(0xe23b32, 1)
    g.fillCircle(32, 32, 27)
    g.fillStyle(0xfff8ea, 1)
    g.fillCircle(32, 32, 19)
    g.fillStyle(0xe23b32, 1)
    g.fillCircle(32, 32, 11)
    g.fillStyle(0xfff8ea, 1)
    g.fillCircle(32, 32, 4)
  })

  bake(scene, 'ride-cactus', 64, 96, (g) => {
    pixelRect(g, 0x1c140c, 16, 84, 32, 8)
    pixelRect(g, 0x1f6b38, 24, 12, 16, 80)
    pixelRect(g, 0x1f6b38, 8, 40, 20, 12)
    pixelRect(g, 0x1f6b38, 8, 20, 12, 28)
    pixelRect(g, 0x1f6b38, 36, 52, 20, 12)
    pixelRect(g, 0x1f6b38, 44, 32, 12, 28)
    pixelRect(g, 0x3d9a55, 28, 16, 8, 68)
    pixelRect(g, 0x3d9a55, 12, 24, 4, 16)
    pixelRect(g, 0x3d9a55, 48, 36, 4, 16)
  })

  bake(scene, 'ride-bush', 88, 64, (g) => {
    pixelRect(g, 0x6a4e32, 12, 48, 64, 12)
    pixelRect(g, 0x2f6a34, 8, 28, 28, 28)
    pixelRect(g, 0x2f6a34, 28, 16, 36, 36)
    pixelRect(g, 0x2f6a34, 56, 28, 24, 24)
    pixelRect(g, 0x6ea85a, 20, 20, 16, 12)
    pixelRect(g, 0x6ea85a, 44, 16, 16, 12)
  })
}

const ROOFS = [0x8f4638, 0x3e6b56, 0x3d5270, 0xb4532a]

function shiftColor(color: number, amount: number) {
  const channel = (value: number) => Math.min(255, Math.max(0, value + amount))
  const red = channel((color >> 16) & 255)
  const green = channel((color >> 8) & 255)
  const blue = channel(color & 255)
  return (red << 16) | (green << 8) | blue
}

export function drawCar(scene: Phaser.Scene, width: number, height: number, variant: number) {
  const container = scene.add.container(0, 0)
  const g = scene.add.graphics()
  const roof = ROOFS[variant % ROOFS.length]
  const shade = shiftColor(roof, -48)
  const light = shiftColor(roof, 28)

  const truck = (y: number) => {
    trainBlock(g, 0x2a241c, -16, y, width + 32, 24)
    trainBlock(g, 0x14110e, -16, y + 8, 16, 8)
    trainBlock(g, 0x14110e, width, y + 8, 16, 8)
  }
  truck(16)
  truck(Math.max(64, height - 48))

  trainBlock(g, 0x1c1814, -8, 0, width + 16, height)
  trainBlock(g, roof, 0, 8, width, height - 16)
  trainBlock(g, shade, 0, 8, 16, height - 16)
  trainBlock(g, shade, width - 16, 8, 16, height - 16)
  trainBlock(g, shade, 16, 8, width - 32, 8)
  trainBlock(g, shade, 16, height - 16, width - 32, 8)
  trainBlock(g, light, 24, 24, width - 48, Math.max(TRAIN_PIXEL, height - 48))
  trainBlock(g, 0xf4e2c4, 24, 24, 8, Math.max(TRAIN_PIXEL, height - 48))

  for (let y = 48; y < height - 48; y += 24) {
    trainBlock(g, shade, 24, y, width - 48, 8)
  }

  trainBlock(g, 0x1c1814, width / 2 - 8, -8, 16, 16)
  trainBlock(g, 0x1c1814, width / 2 - 8, height - 8, 16, 16)

  container.add(g)
  return container
}

/** Silver link across the gap between two cars. `length` is the gap height. */
export function drawCoupler(scene: Phaser.Scene, length: number) {
  const container = scene.add.container(0, 0)
  const g = scene.add.graphics()
  const extra = 16
  trainBlock(g, 0x4a5158, -8, -extra, 16, length + extra * 2)
  trainBlock(g, 0xd5dbe1, -8, -extra, 8, length + extra * 2)
  container.add(g)
  return container
}
