import type { Controls } from './car/drive'

/** How far a stick and a trigger move before they count, as they never rest at exactly nothing. */
const STICK = 0.12, TRIGGER = 0.05
/** Over 1, small movements of the stick steer finely. */
const FINE = 1.5

/** What pressing a button does, as the key that does the same. Numbers are those of the standard gamepad. */
export const BUTTONS: Record<'menu' | 'drive' | 'watch' | 'help', Record<number, string>> = {
  menu: { 0: 'Enter', 1: 'Escape', 3: 't', 8: '?', 9: 'Enter', 12: 'ArrowUp', 13: 'ArrowDown', 14: 'ArrowLeft', 15: 'ArrowRight' },
  drive: { 3: 'r', 4: 'q', 5: 'e', 8: '?', 9: 'Escape', 12: 'l' },
  watch: { 0: ' ', 1: 'Escape', 8: '?', 9: 'Escape', 14: 'ArrowLeft', 15: 'ArrowRight' },
  help: { 0: 'Escape', 1: 'Escape', 8: 'Escape', 9: 'Escape' },
}

const past = (value: number, dead: number) => Math.sign(value) * Math.max(Math.abs(value) - dead, 0) / (1 - dead)

/** The driving on a standard gamepad, and how far the right stick is pushed to the right and down. */
export function readPad({ axes, buttons }: Pick<Gamepad, 'axes' | 'buttons'>): Required<Controls> & { look: [number, number] } {
  const steer = past(axes[0], STICK)
  return {
    gas: past(buttons[7].value, TRIGGER), brake: past(buttons[6].value, TRIGGER),
    steer: -Math.sign(steer) * Math.abs(steer) ** FINE,
    handbrake: buttons[0].pressed, clutch: buttons[2].pressed, nitro: buttons[1].pressed,
    look: [past(axes[2], STICK), past(axes[3], STICK)],
  }
}
