import test from "node:test";
import assert from "node:assert/strict";
import { resolveLanguage } from "./language.mjs";

test("French browser locales default to French without making the choice explicit", () => {
  for (const locale of ["fr", "fr-FR", "fr-CA", "FR-be"]) {
    assert.deepEqual(resolveLanguage(null, null, locale), { language: "fr", explicit: false });
  }
});

test("English, other and missing browser languages default to English", () => {
  for (const locale of ["en", "en-US", "es", "de-CH", "frp", "", undefined]) {
    assert.deepEqual(resolveLanguage(null, null, locale), { language: "en", explicit: false });
  }
});

test("valid URL and saved choices take precedence over browser defaults, in that order", () => {
  assert.deepEqual(resolveLanguage("en", "fr", "fr-FR"), { language: "en", explicit: true });
  assert.deepEqual(resolveLanguage(null, "en", "fr-CA"), { language: "en", explicit: true });
  assert.deepEqual(resolveLanguage("de", "fr", "en-US"), { language: "fr", explicit: true });
  assert.deepEqual(resolveLanguage("de", "invalid", "fr"), { language: "fr", explicit: false });
});
