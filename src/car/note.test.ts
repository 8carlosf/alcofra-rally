import { expect, it } from 'vitest'
import { CARS } from './cars'
import { note, RATE, V8 } from './note'

/** How strong one pitch is in a sound. */
const pitch = (wave: Float32Array, hz: number) => { let a = 0, b = 0; wave.forEach((v, i) => { const w = 2 * Math.PI * hz * i / RATE; a += v * Math.cos(w); b += v * Math.sin(w) }); return Math.hypot(a, b) / wave.length }

it.each(CARS.map(car => [car.name, car.voice] as const))('the %s fires as often as it should, and its loops have no click', (_, voice) => {
  for (const rpm of [850, 3000, 6000]) for (const gas of [0, 1]) {
    const { loop, rpm: exact } = note(voice, rpm, gas), turn = exact / 60, often = voice.pipes.length / 2, fires = [often, 2 * often].map(order => pitch(loop, order * turn))
    expect(Math.abs(exact - rpm)).toBeLessThan(1)
    // Louder than the notes of single cylinders and of one turn. The burble of the V8 lies in between, see below, and so does the growl of the two sides of a six.
    for (const order of { 2: [0.5, 1, 1.5, 2.5, 3], 3: [0.5, 1, 2, 2.5, 4], 4: [0.5, 3], 6: [0.5, 1, 1.5, 2] }[often]!) expect(Math.max(...fires), `${rpm} ${gas} ${order}`).toBeGreaterThan(1.5 * pitch(loop, order * turn))
    const steps = loop.slice(1).map((v, i) => Math.abs(v - loop[i]))
    expect(Math.abs(loop[0] - loop[loop.length - 1])).toBeLessThanOrEqual(steps.reduce((a, b) => Math.max(a, b), 0))
    expect(loop.every(v => Math.abs(v) < 1)).toBe(true)
  }
})

it('only the turbo whistles, and only under gas', () => {
  const { voice } = CARS.find(car => car.voice.turbo)!
  const whistle = (turbo: number, gas: number) => { const { loop, rpm } = note({ ...voice, turbo }, 4000, gas); return pitch(loop, 28.5 * rpm / 60) }
  expect(whistle(voice.turbo!, 1)).toBeGreaterThan(3 * whistle(0, 1))
  expect(whistle(voice.turbo!, 0)).toBe(whistle(0, 0))
})

it('the V8 beats unevenly in each pipe, and that makes it burble', () => {
  // How long each pipe waits between two of its cylinders, in eighths of a cycle.
  const waits = [0, 1].map(pipe => { const at = V8.flatMap((p, k) => p === pipe ? [k] : []); return at.map((k, i) => (at[(i + 1) % 4] - k + 8) % 8) })
  expect(waits).toEqual([[3, 2, 1, 2], [1, 2, 3, 2]])
  // Some of the notes at odd halves of a turn, against an engine whose pipes take turns.
  const { voice } = CARS.find(car => car.voice.pipes === V8)!
  for (const rpm of [850, 2400, 4900]) {
    const [burble, even] = [V8, [0, 1, 0, 1, 0, 1, 0, 1]].map(pipes => { const { loop, rpm: exact } = note({ ...voice, pipes }, rpm, 1); return Math.hypot(...[1.5, 2.5, 5.5, 6.5, 9.5].map(order => pitch(loop, order * exact / 60))) })
    expect(burble, `${rpm}`).toBeGreaterThan(1.5 * even)
  }
})
