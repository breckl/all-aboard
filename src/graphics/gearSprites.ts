/** Crops from the gear sheet. The dynamite on that sheet is not used yet. */
export type GearSprite = {
  key: 'medkit' | 'bomb' | 'bullet'
  x: number
  y: number
  w: number
  h: number
}

export const GEAR_SPRITES: GearSprite[] = [
  { key: 'medkit', x: 70, y: 83, w: 197, h: 177 },
  { key: 'bomb', x: 570, y: 69, w: 154, h: 203 },
  { key: 'bullet', x: 833, y: 98, w: 90, h: 162 },
]

/** Keeps the new art about the size of the old drawn icons. */
export const MEDKIT_SCALE = 0.4
export const BOMB_SCALE = 0.4
export const BULLET_SCALE = 0.4

/** Round body center inside the bomb crop, so the ring sits on the bomb. */
export const BOMB_ORIGIN_Y = 126 / 203
