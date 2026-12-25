import type { ShapeName } from './leaf'

/**
 * Every plant the app can draw, and which one a record gets.
 *
 * Nobody picks a drawing. It follows from what the record already says: the
 * species decides the leaf, the cultivar its colour, and the variegation the
 * pattern over it. A species that is not here falls back to its genus, and a
 * genus that is not here to a plain green plant, so there is always a drawing.
 */

/** Light half, dark half, veins. */
export type Green = readonly [light: string, dark: string, vein: string]

/** A pattern over the green: `sector` is halves and wedges between the veins,
 *  `splash` is flecks, `edge` a margin, `core` a pale heart, and `white` a
 *  leaf that is pale all over with the green left in streaks. `half` is one
 *  clean half and streaks of a second colour on the other, `lower` always the half that hangs lowest, `marble` that
 *  same half and flecks that run into each other, and `mottle` blotches all over. */
export type Pattern = {
  as: 'sector' | 'splash' | 'edge' | 'core' | 'white' | 'half' | 'lower' | 'marble' | 'mottle'
  /** Pairs of lit and shaded colour. More than one is a tricolor. */
  colors: ReadonlyArray<readonly [lit: string, shaded: string]>
}

export type PotName = 'terracotta' | 'sand' | 'blue' | 'ochre'

/** x, y, degrees off straight down, length, left half, right half, bend. */
export type LeafAt = readonly [number, number, number, number, number, number, number]

type Base = {
  label: string
  shape: ShapeName
  greens: readonly Green[]
  /** How thick the veins are drawn. */
  vein: number
  /** The pot the first one stands in; the next ones take the next colours. */
  pot: PotName
  split?: boolean
  holes?: boolean
  ribbed?: boolean
  /** A stem that is not green. */
  stem?: string
  /** On a trunk, like a Dracaena. */
  cane?: boolean
  /** Leaves that rise out of the pot themselves, without a stem. */
  upright?: boolean
  potInFront?: boolean
  /** The pattern the plant always has, whatever the variegation field says. */
  own?: Pattern
}

export type Kind = Base &
  (
    | { form: 'leaves'; leaves: readonly LeafAt[] }
    /** Hanging over the pot in strings, with a pair of leaves every so many
     *  units down. `needles` is one with thin leaves, close together. */
    | { form: 'trail'; length: number; width: number; every: number; needles?: boolean }
    | {
        form: 'feather'
        length: number
        width: number
        fronds: ReadonlyArray<readonly [number, number]>
        pairs: number
        spread: number
      }
    | { form: 'hand'; length: number; width: number; fronds: ReadonlyArray<readonly [number, number]> }
  )

const greens = (...rows: string[]): Green[] => rows.map((row) => row.split(' ') as unknown as Green)

