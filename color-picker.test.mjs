import test from "node:test";
import assert from "node:assert/strict";
import { hexToHsv, hsvToHex } from "./color-picker.mjs";

test("color picker preserves exact RGB colors through HSV, including grays and primary boundaries", () => {
  for (const r of [0, 1, 16, 64, 128, 200, 254, 255]) {
    for (const g of [0, 1, 16, 64, 128, 200, 254, 255]) {
      for (const b of [0, 1, 16, 64, 128, 200, 254, 255]) {
        const hex = "#" + [r, g, b].map(value => value.toString(16).padStart(2, "0")).join("").toUpperCase();
        assert.equal(hsvToHex(hexToHsv(hex)), hex);
      }
    }
  }
  assert.equal(hsvToHex(hexToHsv("#abc")), "#AABBCC");
});

test("color picker wraps the hue endpoint and reaches white and black without invalid channels", () => {
  assert.equal(hsvToHex({ h: 360, s: 1, v: 1 }), "#FF0000");
  for (const h of [0, 60, 120, 180, 240, 300, 360]) {
    assert.equal(hsvToHex({ h, s: 0, v: 1 }), "#FFFFFF");
    assert.equal(hsvToHex({ h, s: 1, v: 0 }), "#000000");
  }
});
