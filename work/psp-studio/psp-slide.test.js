import test from 'node:test';
import assert from 'node:assert/strict';
import { Group } from 'three';
import { createGoSlide } from './psp-slide.js';

test('the Go panel has 35 mm of relative travel and stays centred', () => {
  const deck = new Group(), panel = new Group();
  const slide = createGoSlide(deck, panel, 3.5);
  assert.equal(panel.position.y - deck.position.y, 3.5);
  slide.setOpen(false);
  for (let i = 0; i < 100; i++) {
    const previous = slide.amount;
    slide.update(.016);
    assert.ok(slide.amount <= previous && slide.amount >= 0);
    assert.equal(panel.position.y + deck.position.y, 0);
  }
  assert.equal(slide.amount, 0);
  assert.equal(slide.isAnimating, false);
  slide.setOpen(true);
  slide.update(.001, true);
  assert.equal(slide.amount, 1);
});

test('drag clamps to the stops, cancels safely and snaps on release', () => {
  const slide = createGoSlide(new Group(), new Group(), 3.5);
  slide.dragTo(-5);
  assert.equal(slide.amount, 0);
  slide.update(.1);
  assert.equal(slide.amount, 0);
  slide.release(true, true);
  assert.equal(slide.amount, 1);
  slide.dragTo(.88);
  slide.release(false, true);
  assert.equal(slide.amount, 1);
  slide.dragTo(.52);
  slide.release(false, true);
  assert.equal(slide.amount, 0);
  slide.dragTo(4);
  assert.equal(slide.amount, 1);
  slide.release(false);
  assert.equal(slide.isOpen, true);
  assert.equal(slide.dragging, false);
});