const ALL = {
  aglaonema: {
    label: 'Aglaonema commutatum',
    form: 'leaves',
    shape: 'leafy',
    greens: greens('#3f7a52 #2f6243 #cfe6c4', '#4d8a57 #3a6f49 #d8ecca', '#356b4a #275238 #c6dfbc'),
    vein: 1.6,
    pot: 'blue',
    own: { as: 'core', colors: [['#b9cdb4', '#a3baa0']] },
    leaves: [
      [116, 176, -40, 132, 1, 1.1, 0.15],
      [290, 168, 40, 136, 1.1, 1, -0.15],
      [164, 104, -14, 146, 1, 1.1, 0.1],
      [242, 98, 14, 150, 1.1, 1, -0.1],
      [204, 196, 0, 120, 1.05, 1, 0],
    ],
  },
  alocasia: {
    label: 'Alocasia',
    form: 'leaves',
    shape: 'arrow',
    greens: greens('#3f7a52 #2f6243 #a9cfa0', '#4d8a57 #3a6f49 #b9d9a6', '#2f6b4f #235440 #9cc7a0'),
    vein: 1.7,
    pot: 'terracotta',
    leaves: [
      [112, 156, -28, 140, 0.85, 1, 0.15],
      [290, 146, 30, 144, 1, 0.85, -0.15],
      [202, 96, 2, 168, 1, 0.92, 0.08],
    ],
  },
  'alocasia-green-unicorn': {
    label: 'Alocasia ‘Green Unicorn’',
    form: 'leaves',
    shape: 'arrow',
    greens: greens('#5fa354 #478642 #e4f2c8', '#6db05c #529349 #ebf6d2', '#4f9250 #3a763f #d8ebbc'),
    vein: 3,
    pot: 'ochre',
    ribbed: true,
    leaves: [
      [112, 156, -28, 140, 0.85, 1, 0.15],
      [290, 146, 30, 144, 1, 0.85, -0.15],
      [202, 96, 2, 168, 1, 0.92, 0.08],
    ],
  },
  'alocasia-maharani': {
    label: 'Alocasia ‘Maharani’',
    form: 'leaves',
    shape: 'shield',
    greens: greens('#7c9689 #647e72 #c4d6ca', '#8aa497 #708a7e #cfdfd4', '#6d887b #577165 #b7cbbf'),
    vein: 2.6,
    pot: 'terracotta',
    ribbed: true,
    leaves: [
      [122, 176, -28, 108, 0.85, 1, 0.15],
      [284, 184, 34, 104, 1, 0.85, -0.15],
      [202, 112, 2, 140, 1, 0.95, 0.06],
      [146, 254, -40, 66, 0.85, 1, 0.1],
    ],
  },
  'alocasia-dragon-scale': {
    label: 'Alocasia ‘Dragon Scale’',
    form: 'leaves',
    shape: 'shield',
    greens: greens('#5f8f7c #4a7565 #284f43', '#6c9c87 #54806e #2f584b', '#54836f #406a5a #234639'),
    vein: 3.6,
    pot: 'sand',
    leaves: [
      [118, 184, -30, 112, 0.85, 1, 0.15],
      [288, 174, 32, 116, 1, 0.85, -0.15],
      [202, 120, 2, 138, 1, 0.95, 0.06],
    ],
  },
  'alocasia-silver-dragon': {
    label: 'Alocasia ‘Silver Dragon’',
    form: 'leaves',
    shape: 'shield',
    greens: greens('#9db8ad #86a397 #4a6e60', '#abc4b9 #93afa3 #527767', '#8fac9f #78968a #41645a'),
    vein: 3.2,
    pot: 'terracotta',
    leaves: [
      [122, 176, -28, 108, 0.85, 1, 0.15],
      [284, 184, 34, 104, 1, 0.85, -0.15],
      [202, 118, 2, 134, 1, 0.95, 0.06],
      [146, 254, -40, 66, 0.85, 1, 0.1],
    ],
  },
  'alocasia-cucullata': {
    label: 'Alocasia cucullata',
    form: 'leaves',
    shape: 'heart',
    greens: greens('#4f9a4e #3b7f40 #cbe6b0', '#62ab58 #498e49 #d9efbe', '#438a4a #316f3b #bfdda6'),
    vein: 1.5,
    pot: 'sand',
    leaves: [
      [104, 196, -44, 88, 0.95, 1, 0.15],
      [298, 190, 44, 90, 1, 0.95, -0.15],
      [150, 122, -20, 96, 0.95, 1, 0.1],
      [256, 116, 20, 98, 1, 0.95, -0.1],
      [204, 78, 2, 100, 1, 1, 0.05],
      [204, 204, 0, 86, 1, 1, 0],
    ],
  },
  'alocasia-stingray': {
    label: 'Alocasia ‘Stingray’',
    form: 'leaves',
    shape: 'ray',
    greens: greens('#4b8f4c #37743c #d3e8b8', '#5a9f55 #438346 #def0c4', '#3f8147 #2d6636 #c8e0ae'),
    vein: 2,
    pot: 'blue',
    leaves: [
      [112, 150, -26, 142, 0.9, 1, 0.2],
      [290, 142, 28, 146, 1, 0.9, -0.2],
      [202, 78, 3, 172, 1, 0.95, 0.08],
      [270, 250, 44, 86, 1, 0.85, -0.1],
    ],
  },
  'alocasia-melo': {
    label: 'Alocasia melo',
    form: 'leaves',
    shape: 'shield',
    greens: greens('#3f6f63 #2f574d #8fb3a5', '#4b7d70 #396458 #9dc0b2', '#366257 #284b42 #82a698'),
    vein: 2,
    pot: 'ochre',
    ribbed: true,
    leaves: [
      [122, 176, -28, 108, 0.85, 1, 0.15],
      [284, 184, 34, 104, 1, 0.85, -0.15],
      [202, 112, 2, 140, 1, 0.95, 0.06],
      [146, 254, -40, 66, 0.85, 1, 0.1],
    ],
  },
  'alocasia-black-velvet': {
    label: 'Alocasia ‘Black Velvet’',
    form: 'leaves',
    shape: 'wide',
    greens: greens('#27392f #1a2820 #e6ecdc', '#304538 #213128 #ecf1e2', '#203027 #152019 #dfe6d5'),
    vein: 3.4,
    pot: 'sand',
    leaves: [
      [116, 206, -34, 100, 0.85, 1, 0.1],
      [288, 198, 34, 104, 1, 0.85, -0.1],
      [202, 142, 2, 124, 1, 1, 0.04],
    ],
  },
  'alocasia-black-velvet-pink': {
    label: 'Alocasia ‘Black Velvet Pink’',
    form: 'leaves',
    shape: 'wide',
    greens: greens('#27392f #1a2820 #e6ecdc', '#304538 #213128 #ecf1e2', '#203027 #152019 #dfe6d5'),
    vein: 3.4,
    pot: 'terracotta',
    own: { as: 'sector', colors: [['#f0aab6', '#e0929f']] },
    leaves: [
      [116, 206, -34, 100, 0.85, 1, 0.1],
      [288, 198, 34, 104, 1, 0.85, -0.1],
      [202, 142, 2, 124, 1, 1, 0.04],
    ],
  },
  'alocasia-ninja': {
    label: 'Alocasia ‘Ninja’',
    form: 'leaves',
    shape: 'heart',
    greens: greens('#1f2e29 #14201c #6f877c', '#273832 #1a2723 #7b9388', '#192621 #101a16 #637a70'),
    vein: 1.8,
    pot: 'ochre',
    ribbed: true,
    leaves: [
      [116, 206, -34, 108, 0.85, 1, 0.1],
      [288, 196, 34, 112, 1, 0.85, -0.1],
      [202, 136, 2, 134, 1, 1, 0.04],
    ],
  },
  'alocasia-sinuata': {
    label: 'Alocasia sinuata',
    form: 'leaves',
    shape: 'shield',
    greens: greens('#4c8f5a #35704a #24543a', '#5b9f66 #417f54 #2c6044', '#40804f #2c623f #1e4a33'),
    vein: 2.6,
    pot: 'blue',
    ribbed: true,
    leaves: [
      [118, 184, -30, 112, 0.85, 1, 0.15],
      [288, 174, 32, 116, 1, 0.85, -0.15],
      [202, 120, 2, 138, 1, 0.95, 0.06],
    ],
  },
  'alocasia-suhirmaniana': {
    label: 'Alocasia suhirmaniana',
    form: 'leaves',
    shape: 'arrow',
    greens: greens('#3a7550 #2a5c3e #d2e6cc', '#47845a #346948 #dcecd4', '#2f6746 #214f35 #c6dcc0'),
    vein: 2.4,
    pot: 'sand',
    stem: '#a4525a',
    leaves: [
      [112, 156, -28, 140, 0.85, 1, 0.15],
      [290, 146, 30, 144, 1, 0.85, -0.15],
      [202, 96, 2, 168, 1, 0.92, 0.08],
    ],
  },
  'alocasia-cuprea': {
    label: 'Alocasia cuprea',
    form: 'leaves',
    shape: 'shield',
    greens: greens('#4d5f52 #3a4a40 #b9a58c', '#7a5a48 #5f4436 #d8b69c', '#43574b #324439 #b09d86'),
    vein: 2.2,
    pot: 'ochre',
    ribbed: true,
    leaves: [
      [116, 170, -28, 124, 0.85, 1, 0.15],
      [290, 158, 30, 128, 1, 0.85, -0.15],
      [202, 102, 2, 152, 1, 0.95, 0.06],
    ],
  },
  'alocasia-golden-latte': {
    label: 'Alocasia cuprea ‘Golden Latte’',
    form: 'leaves',
    shape: 'shield',
    greens: greens('#c2a456 #a98c45 #d3e07a', '#c9a271 #b0895a #cfd879', '#b7a24c #9d893c #cddc72'),
    vein: 1.7,
    pot: 'blue',
    own: { as: 'mottle', colors: [['#35502a', '#263c1e'], ['#455c2c', '#344821']] },
    leaves: [
      [112, 176, -30, 116, 0.8, 1.05, 0.15],
      [290, 160, 32, 122, 1.05, 0.82, -0.15],
      [202, 102, 2, 162, 1.15, 1.1, 0.05],
    ],
  },
  'alocasia-azlanii': {
    label: 'Alocasia azlanii',
    form: 'leaves',
    shape: 'shield',
    greens: greens('#4a2f3c #37212c #c98a9c', '#33433a #25322b #b9808f', '#5a3443 #442632 #d596a7'),
    vein: 2,
    pot: 'sand',
    ribbed: true,
    leaves: [
      [112, 172, -34, 126, 0.68, 0.84, 0.2],
      [292, 160, 34, 130, 0.84, 0.68, -0.2],
      [202, 92, 3, 160, 0.84, 0.78, 0.08],
      [150, 262, -46, 74, 0.7, 0.84, 0.15],
    ],
  },
  'alocasia-lauterbachiana': {
    label: 'Alocasia lauterbachiana',
    form: 'leaves',
    shape: 'strap',
    greens: greens('#24493c #183629 #8fae98', '#2d5545 #1f4133 #8fae98', '#1f4336 #143026 #8fae98'),
    vein: 1.6,
    pot: 'blue',
    ribbed: true,
    leaves: [
      [120, 96, -18, 226, 1.25, 1.25, 0.25],
      [166, 56, -6, 262, 1.25, 1.25, 0.1],
      [236, 62, 8, 258, 1.25, 1.25, -0.12],
      [284, 104, 20, 220, 1.25, 1.25, -0.28],
    ],
  },
  'alocasia-sanderiana': {
    label: 'Alocasia sanderiana',
    form: 'leaves',
    shape: 'arrow',
    greens: greens('#24493c #183629 #eef4e8', '#2d5545 #1f4133 #eef4e8', '#1f4336 #143026 #eef4e8'),
    vein: 3.6,
    pot: 'ochre',
    leaves: [
      [116, 176, -34, 136, 0.9, 1, 0.2],
      [286, 160, 32, 142, 1, 0.9, -0.2],
      [204, 108, 2, 162, 1, 0.95, 0.08],
    ],
  },
  'anthurium-crystallinum': {
    label: 'Anthurium crystallinum',
    form: 'leaves',
    shape: 'heart',
    greens: greens('#3f7a52 #2f6243 #eef6e6', '#4d8a57 #3a6f49 #f2f8ea', '#2f6b4f #235440 #e8f2e0'),
    vein: 2.9,
    pot: 'terracotta',
    leaves: [
      [108, 158, -28, 122, 0.8, 1, 0.3],
      [294, 144, 30, 126, 1, 0.78, -0.3],
      [202, 84, 4, 156, 1, 0.92, 0.12],
      [276, 246, 42, 86, 1, 0.7, -0.25],
    ],
  },
  'anthurium-hobgoblin': {
    label: 'Anthurium ‘Hobgoblin’',
    form: 'leaves',
    shape: 'cloak',
    greens: greens('#263f31 #1b2f24 #8f8468', '#2e4a3a #22382b #998e71', '#20362a #16271d #a08c70'),
    vein: 1.3,
    pot: 'terracotta',
    leaves: [
      [108, 152, -16, 134, 0.62, 0.8, -0.15],
      [292, 144, 16, 138, 0.8, 0.6, 0.15],
      [200, 104, -2, 176, 1, 1, 0.04],
    ],
  },
  'anthurium-pterodactyl': {
    label: 'Anthurium ‘Pterodactyl’',
    form: 'leaves',
    shape: 'plump',
    greens: greens('#3f7c45 #2f6537 #a5cf86', '#5a9450 #467d41 #b9dc97', '#2f6b3e #235630 #93c277'),
    vein: 2.4,
    pot: 'blue',
    leaves: [
      [122, 146, -40, 84, 0.62, 0.95, 0.2],
      [282, 92, 34, 104, 1, 0.72, -0.2],
      [196, 156, -3, 158, 1, 0.96, 0.05],
      [296, 246, 48, 62, 0.95, 0.6, -0.2],
    ],
  },
  'anthurium-clarinervium': {
    label: 'Anthurium clarinervium',
    form: 'leaves',
    shape: 'wide',
    greens: greens('#24493c #183629 #d5e8d0', '#2d5545 #1f4133 #dcecd6', '#1f4336 #143026 #d0e4cb'),
    vein: 3.2,
    pot: 'sand',
    leaves: [
      [118, 200, -30, 104, 0.85, 1, 0.15],
      [286, 188, 32, 108, 1, 0.85, -0.15],
      [202, 136, -4, 128, 1, 1, 0.05],
    ],
  },
  'anthurium-regale': {
    label: 'Anthurium regale',
    form: 'leaves',
    shape: 'wide',
    greens: greens('#4c8a50 #3a7042 #c6e0a6', '#6aa75c #518c4b #dcedb8', '#5b9a55 #457f45 #d2e8ae'),
    vein: 2.1,
    pot: 'blue',
    leaves: [
      [122, 160, -22, 152, 0.85, 1, 0.2],
      [262, 92, 14, 190, 1, 0.95, -0.12],
      [292, 258, 44, 72, 1, 0.8, -0.2],
    ],
  },
  'anthurium-forgetii': {
    label: 'Anthurium forgetii',
    form: 'leaves',
    shape: 'tear',
    greens: greens('#356b55 #285443 #dcecdc', '#427a5e #316149 #e2f0e0', '#2c5d4c #1f4839 #d5e7d6'),
    vein: 2.7,
    pot: 'ochre',
    leaves: [
      [120, 170, -26, 120, 0.85, 1, 0.2],
      [288, 160, 28, 124, 1, 0.85, -0.2],
      [204, 96, 3, 146, 1, 0.95, 0.08],
      [144, 252, -34, 76, 0.85, 1, 0.15],
    ],
  },
  'anthurium-forgetii-dark': {
    label: 'Anthurium forgetii ‘Dark Form’',
    form: 'leaves',
    shape: 'tear',
    greens: greens('#24413a #182e29 #9db8ab', '#2d4d45 #1f3832 #abc4b8', '#1d3631 #122521 #8faa9e'),
    vein: 2.2,
    pot: 'sand',
    leaves: [
      [120, 170, -26, 120, 0.85, 1, 0.2],
      [288, 160, 28, 124, 1, 0.85, -0.2],
      [204, 96, 3, 146, 1, 0.95, 0.08],
      [144, 252, -34, 76, 0.85, 1, 0.15],
    ],
  },
  'anthurium-luxurians': {
    label: 'Anthurium luxurians',
    form: 'leaves',
    shape: 'slim',
    greens: greens('#1f4a41 #153730 #6f9a88', '#285749 #1b4238 #7ca894', '#1a4038 #112f29 #66917f'),
    vein: 1.5,
    pot: 'terracotta',
    ribbed: true,
    leaves: [
      [116, 146, -24, 160, 0.85, 1, 0.25],
      [286, 132, 24, 166, 1, 0.85, -0.25],
      [202, 76, 2, 196, 1, 0.95, 0.1],
    ],
  },
  'anthurium-papillilaminum': {
    label: 'Anthurium papillilaminum',
    form: 'leaves',
    shape: 'slim',
    greens: greens('#3b4a35 #2a3828 #93a681', '#46563b #34432e #a0b18b', '#8a5238 #6f3f2a #d9a98a'),
    vein: 1.2,
    pot: 'sand',
    leaves: [
      [126, 130, -20, 164, 0.85, 1, 0.3],
      [204, 66, 4, 192, 1, 0.95, 0.12],
      [290, 196, 34, 112, 1, 0.85, -0.25],
      [104, 238, -40, 92, 0.8, 1, 0.2],
    ],
  },
  'anthurium-michelle': {
    label: 'Anthurium ‘Michelle’',
    form: 'leaves',
    shape: 'heart',
    greens: greens('#24493c #183629 #d5e8d0', '#2d5545 #1f4133 #dcecd6', '#1f4336 #143026 #d0e4cb'),
    vein: 2.6,
    pot: 'terracotta',
    leaves: [
      [108, 158, -28, 122, 0.8, 1, 0.3],
      [294, 144, 30, 126, 1, 0.78, -0.3],
      [202, 84, 4, 156, 1, 0.92, 0.12],
      [276, 246, 42, 86, 1, 0.7, -0.25],
    ],
  },
  'anthurium-besseae': {
    label: 'Anthurium besseae',
    form: 'leaves',
    shape: 'slim',
    greens: greens('#33473b #24352b #c6d6c4', '#3f5546 #2d4034 #d0decd', '#2b3e34 #1d2c24 #bccdbb'),
    vein: 3,
    pot: 'blue',
    leaves: [
      [122, 184, -26, 112, 0.85, 1, 0.2],
      [284, 172, 28, 118, 1, 0.85, -0.2],
      [202, 126, 2, 138, 1, 0.95, 0.08],
    ],
  },
  'anthurium-michelle-papillilaminum': {
    label: 'Anthurium Michelle × papillilaminum',
    form: 'leaves',
    shape: 'slim',
    greens: greens('#2f4a3b #20372b #b9cfb6', '#3a5847 #2a4336 #c6dac2', '#6a4a38 #533929 #d5b197'),
    vein: 1.9,
    pot: 'ochre',
    leaves: [
      [126, 130, -20, 164, 0.85, 1, 0.3],
      [204, 66, 4, 192, 1, 0.95, 0.12],
      [290, 196, 34, 112, 1, 0.85, -0.25],
      [104, 238, -40, 92, 0.8, 1, 0.2],
    ],
  },
  'anthurium-veitchii': {
    label: 'Anthurium veitchii',
    form: 'leaves',
    shape: 'long',
    greens: greens('#5b9a55 #457f45 #d2e8ae', '#6aa75c #518c4b #dcedb8', '#4c8a50 #3a7042 #c6e0a6'),
    vein: 1.8,
    pot: 'terracotta',
    ribbed: true,
    leaves: [
      [124, 86, -14, 238, 0.9, 1.1, 0.3],
      [280, 72, 14, 250, 1.1, 0.9, -0.28],
      [204, 40, 2, 274, 1.1, 1.05, 0.1],
    ],
  },
  'anthurium-warocqueanum': {
    label: 'Anthurium warocqueanum',
    form: 'leaves',
    shape: 'long',
    greens: greens('#3f7a52 #2f6243 #a9cfa0', '#4d8a57 #3a6f49 #b9d9a6', '#2f6b4f #235440 #9cc7a0'),
    vein: 1.7,
    pot: 'sand',
    leaves: [
      [122, 92, -16, 226, 0.85, 1, 0.3],
      [284, 82, 17, 236, 1, 0.85, -0.3],
      [204, 44, 2, 262, 1, 0.95, 0.12],
      [92, 196, -30, 150, 0.8, 1, 0.35],
    ],
  },
  'anthurium-magnificum': {
    label: 'Anthurium magnificum',
    form: 'leaves',
    shape: 'wide',
    greens: greens('#2f6243 #244e36 #cfe6c4', '#3a734c #2c5b3c #d8ecca', '#a3644a #86503a #ecc9b2'),
    vein: 2.6,
    pot: 'blue',
    leaves: [
      [116, 122, -26, 142, 0.85, 1, 0.25],
      [210, 58, 6, 176, 1, 0.95, 0.1],
      [298, 190, 36, 98, 1, 0.85, -0.2],
    ],
  },
  'anthurium-metallicum': {
    label: 'Anthurium metallicum',
    form: 'leaves',
    shape: 'tear',
    greens: greens('#4a7d6a #386554 #dfeee2', '#568a76 #427160 #e6f3e8', '#407060 #305a4c #d8e9dc'),
    vein: 2.6,
    pot: 'sand',
    leaves: [
      [112, 128, -22, 170, 0.85, 1, 0.2],
      [284, 150, 26, 150, 1, 0.85, -0.2],
      [204, 54, 2, 190, 1, 0.95, 0.08],
    ],
  },
  'anthurium-dressleri': {
    label: 'Anthurium dressleri',
    form: 'leaves',
    shape: 'tear',
    greens: greens('#2b5a3c #1e442c #8fbd8f', '#366a47 #275236 #9ccb9b', '#234c33 #183924 #83b185'),
    vein: 1.4,
    pot: 'blue',
    ribbed: true,
    leaves: [
      [118, 150, -24, 130, 0.85, 1, 0.2],
      [290, 170, 32, 116, 1, 0.85, -0.2],
      [204, 86, 3, 156, 1, 0.95, 0.08],
    ],
  },
  'anthurium-radicans': {
    label: 'Anthurium radicans',
    form: 'leaves',
    shape: 'wide',
    greens: greens('#5b9a55 #457f45 #d2e8ae', '#6aa75c #518c4b #dcedb8', '#4c8a50 #3a7042 #c6e0a6'),
    vein: 1.5,
    pot: 'terracotta',
    ribbed: true,
    leaves: [
      [124, 234, -46, 98, 0.85, 1, 0.1],
      [284, 226, 46, 102, 1, 0.85, -0.1],
      [160, 176, -16, 108, 0.95, 1, 0.05],
      [246, 172, 16, 110, 1, 0.95, -0.05],
    ],
  },
  'anthurium-vittariifolium': {
    label: 'Anthurium vittariifolium',
    form: 'leaves',
    shape: 'strap',
    greens: greens('#5b9a55 #457f45 #d2e8ae', '#6aa75c #518c4b #dcedb8', '#4c8a50 #3a7042 #c6e0a6'),
    vein: 1.1,
    pot: 'sand',
    leaves: [
      [96, 120, -26, 262, 1.3, 1.3, 0.5],
      [146, 70, -14, 300, 1.3, 1.3, 0.3],
      [204, 52, 2, 300, 1.3, 1.3, 0.08],
      [262, 74, 15, 296, 1.3, 1.3, -0.3],
      [312, 126, 28, 254, 1.3, 1.3, -0.5],
    ],
  },
  'anthurium-pallidiflorum': {
    label: 'Anthurium pallidiflorum',
    form: 'leaves',
    shape: 'strap',
    greens: greens('#4c7d62 #38634c #c2d8c4', '#58896d #437056 #cfe1cf', '#427058 #305643 #b5ccb8'),
    vein: 1.1,
    pot: 'terracotta',
    leaves: [
      [96, 120, -26, 262, 1.3, 1.3, 0.5],
      [146, 70, -14, 300, 1.3, 1.3, 0.3],
      [204, 52, 2, 300, 1.3, 1.3, 0.08],
      [262, 74, 15, 296, 1.3, 1.3, -0.3],
      [312, 126, 28, 254, 1.3, 1.3, -0.5],
    ],
  },
  aspidistra: {
    label: 'Aspidistra elatior',
    form: 'leaves',
    shape: 'blade',
    greens: greens('#3a7548 #2a5a38 #8fbd8a', '#478553 #356a42 #9dc996', '#30663f #224d30 #82b07f'),
    vein: 1,
    pot: 'terracotta',
    upright: true,
    potInFront: true,
    leaves: [
      [190, 344, -154, 226, 1, 1.1, 0.3],
      [210, 344, 155, 220, 1.1, 1, -0.3],
      [194, 344, -164, 288, 1, 1.1, 0.2],
      [206, 344, 163, 278, 1.1, 1, -0.2],
      [200, 344, -178, 322, 1.1, 1, 0.05],
      [204, 344, 170, 206, 1, 1, -0.1],
    ],
  },
  calathea: {
    label: 'Calathea',
    form: 'leaves',
    shape: 'oval',
    greens: greens('#3f7a52 #2f6243 #a9cfa0', '#4d8a57 #3a6f49 #b9d9a6', '#2f6b4f #235440 #9cc7a0'),
    vein: 1.7,
    pot: 'blue',
    upright: true,
    potInFront: true,
    leaves: [
      [176, 310, -150, 190, 0.8, 1, 0.35],
      [226, 310, 150, 190, 1, 0.8, -0.35],
      [200, 312, -178, 250, 1, 0.92, 0.08],
      [156, 322, -118, 140, 0.75, 1, 0.3],
      [244, 322, 118, 140, 1, 0.75, -0.3],
    ],
  },
  dracaena: {
    label: 'Dracaena',
    form: 'leaves',
    shape: 'sword',
    greens: greens('#4b8a4f #36703f #cfe3a8', '#5a995a #428047 #dbebb6', '#3f7a47 #2c6036 #c2d89c'),
    vein: 1.4,
    pot: 'blue',
    cane: true,
    upright: true,
    potInFront: true,
    leaves: [
      [196, 250, -128, 170, 0.8, 0.8, 0.55],
      [204, 250, 128, 170, 0.8, 0.8, -0.55],
      [196, 240, -148, 196, 0.8, 0.8, 0.4],
      [204, 240, 148, 196, 0.8, 0.8, -0.4],
      [198, 236, -166, 214, 0.8, 0.8, 0.2],
      [202, 236, 166, 214, 0.8, 0.8, -0.2],
      [200, 240, 180, 222, 0.8, 0.8, 0.03],
    ],
  },
  dypsis: {
    label: 'Dypsis lutescens',
    form: 'feather',
    shape: 'strap',
    greens: greens('#6db05c #54964a #d6ecb4', '#7bbd68 #60a254 #e0f1c2', '#5fa253 #488842 #cbe3a8'),
    vein: 0.8,
    pot: 'sand',
    length: 58,
    width: 1.05,
    fronds: [[70, 120], [132, 34], [204, 4], [276, 38], [334, 122]],
    pairs: 9,
    spread: 52,
  },
  epipremnum: {
    label: 'Epipremnum aureum',
    form: 'leaves',
    shape: 'heart',
    greens: greens('#5a9f50 #448643 #d6ecb4', '#6aad5a #519549 #e0f1c2', '#4e9149 #3a773c #cbe3a8'),
    vein: 1,
    pot: 'terracotta',
    own: { as: 'splash', colors: [['#e9dc7c', '#d6c561']] },
    leaves: [
      [128, 116, -34, 100, 0.85, 1, 0.25],
      [282, 166, 36, 104, 1, 0.8, -0.25],
      [198, 58, 8, 118, 1, 0.9, 0.1],
      [114, 238, -42, 82, 0.8, 1, 0.2],
      [268, 258, 46, 70, 1, 0.75, -0.2],
      [186, 206, -6, 84, 1, 0.95, 0.05],
    ],
  },
  'epipremnum-global-green': {
    label: 'Epipremnum ‘Global Green’',
    form: 'leaves',
    shape: 'heart',
    greens: greens('#3f8a4e #2e6f3f #cbe3a8', '#4b985a #37794a #d6ecb4', '#357c47 #266237 #bfd99c'),
    vein: 1,
    pot: 'sand',
    own: { as: 'core', colors: [['#7dbb62', '#67a452']] },
    leaves: [
      [128, 116, -34, 100, 0.85, 1, 0.25],
      [282, 166, 36, 104, 1, 0.8, -0.25],
      [198, 58, 8, 118, 1, 0.9, 0.1],
      [114, 238, -42, 82, 0.8, 1, 0.2],
      [268, 258, 46, 70, 1, 0.75, -0.2],
      [186, 206, -6, 84, 1, 0.95, 0.05],
    ],
  },
  'epipremnum-baltic-blue': {
    label: 'Epipremnum ‘Baltic Blue’',
    form: 'leaves',
    shape: 'slim',
    greens: greens('#2f6a5c #205146 #9fc4b2', '#3a7868 #295d51 #adcfbe', '#285e52 #1a473d #92b8a6'),
    vein: 1.3,
    pot: 'blue',
    holes: true,
    leaves: [
      [128, 116, -34, 100, 0.85, 1, 0.25],
      [282, 166, 36, 104, 1, 0.8, -0.25],
      [198, 58, 8, 118, 1, 0.9, 0.1],
      [114, 238, -42, 82, 0.8, 1, 0.2],
      [268, 258, 46, 70, 1, 0.75, -0.2],
      [186, 206, -6, 84, 1, 0.95, 0.05],
    ],
  },
  'epipremnum-cebu-blue': {
    label: 'Epipremnum ‘Cebu Blue’',
    form: 'leaves',
    shape: 'leafy',
    greens: greens('#7ba69a #628c81 #c9dfd5', '#89b3a7 #6e998d #d5e7de', '#6e988c #577e73 #bdd5ca'),
    vein: 1.2,
    pot: 'ochre',
    leaves: [
      [128, 116, -34, 100, 0.765, 0.9, 0.25],
      [282, 166, 36, 104, 0.9, 0.72, -0.25],
      [198, 58, 8, 118, 0.9, 0.81, 0.1],
      [114, 238, -42, 82, 0.72, 0.9, 0.2],
      [268, 258, 46, 70, 0.9, 0.675, -0.2],
      [186, 206, -6, 84, 0.9, 0.855, 0.05],
    ],
  },
  'epipremnum-manjula': {
    label: 'Epipremnum ‘Manjula’',
    form: 'leaves',
    shape: 'heart',
    greens: greens('#5f9f5a #48844a #d8ecbe', '#6eae66 #559353 #e2f2ca', '#529050 #3d763f #cce4b0'),
    vein: 1,
    pot: 'terracotta',
    own: { as: 'sector', colors: [['#f4efd6', '#e3ddbd']] },
    leaves: [
      [128, 116, -34, 100, 0.85, 1, 0.25],
      [282, 166, 36, 104, 1, 0.8, -0.25],
      [198, 58, 8, 118, 1, 0.9, 0.1],
      [114, 238, -42, 82, 0.8, 1, 0.2],
      [268, 258, 46, 70, 1, 0.75, -0.2],
      [186, 206, -6, 84, 1, 0.95, 0.05],
    ],
  },
  'epipremnum-skeleton-key': {
    label: 'Epipremnum ‘Skeleton Key’',
    form: 'leaves',
    shape: 'arrow',
    greens: greens('#4f8f72 #3b745a #bcdcc8', '#5c9d7f #458168 #c8e5d3', '#438064 #31664f #aecfbb'),
    vein: 1.4,
    pot: 'sand',
    leaves: [
      [128, 116, -34, 100, 0.85, 1, 0.25],
      [282, 166, 36, 104, 1, 0.8, -0.25],
      [198, 58, 8, 118, 1, 0.9, 0.1],
      [114, 238, -42, 82, 0.8, 1, 0.2],
      [268, 258, 46, 70, 1, 0.75, -0.2],
      [186, 206, -6, 84, 1, 0.95, 0.05],
    ],
  },
  hoya: {
    label: 'Hoya',
    form: 'trail',
    shape: 'leafy',
    greens: greens('#3f7a52 #2f6243 #a9cfa0', '#4d8a57 #3a6f49 #b9d9a6', '#2f6b4f #235440 #9cc7a0'),
    vein: 1.7,
    pot: 'terracotta',
    length: 50,
    width: 1,
    every: 36,
  },
  'hoya-lisa': {
    label: 'Hoya ‘Lisa’',
    form: 'trail',
    shape: 'leafy',
    greens: greens('#4f9a50 #3b7f42 #d6ecb4', '#5daa5a #468e49 #e0f1c2', '#438a49 #316f3b #cbe3a8'),
    vein: 1,
    pot: 'ochre',
    own: { as: 'core', colors: [['#e6d873', '#d2c258']] },
    length: 62,
    width: 1.3,
    every: 46,
  },
  'hoya-flamingo-dream': {
    label: 'Hoya ‘Flamingo Dream’',
    form: 'trail',
    shape: 'leafy',
    greens: greens('#3f7f50 #2e643d #cfe3c4', '#4c8e5b #397248 #dbecd0', '#357146 #265735 #c2d7b6'),
    vein: 0.9,
    pot: 'sand',
    own: { as: 'sector', colors: [['#f2b9bd', '#e6a2a9'], ['#f6efd8', '#e6ddc0']] },
    length: 56,
    width: 1,
    every: 42,
  },
  'hoya-kerrii': {
    label: 'Hoya kerrii',
    form: 'trail',
    shape: 'heart',
    greens: greens('#3f7a52 #2f6243 #a9cfa0', '#4d8a57 #3a6f49 #b9d9a6', '#2f6b4f #235440 #9cc7a0'),
    vein: 1,
    pot: 'ochre',
    length: 46,
    width: 1,
    every: 42,
  },
  'hoya-linearis': {
    label: 'Hoya linearis',
    form: 'trail',
    shape: 'leafy',
    greens: greens('#5f8f52 #4a7541 #a9cfa0', '#6f9e5e #57834b #b9d9a6', '#52814a #3f683a #9cc7a0'),
    vein: 0.8,
    pot: 'terracotta',
    length: 36,
    width: 0.33,
    every: 10,
    needles: true,
  },
  'hoya-polyneura': {
    label: 'Hoya polyneura',
    form: 'trail',
    shape: 'fish',
    greens: greens('#6db05c #54964a #2c5f35', '#7bbd68 #60a254 #336a3c', '#5fa253 #488842 #26552e'),
    vein: 2.2,
    pot: 'blue',
    length: 58,
    width: 0.95,
    every: 42,
  },
  'hoya-polyneura-albomarginata': {
    label: 'Hoya polyneura ‘Albomarginata’',
    form: 'trail',
    shape: 'fish',
    greens: greens('#6db05c #54964a #2c5f35', '#7bbd68 #60a254 #336a3c', '#5fa253 #488842 #26552e'),
    vein: 2.2,
    pot: 'terracotta',
    own: { as: 'edge', colors: [['#f6f1dc', '#e4dfc4']] },
    length: 58,
    width: 0.95,
    every: 42,
  },
  'hoya-polyneura-inner': {
    label: 'Hoya polyneura ‘Inner Variegated’',
    form: 'trail',
    shape: 'fish',
    greens: greens('#6db05c #54964a #2c5f35', '#7bbd68 #60a254 #336a3c', '#5fa253 #488842 #26552e'),
    vein: 2.2,
    pot: 'ochre',
    own: { as: 'core', colors: [['#f3ebae', '#e0d78f']] },
    length: 58,
    width: 0.95,
    every: 42,
  },
  monstera: {
    label: 'Monstera deliciosa',
    form: 'leaves',
    shape: 'heart',
    greens: greens('#3f7a52 #2f6243 #a9cfa0', '#4d8a57 #3a6f49 #b9d9a6', '#2f6b4f #235440 #9cc7a0'),
    vein: 1.7,
    pot: 'blue',
    split: true,
    leaves: [
      [104, 150, -40, 128, 0.85, 1, 0.15],
      [298, 136, 40, 136, 1, 0.85, -0.15],
      [204, 74, 4, 158, 1, 0.95, 0.08],
      [150, 246, -30, 82, 0.8, 1, 0.1],
    ],
  },
  'monstera-adansonii': {
    label: 'Monstera adansonii',
    form: 'leaves',
    shape: 'slim',
    greens: greens('#4d8a57 #3a6f49 #b9d9a6', '#5b9a55 #457f45 #c6e0a6', '#3f7a52 #2f6243 #a9cfa0'),
    vein: 1.8,
    pot: 'blue',
    holes: true,
    leaves: [
      [112, 150, -36, 128, 1, 1.15, 0.15],
      [292, 138, 36, 132, 1.15, 1, -0.15],
      [202, 82, 2, 150, 1.15, 1.1, 0.08],
      [136, 250, -34, 86, 0.9, 1.1, 0.1],
      [270, 248, 34, 84, 1.1, 0.9, -0.1],
    ],
  },
  'monstera-burle-marx-flame': {
    label: 'Monstera ‘Burle Marx Flame’',
    form: 'leaves',
    shape: 'flame',
    greens: greens('#3f8650 #2d6a3e #b9d9a6', '#4d955b #398049 #c6e2b2', '#357846 #255d35 #abcd98'),
    vein: 1.8,
    pot: 'terracotta',
    leaves: [
      [104, 168, -34, 150, 1, 1.1, 0.1],
      [298, 158, 34, 154, 1.1, 1, -0.1],
      [202, 74, 2, 176, 1.05, 1.05, 0.05],
    ],
  },
  'monstera-ninja': {
    label: 'Monstera ‘Ninja’',
    form: 'leaves',
    shape: 'heart',
    greens: greens('#24583f #17412d #8fbb9a', '#2d6649 #1e4d35 #9cc7a7', '#1d4b36 #123727 #82ad8d'),
    vein: 1.4,
    pot: 'ochre',
    split: true,
    leaves: [
      [104, 150, -40, 128, 0.85, 1, 0.15],
      [298, 136, 40, 136, 1, 0.85, -0.15],
      [204, 74, 4, 158, 1, 0.95, 0.08],
      [150, 246, -30, 82, 0.8, 1, 0.1],
    ],
  },
  'monstera-standleyana': {
    label: 'Monstera standleyana',
    form: 'leaves',
    shape: 'leafy',
    greens: greens('#3c8450 #2b683d #bcdcaa', '#48925c #347649 #c8e4b6', '#327646 #235b34 #afd19d'),
    vein: 1.2,
    pot: 'sand',
    leaves: [
      [112, 146, -38, 132, 0.95, 1, 0.15],
      [292, 138, 38, 136, 1, 0.95, -0.15],
      [152, 78, -16, 140, 0.95, 1, 0.1],
      [250, 72, 16, 142, 1, 0.95, -0.1],
      [204, 170, 0, 128, 1, 1, 0],
    ],
  },
  pachira: {
    label: 'Pachira aquatica',
    form: 'hand',
    shape: 'leafy',
    greens: greens('#4f9a4e #3b7f40 #cbe6b0', '#5eaa58 #478d48 #d8efbe', '#438a4a #316f3b #bfdda6'),
    vein: 1.1,
    pot: 'blue',
    length: 92,
    width: 0.8,
    fronds: [[106, 150], [204, 72], [300, 142], [158, 236], [256, 232]],
  },
  pilea: {
    label: 'Pilea',
    form: 'leaves',
    shape: 'round',
    greens: greens('#3f7a52 #2f6243 #a9cfa0', '#4d8a57 #3a6f49 #b9d9a6', '#2f6b4f #235440 #9cc7a0'),
    vein: 1.7,
    pot: 'ochre',
    leaves: [
      [112, 190, -20, 78, 0.9, 1, 0],
      [290, 186, 20, 80, 1, 0.9, 0],
      [156, 128, -10, 84, 1, 0.95, 0],
      [250, 118, 10, 88, 0.95, 1, 0],
      [204, 186, 0, 92, 1, 1, 0],
      [96, 266, -20, 62, 0.85, 1, 0],
      [306, 264, 20, 64, 1, 0.85, 0],
      [154, 258, -6, 66, 1, 0.95, 0],
      [252, 256, 6, 68, 0.95, 1, 0],
    ],
  },
  philodendron: {
    label: 'Philodendron',
    form: 'leaves',
    shape: 'heart',
    greens: greens('#3f7a52 #2f6243 #a9cfa0', '#4d8a57 #3a6f49 #b9d9a6', '#2f6b4f #235440 #9cc7a0'),
    vein: 1.7,
    pot: 'sand',
    leaves: [
      [128, 120, -34, 112, 0.85, 1, 0.25],
      [280, 170, 36, 116, 1, 0.8, -0.25],
      [196, 60, 8, 132, 1, 0.9, 0.1],
      [116, 244, -40, 86, 0.8, 1, 0.2],
      [262, 262, 46, 70, 1, 0.75, -0.2],
    ],
  },
  'philodendron-dean-mcdowell': {
    label: 'Philodendron ‘Dean McDowell’',
    form: 'leaves',
    shape: 'heart',
    greens: greens('#5b9a55 #457f45 #d2e8ae', '#6aa75c #518c4b #dcedb8', '#4c8a50 #3a7042 #c6e0a6'),
    vein: 2.2,
    pot: 'terracotta',
    leaves: [
      [104, 150, -38, 134, 0.85, 1, 0.15],
      [298, 140, 38, 138, 1, 0.85, -0.15],
      [204, 72, 3, 164, 1, 0.95, 0.08],
    ],
  },
  'philodendron-gloriosum': {
    label: 'Philodendron gloriosum',
    form: 'leaves',
    shape: 'wide',
    greens: greens('#3d7656 #2e5e44 #f0f6e8', '#4a8560 #38694b #f3f8ec', '#34694e #26523c #eaf3e2'),
    vein: 2.8,
    pot: 'ochre',
    leaves: [
      [106, 216, -44, 112, 0.85, 1, 0.1],
      [296, 206, 44, 116, 1, 0.85, -0.1],
      [202, 156, 0, 136, 1, 1, 0.04],
    ],
  },
  'philodendron-melanochrysum': {
    label: 'Philodendron melanochrysum',
    form: 'leaves',
    shape: 'slim',
    greens: greens('#2b4a3a #1e382b #b5cf9f', '#365a45 #274536 #bfd7a8', '#8d5a3c #71462e #e0b896'),
    vein: 1.7,
    pot: 'terracotta',
    leaves: [
      [122, 112, -26, 150, 0.85, 1, 0.25],
      [206, 60, 6, 176, 1, 0.95, 0.1],
      [286, 172, 34, 122, 1, 0.8, -0.25],
      [114, 244, -40, 82, 0.8, 1, 0.2],
    ],
  },
  'philodendron-micans': {
    label: 'Philodendron ‘Micans’',
    form: 'leaves',
    shape: 'heart',
    greens: greens('#4a5a3a #37452b #9fae84', '#5a6a45 #445434 #adbb92', '#7d5a42 #634533 #c9a288'),
    vein: 1.1,
    pot: 'sand',
    leaves: [
      [128, 116, -34, 100, 0.85, 1, 0.25],
      [282, 166, 36, 104, 1, 0.8, -0.25],
      [198, 58, 8, 118, 1, 0.9, 0.1],
      [114, 238, -42, 82, 0.8, 1, 0.2],
      [268, 258, 46, 70, 1, 0.75, -0.2],
      [186, 206, -6, 84, 1, 0.95, 0.05],
    ],
  },
  'philodendron-micans-halo': {
    label: 'Philodendron ‘Micans Velvet Halo’',
    form: 'leaves',
    shape: 'heart',
    greens: greens('#46573a #34432b #b8c69a', '#556745 #405034 #c5d2a8', '#3d4d33 #2c3a25 #aab88c'),
    vein: 1.1,
    pot: 'ochre',
    own: { as: 'core', colors: [['#93a672', '#7d8f60']] },
    leaves: [
      [128, 116, -34, 100, 0.85, 1, 0.25],
      [282, 166, 36, 104, 1, 0.8, -0.25],
      [198, 58, 8, 118, 1, 0.9, 0.1],
      [114, 238, -42, 82, 0.8, 1, 0.2],
      [268, 258, 46, 70, 1, 0.75, -0.2],
      [186, 206, -6, 84, 1, 0.95, 0.05],
    ],
  },
  'philodendron-martianum': {
    label: 'Philodendron martianum',
    form: 'leaves',
    shape: 'leafy',
    greens: greens('#4d9a55 #38803f #d2e9b8', '#5caa62 #438f4c #dcf0c6', '#418c4a #2f7238 #c6dfaa'),
    vein: 1.4,
    pot: 'blue',
    leaves: [
      [106, 128, -34, 150, 1.1, 1.2, 0.12],
      [296, 120, 34, 154, 1.2, 1.1, -0.12],
      [160, 58, -12, 166, 1.1, 1.2, 0.08],
      [244, 54, 12, 168, 1.2, 1.1, -0.08],
    ],
  },
  'rhaphidophora-decursiva': {
    label: 'Rhaphidophora decursiva',
    form: 'feather',
    shape: 'strap',
    greens: greens('#3f8a50 #2d6e3d #bcdcaa', '#4c985d #387b49 #c8e4b6', '#357b45 #255f34 #afd19d'),
    vein: 1,
    pot: 'terracotta',
    length: 84,
    width: 1.6,
    fronds: [[92, 112], [204, 24], [312, 104]],
    pairs: 6,
    spread: 58,
  },
  'rhaphidophora-tetrasperma': {
    label: 'Rhaphidophora tetrasperma',
    form: 'leaves',
    shape: 'tear',
    greens: greens('#4d9a52 #398040 #cbe6b0', '#5caa5c #458f4a #d7eebe', '#418b48 #2f7138 #bfdca4'),
    vein: 1.4,
    pot: 'terracotta',
    split: true,
    leaves: [
      [128, 116, -34, 100, 0.85, 1, 0.25],
      [282, 166, 36, 104, 1, 0.8, -0.25],
      [198, 58, 8, 118, 1, 0.9, 0.1],
      [114, 238, -42, 82, 0.8, 1, 0.2],
      [268, 258, 46, 70, 1, 0.75, -0.2],
      [186, 206, -6, 84, 1, 0.95, 0.05],
    ],
  },
  sansevieria: {
    label: 'Sansevieria',
    form: 'leaves',
    shape: 'sword',
    greens: greens('#3f7a52 #2f6243 #a9cfa0', '#4d8a57 #3a6f49 #b9d9a6', '#2f6b4f #235440 #9cc7a0'),
    vein: 1.7,
    pot: 'sand',
    upright: true,
    potInFront: true,
    leaves: [
      [170, 342, -170, 240, 1, 1, 0.12],
      [230, 342, 169, 226, 1, 1, -0.12],
      [186, 342, -177, 300, 1, 1, -0.05],
      [214, 342, 176, 276, 1, 1, 0.06],
      [200, 344, -179, 190, 1.1, 1.1, 0.02],
    ],
  },
  scindapsus: {
    label: 'Scindapsus treubii ‘Dark Form’',
    form: 'leaves',
    shape: 'slim',
    greens: greens('#1f3a34 #142925 #5d7b71', '#28463f #1b322d #698779', '#19302b #101f1c #527066'),
    vein: 0.9,
    pot: 'sand',
    leaves: [
      [128, 116, -34, 100, 0.85, 1, 0.25],
      [282, 166, 36, 104, 1, 0.8, -0.25],
      [198, 58, 8, 118, 1, 0.9, 0.1],
      [114, 238, -42, 82, 0.8, 1, 0.2],
      [268, 258, 46, 70, 1, 0.75, -0.2],
      [186, 206, -6, 84, 1, 0.95, 0.05],
    ],
  },
  'scindapsus-moonlight': {
    label: 'Scindapsus treubii ‘Moonlight’',
    form: 'leaves',
    shape: 'slim',
    greens: greens('#a9cdb6 #8fb59e #e6f2e8', '#b7d8c2 #9cc1aa #eff7f0', '#9bc0aa #82a792 #dcebe0'),
    vein: 1,
    pot: 'blue',
    leaves: [
      [128, 116, -34, 100, 0.85, 1, 0.25],
      [282, 166, 36, 104, 1, 0.8, -0.25],
      [198, 58, 8, 118, 1, 0.9, 0.1],
      [114, 238, -42, 82, 0.8, 1, 0.2],
      [268, 258, 46, 70, 1, 0.75, -0.2],
      [186, 206, -6, 84, 1, 0.95, 0.05],
    ],
  },
  'scindapsus-junjung-buih': {
    label: 'Scindapsus pictus ‘Junjung Buih’',
    form: 'leaves',
    shape: 'heart',
    greens: greens('#4f8a3a #3c7230 #86b066', '#5f9a42 #4a8036 #97bf74', '#437c37 #32642c #78a45d'),
    vein: 1,
    pot: 'terracotta',
    own: { as: 'lower', colors: [['#f7f0bd', '#eee5a8']] },
    leaves: [
      [174, 62, -58, 112, 1.18, 0.76, 0.15],
      [222, 112, 58, 122, 0.78, 1.18, -0.15],
      [170, 164, -44, 108, 1.18, 0.8, 0.15],
      [226, 216, 52, 122, 0.78, 1.18, -0.15],
      [168, 244, -56, 114, 1.18, 0.76, 0.15],
    ],
  },
  'scindapsus-pictus': {
    label: 'Scindapsus pictus',
    form: 'leaves',
    shape: 'heart',
    greens: greens('#a9bfa2 #8fa88a #4d6f55', '#b8cbae #9db496 #587a5f', '#9bb397 #829c80 #456650'),
    vein: 1.1,
    pot: 'terracotta',
    own: { as: 'mottle', colors: [['#3f6549', '#30523c']] },
    leaves: [
      [122, 130, -38, 104, 0.85, 1, 0.25],
      [284, 160, 38, 108, 1, 0.82, -0.25],
      [200, 78, 8, 116, 1, 0.9, 0.1],
      [118, 236, -46, 84, 0.8, 1, 0.2],
      [270, 256, 48, 74, 1, 0.78, -0.2],
      [190, 204, -6, 88, 1, 0.95, 0.05],
    ],
  },
  'scindapsus-blue-albo': {
    label: 'Scindapsus hederaceus ‘Blue Albo’',
    form: 'leaves',
    shape: 'slim',
    greens: greens('#437d4c #336540 #6a9c6c', '#4f8a54 #3e7146 #78a977', '#3a6f4b #2b583c #5f9068'),
    vein: 0.7,
    pot: 'ochre',
    // The pale half, and the silver blue between it and the green.
    own: { as: 'half', colors: [['#f6f0c0', '#ebe4ac'], ['#a9c8b8', '#94b5a5']] },
    leaves: [
      [172, 232, -40, 106, 1.2, 0.95, 0.2],
      [232, 190, 42, 116, 0.95, 1.2, -0.2],
      [168, 142, -42, 116, 1.2, 0.95, 0.2],
      [230, 98, 42, 112, 0.95, 1.2, -0.2],
      [186, 50, -34, 94, 1.15, 0.95, 0.2],
    ],
  },
  'scindapsus-unicorn': {
    label: 'Scindapsus ‘Unicorn’',
    form: 'leaves',
    shape: 'plump',
    greens: greens('#3b7549 #2b5b38 #8fb286', '#478253 #356942 #9cbd91', '#306740 #224d30 #83a77b'),
    vein: 0.8,
    pot: 'blue',
    own: { as: 'marble', colors: [['#f1edbb', '#e3dca2'], ['#f5f1d6', '#e6e1c2']] },
    // A climber: small round leaves, one over the other all the way up. Listed
    // from the soil, so each hangs over the one below it.
    leaves: [
      [176, 262, -30, 78, 1.1, 0.72, 0.1],
      [226, 238, 32, 80, 0.72, 1.1, -0.1],
      [172, 194, -32, 80, 1.1, 0.72, 0.1],
      [228, 164, 30, 78, 0.72, 1.1, -0.1],
      [174, 124, -30, 76, 1.1, 0.72, 0.1],
      [226, 94, 32, 72, 0.72, 1.1, -0.1],
      [178, 58, -34, 66, 1.1, 0.72, 0.1],
      [214, 28, 26, 54, 0.72, 1.1, -0.1],
    ],
  },
  strelitzia: {
    label: 'Strelitzia nicolai',
    form: 'leaves',
    shape: 'paddle',
    greens: greens('#4a8f66 #35744f #bcdcc4', '#579d74 #40825c #c8e5d0', '#3f8059 #2d6644 #b0d0b8'),
    vein: 1,
    pot: 'ochre',
    potInFront: true,
    leaves: [
      [104, 240, -162, 190, 0.95, 1.05, 0.192],
      [300, 232, 162, 194, 1.05, 0.95, -0.192],
      [164, 194, -162, 206, 0.95, 1.05, 0.096],
      [242, 192, 162, 206, 1.05, 0.95, -0.096],
    ],
  },
  'zamioculcas-raven': {
    label: 'Zamioculcas ‘Raven’',
    form: 'feather',
    shape: 'leafy',
    greens: greens('#2b4435 #1c3025 #5f7b69', '#355040 #243b2e #6c8a76', '#243a2d #17281e #54705f'),
    vein: 1,
    pot: 'sand',
    stem: '#66784f',
    length: 50,
    width: 0.95,
    fronds: [[68, 150], [136, 60], [214, 30], [282, 86], [338, 178]],
    pairs: 7,
    spread: 44,
  },
} satisfies Record<string, Kind>

