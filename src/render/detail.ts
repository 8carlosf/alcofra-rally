/** Longest frame, in seconds, that still counts as 60 a second. */
const LONG = 0.018

/** Picks the share of the full resolution to draw at. It drops only below 60 frames a second, and comes back when it can. */
export class Detail {
  share = 1
  private slow = 0
  private calm = 0
  /** Seconds without trouble before trying more again. Doubles with every drop, so it does not go back and forth. */
  private patience = 5
  private pace = 0
  private before = 0

  /** Takes the time since the last frame. Returns whether the share changed. */
  next(dt: number) {
    // Long gaps are a hidden tab.
    if (dt > 0.2) return false
    const was = this.share, late = dt > LONG
    this.pace += (dt - this.pace) * 0.05
    this.calm = late ? 0 : this.calm + dt
    this.slow = this.slow < 0 ? this.slow + dt : Math.max(0, this.slow + (late ? dt : -dt))
    if (this.slow > 1.5) {
      this.slow = 0
      // Fewer pixels did not help, so something else holds it back: give them back, and leave it for a minute.
      if (was < 1 && this.pace > this.before * 0.93) { this.share = 1; this.slow = -60 }
      else if (was > 0.5) { this.share -= 0.17; this.before = this.pace; this.patience *= 2 }
    } else if (this.calm > this.patience && was < 1) { this.share = Math.min(was + 0.17, 1); this.calm = 0 }
    return this.share !== was
  }
}
