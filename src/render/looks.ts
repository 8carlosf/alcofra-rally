/** Every surface has a role; the palette says what colour each role is. */
const ROLES = {
  tarmac: '#b9b2a6', fresh: '#7d8088', line: '#fffbe8',
  grass: '#8dbb3f', dry: '#d6bb7c', earth: '#b98c5e', litter: '#a58a4e', heath: '#a3a04c', field: '#c9b14e', rock: '#a9a3a6',
  bark: '#6b4a3d', pale: '#cbb9a0', cork: '#b4532f', eucalyptus: '#7fa878', pine: '#4f8a4a', oak: '#8cc044', olive: '#9aae78', bush: '#7fa63c', bracken: '#b5b246', heather: '#8f8a4c', woods: '#6f9a52', vine: '#79b03a',
  granite: '#b7ada0', plaster: '#f3e3c3', white: '#faf6ea', peach: '#ecb98c', lime: '#a9c873', brick: '#c9774f', roof: '#e0683a', slate: '#6d7480', metal: '#d3d9dc', wood: '#9a6b45', dark: '#2a2f38', accent: '#e0493a', green: '#2f7d5b', glass: '#5f93a8', blue: '#2b6fb5', gold: '#b98a42', glow: '#ff1408',
} as const
export type Role = keyof typeof ROLES
export const COLOURS: Record<Role, string> = ROLES

/** Light and air: sky top and bottom, sun tint, shadow tint, outlines, sun disc. */
export const AIR = { cTop: '#4a9bdc', cLow: '#b4e0ea', cSun: '#fff0d0', cShade: '#7f93c8', cInk: '#2a3440', cLight: '#fff0b8' }