export type KindId = keyof typeof ALL

export const KINDS: Record<KindId, Kind> = ALL

export const KIND_IDS = Object.keys(ALL) as KindId[]

export const isKind = (id: string | null | undefined): id is KindId => id != null && id in ALL

/**
 * From the words on the label to a drawing. The first match wins, so a
 * cultivar stands before its species and a species before its genus.
 */
const RULES: ReadonlyArray<readonly [RegExp, KindId]> = [
  [/green unicorn/, 'alocasia-green-unicorn'],
  [/maharani/, 'alocasia-maharani'],
  [/silver dragon/, 'alocasia-silver-dragon'],
  [/dragon scale|baginda/, 'alocasia-dragon-scale'],
  [/cucullata/, 'alocasia-cucullata'],
  [/stingray/, 'alocasia-stingray'],
  [/alocasia melo/, 'alocasia-melo'],
  [/black velvet pink|pink black velvet/, 'alocasia-black-velvet-pink'],
  [/alocasia.*ninja/, 'alocasia-ninja'],
  [/black velvet|reginula/, 'alocasia-black-velvet'],
  [/sinuata/, 'alocasia-sinuata'],
  [/suhirmaniana/, 'alocasia-suhirmaniana'],
  [/golden latte/, 'alocasia-golden-latte'],
  [/azlanii/, 'alocasia-azlanii'],
  [/cuprea/, 'alocasia-cuprea'],
  [/lauterbachiana/, 'alocasia-lauterbachiana'],
  [/sanderiana|polly|amazonica/, 'alocasia-sanderiana'],
  [/alocasia|colocasia|caladium|syngonium/, 'alocasia'],

  [/michelle.*papillilaminum/, 'anthurium-michelle-papillilaminum'],
  [/besseae/, 'anthurium-besseae'],
  [/michelle/, 'anthurium-michelle'],
  [/forgetii.*dark/, 'anthurium-forgetii-dark'],
  [/forgetii/, 'anthurium-forgetii'],
  [/pallidiflorum/, 'anthurium-pallidiflorum'],
  [/vittari/, 'anthurium-vittariifolium'],
  [/clarinervium/, 'anthurium-clarinervium'],
  [/regale/, 'anthurium-regale'],
  [/luxurians/, 'anthurium-luxurians'],
  [/papillilaminum/, 'anthurium-papillilaminum'],
  [/veitchii/, 'anthurium-veitchii'],
  [/warocqueanum/, 'anthurium-warocqueanum'],
  [/magnificum/, 'anthurium-magnificum'],
  [/metallicum/, 'anthurium-metallicum'],
  [/dressleri/, 'anthurium-dressleri'],
  [/radicans/, 'anthurium-radicans'],
  [/hobgoblin/, 'anthurium-hobgoblin'],
  [/pterodactyl/, 'anthurium-pterodactyl'],
  [/anthurium/, 'anthurium-crystallinum'],

  [/global green/, 'epipremnum-global-green'],
  [/baltic/, 'epipremnum-baltic-blue'],
  [/cebu/, 'epipremnum-cebu-blue'],
  [/manjula|n'?joy|marble queen/, 'epipremnum-manjula'],
  [/skeleton/, 'epipremnum-skeleton-key'],
  [/epipremnum/, 'epipremnum'],

  [/albomarginata/, 'hoya-polyneura-albomarginata'],
  [/polyneura.*inner/, 'hoya-polyneura-inner'],
  [/polyneura/, 'hoya-polyneura'],
  [/hoya.*lisa/, 'hoya-lisa'],
  [/flamingo|hoya.*tricolor/, 'hoya-flamingo-dream'],
  [/kerrii/, 'hoya-kerrii'],
  [/linearis/, 'hoya-linearis'],
  [/hoya|dischidia/, 'hoya'],

  [/burle marx|flame/, 'monstera-burle-marx-flame'],
  [/monstera.*ninja/, 'monstera-ninja'],
  [/adansonii|obliqua/, 'monstera-adansonii'],
  [/standleyana/, 'monstera-standleyana'],
  [/monstera/, 'monstera'],

  [/dean mc/, 'philodendron-dean-mcdowell'],
  [/gloriosum/, 'philodendron-gloriosum'],
  [/melanochrysum/, 'philodendron-melanochrysum'],
  [/halo/, 'philodendron-micans-halo'],
  [/micans/, 'philodendron-micans'],
  [/martianum/, 'philodendron-martianum'],
  [/philodendron|thaumatophyllum/, 'philodendron'],

  [/decursiva/, 'rhaphidophora-decursiva'],
  [/rhaphidophora/, 'rhaphidophora-tetrasperma'],
  [/ghost|moonlight/, 'scindapsus-moonlight'],
  [/scindapsus.*blue albo/, 'scindapsus-blue-albo'],
  [/scindapsus.*unicorn/, 'scindapsus-unicorn'],
  [/scindapsus.*buih/, 'scindapsus-junjung-buih'],
  [/scindapsus.*pictus/, 'scindapsus-pictus'],
  [/scindapsus/, 'scindapsus'],

  [/aglaonema|dieffenbachia|spathiphyllum/, 'aglaonema'],
  [/calathea|goeppertia|maranta|ctenanthe|stromanthe/, 'calathea'],
  [/sansevieria|dracaena (trifasciata|masoniana|cylindrica|angolensis)/, 'sansevieria'],
  [/aspidistra/, 'aspidistra'],
  [/dracaena|cordyline|yucca|beaucarnea|chlorophytum/, 'dracaena'],
  [/zamioculcas.*raven/, 'zamioculcas-raven'],
  [/dypsis|chamaedorea|howea|zamioculcas|areca|chrysalidocarpus/, 'dypsis'],
  [/pachira|schefflera/, 'pachira'],
  [/pilea|peperomia/, 'pilea'],
  [/strelitzia|musa|heliconia/, 'strelitzia'],
]

/** A plant nobody has drawn yet: leaves, a pot, and nothing it claims to be. */
const PLAIN: KindId = 'monstera-standleyana'

export type Named = {
  genus: string
  species: string
  cross: string
  cultivar: string
}

export function kindOf(plant: Named): KindId {
  const words = [plant.genus, plant.species, plant.cross, plant.cultivar].join(' ').toLowerCase()
  return RULES.find(([pattern]) => pattern.test(words))?.[1] ?? PLAIN
}

const CREAM = ['#f5eec9', '#e4dcae'] as const
const WHITE = ['#f8f5e8', '#e8e6d4'] as const
const GOLD = ['#f2da66', '#dfc248'] as const
const PALE = ['#c2e3c8', '#a8d0b1'] as const
const PINK = ['#f3b3bb', '#e59ca6'] as const

/** By the word in the variegation field. */
const VARIEGATED: Record<string, Pattern> = {
  albo: { as: 'sector', colors: [WHITE] },
  aurea: { as: 'sector', colors: [GOLD] },
  mint: { as: 'sector', colors: [PALE] },
  tricolor: { as: 'sector', colors: [PINK, WHITE, PALE] },
  variegata: { as: 'sector', colors: [CREAM] },
  splash: { as: 'splash', colors: [CREAM] },
}

/** Cultivars that are a variegation under a name of their own. */
const NAMED: ReadonlyArray<readonly [RegExp, Pattern]> = [
  [/thai constellation/, { as: 'splash', colors: [CREAM] }],
  [/goldrush/, { as: 'sector', colors: [GOLD] }],
  [/white monster|white knight|white wizard/, { as: 'white', colors: [WHITE] }],
  [/pink princess/, { as: 'sector', colors: [PINK] }],
]

/** Every pattern a record has, over the one its kind always carries. */
export function patternsOf(plant: { cultivar: string; variegation: string }): Pattern[] {
  const cultivar = plant.cultivar.toLowerCase()
  const named = NAMED.find(([pattern]) => pattern.test(cultivar))?.[1]
  const word = plant.variegation.trim().toLowerCase()
  // A word the app has no colours for is still variegated.
  const field = word ? (VARIEGATED[word] ?? VARIEGATED['variegata']!) : undefined
  return field ? [field] : named ? [named] : []
}
