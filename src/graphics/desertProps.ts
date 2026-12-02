/** Crops from the desert prop sheet, measured from the opaque pixels. */
export type DesertProp = {
  key: string
  x: number
  y: number
  w: number
  h: number
}

export const DESERT_PROP_SCALE = 0.5

export const DESERT_PROPS: DesertProp[] = [
  { key: 'prop-pebbles', x: 51, y: 90, w: 80, h: 49 },
  { key: 'prop-stone', x: 170, y: 83, w: 79, h: 56 },
  { key: 'prop-pile', x: 277, y: 69, w: 121, h: 77 },
  { key: 'prop-outcrop', x: 429, y: 49, w: 172, h: 102 },
  { key: 'prop-slab', x: 634, y: 72, w: 156, h: 79 },
  { key: 'prop-redrock', x: 819, y: 50, w: 167, h: 104 },
  { key: 'prop-saguaro', x: 27, y: 166, w: 109, h: 140 },
  { key: 'prop-bloom', x: 149, y: 167, w: 97, h: 138 },
  { key: 'prop-pear', x: 255, y: 200, w: 97, h: 109 },
  { key: 'prop-barrel', x: 366, y: 189, w: 96, h: 115 },
  { key: 'prop-round', x: 471, y: 216, w: 96, h: 90 },
  { key: 'prop-mini', x: 578, y: 227, w: 82, h: 77 },
  { key: 'prop-yucca', x: 671, y: 212, w: 110, h: 94 },
  { key: 'prop-agave', x: 790, y: 217, w: 114, h: 89 },
  { key: 'prop-brush', x: 911, y: 217, w: 99, h: 87 },
]

/** Rocks, plus the saguaro and barrel cactus, beside the train. */
export const GROUND_PROPS: DesertProp[] = DESERT_PROPS.filter(
  (prop) => prop.y < 160 || prop.key === 'prop-saguaro' || prop.key === 'prop-barrel',
)
