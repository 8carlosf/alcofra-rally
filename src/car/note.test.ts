import { expect, it } from 'vitest'
import { CARS } from './cars'
import { note, RATE } from './note'

/** How strong one pitch is in a sound. */
const pitch = (wave: Float32Array, hz: number) => { let a = 0, b = 0; wave.forEach((v, i) => { const w = 2 * Math.PI * hz * i / RATE; a += v * Math.cos(w); b += v * Math.sin(w) }); return Math.hypot(a, b) / wave.length }

it.each(CARS.map(car => [car.name, car.voice] as const))('the %s fires twice a turn, and its loops have no click', (_, voice) => {
  for (const rpm of [850, 3000, 6000]) for (const gas of [0, 1]) {
    const { loop, rpm: exact } = note(voice, rpm, gas), turn = exact / 60, fires = [2, 4].map(order => pitch(loop, order * turn))
    expect(Math.abs(exact - rpm)).toBeLessThan(1)
    // Louder than the notes of single cylinders and of one turn.
    for (const order of [0.5, 1, 1.5, 2.5, 3]) expect(Math.max(...fires), `${rpm} ${gas} ${order}`).toBeGreaterThan(1.5 * pitch(loop, order * turn))
    const steps = loop.slice(1).map((v, i) => Math.abs(v - loop[i]))
    expect(Math.abs(loop[0] - loop[loop.length - 1])).toBeLessThanOrEqual(steps.reduce((a, b) => Math.max(a, b), 0))
    expect(loop.every(v => Math.abs(v) < 1)).toBe(true)
  }
})
