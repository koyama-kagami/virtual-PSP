import { MathUtils } from 'three';

// Both halves are authored in the closed position. Translate equally about
// the device origin so a hand-held Go stays centred as the screen slides.
export function createGoSlide(chassis, panel, travel, keybed) {
  let amount = 1, open = true, dragging = false;
  function place(value) {
    amount = MathUtils.clamp(value, 0, 1);
    panel.position.y = amount * travel / 2;
    chassis.position.y = -panel.position.y;
    // No drawing or picking the control deck beneath a seated screen.
    if (keybed) keybed.visible = amount > 0;
  }
  place(1);
  return {
    get isOpen() { return open; },
    get amount() { return amount; },
    get isAnimating() { return !dragging && amount !== Number(open); },
    get dragging() { return dragging; },
    setOpen(value, immediate = false) {
      dragging = false;
      open = Boolean(value);
      if (immediate) place(Number(open));
    },
    dragTo(fraction) {
      dragging = true;
      place(fraction);
    },
    release(cancelled = false, immediate = false) {
      if (!dragging) return;
      // The detent snaps to the other end after a short deliberate stroke.
      const next = open ? amount > .72 : amount >= .28;
      this.setOpen(cancelled ? open : next, immediate);
    },
    update(dt, reducedMotion = false) {
      if (!this.isAnimating) return;
      const goal = Number(open);
      const next = MathUtils.damp(amount, goal, 17, MathUtils.clamp(dt, 0, .1));
      place(reducedMotion || Math.abs(next - goal) < .0002 ? goal : next);
    },
  };
}
