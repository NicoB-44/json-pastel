import test from "node:test";
import assert from "node:assert/strict";
import { scrollLayout } from "./scrollbars.mjs";

const frame = { clientWidth: 800, clientHeight: 400 };
const viewport = { ...frame, scrollWidth: 800, scrollHeight: 400, scrollLeft: 0, scrollTop: 0 };

test("tracks appear only on overflowing axes, including after both gutters become unnecessary", () => {
  const empty = { vertical: null, horizontal: null, above: false, below: false };
  assert.deepEqual(scrollLayout(viewport, frame), empty);
  assert.deepEqual(scrollLayout({ ...viewport, clientWidth: 784, clientHeight: 384 }, frame), empty);
  const wide = scrollLayout({ ...viewport, scrollWidth: 1600, scrollLeft: 400 }, frame);
  assert.equal(wide.vertical, null);
  assert.equal(wide.horizontal.size, 400);
  assert.equal(wide.horizontal.start, 200);
  const tall = scrollLayout({ ...viewport, scrollHeight: 800 }, frame);
  assert.equal(tall.horizontal, null);
  assert.equal(tall.vertical.size, 200);
  assert.equal(tall.above, false);
  assert.equal(tall.below, true);
});

test("both thumbs stay within the reduced viewport and reach the ends on large documents", () => {
  const content = { clientWidth: 784, clientHeight: 384, scrollWidth: 50000, scrollHeight: 90000 };
  const start = scrollLayout({ ...content, scrollTop: -10, scrollLeft: 0 }, frame);
  assert.equal(start.vertical.start, 0);
  assert.equal(start.horizontal.start, 0);
  const end = scrollLayout({ ...content, scrollTop: 90000, scrollLeft: 50000 - 784 }, frame);
  assert.equal(end.vertical.size, 40);
  assert.equal(end.horizontal.size, 40);
  assert.equal(end.vertical.start + end.vertical.size, content.clientHeight);
  assert.equal(end.horizontal.start + end.horizontal.size, content.clientWidth);
  assert.equal(end.above, true);
  assert.equal(end.below, false);
});

test("even one pixel of overflow leaves room to drag", () => {
  const { vertical } = scrollLayout({ ...viewport, scrollHeight: 401, scrollTop: 1 }, frame);
  assert.ok(vertical.travel > 0);
  assert.equal(vertical.start, vertical.travel);
});
