/** How a car bangs through its exhaust when fuel goes off in there. */
export interface Fuel {
  /** How likely that is when the gas is let go after hard driving, and when it changes up under gas. */
  lift: number; shift: number
  /** How loud the bangs are, and how long the flames are in metres. */
  loud: number; flame?: number
}

/**
 * Fuel that did not burn in the engine goes off in the hot exhaust: a bang when the driver lets go of the gas, with a few
 * pops after it, or a single one when it changes up. That takes an exhaust that got hot from gas at high revs, and always
 * the same situation: only whether it bangs then, and how often, is luck. The hotter it is, the more pops.
 */
export class Pops {
  /** Times the usual chance. */
  often = 1
  private hot = 0; private gas = 0; private gear = 0; private due = 0; private left = 0
  constructor(private fuel: Fuel | undefined, private red: number, private random = Math.random) {}

  /** Call every frame. Gives how strong a bang starts now, from 0 (none) to 1. */
  update(dt: number, gas: number, revs: number, gear: number) {
    const { fuel, random } = this, up = gear > this.gear && gas > 0.5, lifted = gas < 0.2 && this.gas >= 0.2
    this.gear = gear; this.gas = gas
    this.hot += (gas * Math.min(Math.max((revs / this.red - 0.35) / 0.4, 0), 1) - this.hot) * Math.min(1, dt / (gas < 0.2 ? 1.1 : 0.5))
    if (!fuel) return 0
    if (this.hot > 0.5 && (lifted || up) && random() < this.often * (lifted ? fuel.lift : fuel.shift)) {
      // It takes a moment to run down the pipe.
      this.due = 0.07; this.left = lifted ? Math.floor(4 * this.hot * random()) : 0
      // That used up the fuel, so it takes some gas before the next one.
      this.hot *= 0.5
      return 0
    }
    if (this.due <= 0 || (this.due -= dt) > 0) return 0
    if (this.left > 0 && gas < 0.2) { this.left--; this.due = 0.08 + 0.35 * random() }
    return 0.4 + 0.6 * random()
  }
}
