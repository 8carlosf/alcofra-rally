/** Every surface has a role; the palette says what colour each role is. */
const ROLES = {
  tarmac: '#b9b2a6', fresh: '#7d8088', sett: '#a9a59d', line: '#fffbe8',
  grass: '#8dbb3f', dry: '#d6bb7c', earth: '#b98c5e', litter: '#a58a4e', heath: '#a3a04c', field: '#c9b14e', rock: '#a9a3a6',
  bark: '#6b4a3d', pale: '#cbb9a0', cork: '#b4532f', eucalyptus: '#7fa878', pine: '#4f8a4a', oak: '#8cc044', olive: '#9aae78', bush: '#7fa63c', bracken: '#b5b246', heather: '#8f8a4c', woods: '#6f9a52', water: '#6d9fa6', tile: '#7f92cf', vine: '#79b03a',
  granite: '#b7ada0', plaster: '#f3e3c3', white: '#faf6ea', peach: '#ecb98c', lime: '#a9c873', brick: '#c9774f', roof: '#e0683a', slate: '#6d7480', metal: '#d3d9dc', wood: '#9a6b45', dark: '#2a2f38', accent: '#e0493a', green: '#2f7d5b', glass: '#5f93a8', blue: '#2b6fb5', yellow: '#e3b83a', azure: '#1273de', red: '#d3222a', orange: '#ee7420', verde: '#94cf2c', silver: '#c3c9d1', pepper: '#86867f', gold: '#b98a42', glow: '#ff1408', flame: '#ff8a1e', jet: '#2a6bff', lamp: '#fffbe8',
} as const
export type Role = keyof typeof ROLES
export const COLOURS: Record<Role, string> = ROLES
/** What each kind of ground looks like. The order matches KINDS in tools/bake.py. */
export const TONES: Role[] = ['grass', 'dry', 'earth', 'litter', 'heath', 'field', 'rock', 'vine', 'woods', 'sett']

/**
 * Light and air at each time of day. At night the sun is the moon. `sun` is how high the light comes from, `disc` how high it
 * is drawn, and `beam` how strong headlights look. Colours: sky top and bottom, sun tint, shadow tint, outlines, sun disc,
 * and what everything but the sky and lit lamps is multiplied by.
 */
export const TIMES = {
  day: { sun: 0.72, disc: 0.24, beam: 0, air: { cTop: '#4a9bdc', cLow: '#b4e0ea', cSun: '#fff0d0', cShade: '#7f93c8', cInk: '#2a3440', cLight: '#fff0b8', cDim: '#ffffff' } },
  dusk: { sun: 0.34, disc: 0.1, beam: 0.6, air: { cTop: '#3d4a8c', cLow: '#f0a07c', cSun: '#ffb070', cShade: '#6a62b0', cInk: '#251f3a', cLight: '#ffd890', cDim: '#c4a8b4' } },
  night: { sun: 0.72, disc: 0.3, beam: 1, air: { cTop: '#0b1230', cLow: '#26345c', cSun: '#dfe8ff', cShade: '#6a7cc0', cInk: '#060a16', cLight: '#e4e9f5', cDim: '#4a5a8c' } },
}
export type Time = keyof typeof TIMES

/** What shines by itself, in any light. */
export const LIT: Role[] = ['glow', 'lamp', 'flame', 'jet']

/** What gets the lines and shade of leaves. For the blue flame that is no lines. */
export const LEAVES: Role[] = ['eucalyptus', 'pine', 'oak', 'olive', 'bush', 'heather', 'bracken', 'vine', 'dry', 'jet']
