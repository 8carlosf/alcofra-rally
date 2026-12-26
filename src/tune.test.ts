import { expect, it } from 'vitest'
import { STYLES } from './car/drive'
import { CAMERAS, readTune, SLIDERS, START, writeTune } from './tune'

it('keeps what was changed, and ignores what makes no sense', () => {
  expect(readTune(null)).toEqual(START)
  for (const odd of ['{"grip":', 'null', '3', '{"grip":"much","pops":null,"other":2}']) expect(readTune(odd)).toEqual(START)
  const tune = { ...START, pops: 0.3 }
  expect(writeTune(tune)).toBe('{"pops":0.3}')
  expect(readTune(writeTune(tune))).toEqual(tune)
})

it('every style and camera fits on the sliders', () => {
  const sliders = { ...SLIDERS.Handling, ...SLIDERS['Camera and looks'] }
  for (const [name, values] of Object.entries({ ...STYLES, ...CAMERAS })) for (const [key, value] of Object.entries(values)) {
    const [, , least, most] = sliders[key as keyof typeof sliders]
    expect(value, `${name} ${key}`).toBeGreaterThanOrEqual(least)
    expect(value, `${name} ${key}`).toBeLessThanOrEqual(most)
  }
})
