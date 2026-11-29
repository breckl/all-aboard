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
  { key: 'prop-pebbles', x: 43, y: 84, w: 82, h: 54 },
  { key: 'prop-stone', x: 169, y: 81, w: 75, h: 66 },
  { key: 'prop-pile', x: 282, y: 65, w: 112, h: 86 },
  { key: 'prop-outcrop', x: 432, y: 51, w: 161, h: 106 },
  { key: 'prop-slab', x: 634, y: 70, w: 149, h: 88 },
  { key: 'prop-redrock', x: 819, y: 52, w: 170, h: 109 },
  { key: 'prop-saguaro', x: 30, y: 169, w: 98, h: 123 },
  { key: 'prop-bloom', x: 147, y: 175, w: 92, h: 119 },
  { key: 'prop-pear', x: 252, y: 194, w: 92, h: 100 },
  { key: 'prop-barrel', x: 365, y: 189, w: 92, h: 106 },
  { key: 'prop-round', x: 475, y: 206, w: 85, h: 92 },
  { key: 'prop-mini', x: 582, y: 214, w: 77, h: 79 },
  { key: 'prop-yucca', x: 677, y: 199, w: 106, h: 99 },
  { key: 'prop-agave', x: 796, y: 206, w: 100, h: 89 },
  { key: 'prop-brush', x: 910, y: 206, w: 91, h: 87 },
]

/** Rocks, plus the saguaro and barrel cactus, beside the train. */
export const GROUND_PROPS: DesertProp[] = DESERT_PROPS.filter(
  (prop) => prop.y < 160 || prop.key === 'prop-saguaro' || prop.key === 'prop-barrel',
)
