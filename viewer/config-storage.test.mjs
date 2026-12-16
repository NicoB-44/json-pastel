import test from "node:test";
import assert from "node:assert/strict";
import { freshConfig, encodeConfig, decodeConfig } from "./config.mjs";
import { createConfigStorage, resolveConfigLink, configurationUrl, configInputCode } from "./config-storage.mjs";

test("settings input extracts only cfg and tolerates whitespace without changing case", () => {
  const config = { ...freshConfig(), fontSize: 17, palette: ["#07AA21"] };
  const code = encodeConfig(config);
  const wrapped = code.slice(0, 3) + " \t\r\n\u200b\u00a0" + code.slice(3);
  for (const input of [
    wrapped, " cfg = " + wrapped, "#CFG=" + wrapped, "jsonpastel.net/fr/#cfg=" + code,
    "« " + wrapped + " »", '"https://jsonpastel.net/?cfg=A#cfg=' + code + '"',
    "https://jsonpastel.net/?view=r&fs=1&lang=en#cfg=" + code + "&view=text",
    "http://www.jsonpastel.com/#cfg=" + encodeURIComponent(wrapped),
    "//jsonpastel.net/fr/?cfg=" + code + "&fs=1",
  ]) {
    const extracted = configInputCode("\t " + input + " \n");
    assert.equal(extracted, code);
    assert.deepEqual(decodeConfig(extracted), config);
  }
});

test("invalid settings input never falls back to default settings", () => {
  for (const input of ["", "  ", "#cfg=", "cfg=*", "https://jsonpastel.net/?view=r", "#othercfg=A", "#cfg=A!"]) {
    assert.throws(() => decodeConfig(configInputCode(input)));
  }
});

function memoryStorage() {
  const entries = new Map();
  return { entries, getItem: key => entries.get(key) ?? null, setItem: (key, value) => entries.set(key, value) };
}

test("preferences survive a new session, including disabled settings and the share-link mode", () => {
  const storage = memoryStorage();
  const config = { ...freshConfig(), paletteMode: "hybrid", themeMode: "light", fontSize: 17,
    saturationEnabled: false, saturationStart: 35, sourceHidden: true, collapsed: [["0.0", true]] };
  createConfigStorage(() => storage).write(config, false);
  assert.deepEqual(createConfigStorage(() => storage).read(), { config: { ...config, sourceHidden: false, collapsed: [] }, linkFullscreen: false });
  assert.equal(storage.entries.size, 1);
  assert.deepEqual(Object.keys(JSON.parse([...storage.entries.values()][0])), ["version", "code", "linkFullscreen"]);
});

test("About changes only the palette, keeping the latest settings from other tabs", () => {
  const storage = memoryStorage();
  const about = createConfigStorage(() => storage);
  const editor = createConfigStorage(() => storage);
  const palette = ["#AA8833", "#88BB77"];
  about.writePalette(palette);
  assert.deepEqual(editor.read(), { config: { ...freshConfig(), palette }, linkFullscreen: true });
  const changed = { ...freshConfig(), fontSize: 17, themeMode: "light", paletteMode: "hybrid" };
  editor.write(changed, false);
  about.writePalette(palette);
  assert.deepEqual(editor.read(), { config: { ...changed, palette }, linkFullscreen: false });
});

test("palette updates read current storage across tabs and on history restoration", () => {
  const storage = memoryStorage();
  const preferences = createConfigStorage(() => storage);
  const target = new EventTarget();
  const received = [];
  preferences.watchPalette(palette => received.push(palette), target);
  preferences.writePalette(["#008888"]);
  const [key] = storage.entries.keys();
  target.dispatchEvent(Object.assign(new Event("storage"), { key: "json-pastel-language" }));
  target.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: false }));
  assert.deepEqual(received, []);
  target.dispatchEvent(Object.assign(new Event("storage"), { key }));
  preferences.writePalette(["#AA4477"]);
  target.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true }));
  assert.deepEqual(received, [["#008888"], ["#AA4477"]]);
});

test("reset defaults replace saved preferences", () => {
  const storage = memoryStorage();
  const preferences = createConfigStorage(() => storage);
  preferences.write({ ...freshConfig(), themeMode: "light" }, false);
  preferences.write(freshConfig(), true);
  assert.deepEqual(createConfigStorage(() => storage).read(), { config: freshConfig(), linkFullscreen: true });
});

test("missing, corrupted or unsupported preferences fall back safely", () => {
  for (const raw of [null, "broken JSON", "null", "{}", '{"version":2}',
    '{"version":1,"code":"JP14.broken","linkFullscreen":true}',
    '{"version":1,"code":false,"linkFullscreen":true}']) {
    assert.equal(createConfigStorage(() => ({ getItem: () => raw })).read(), null);
  }
});

test("blocked storage and full quotas do not prevent use; failed writes can be retried", () => {
  const blocked = createConfigStorage(() => { throw new Error("SecurityError"); });
  assert.equal(blocked.read(), null);
  assert.doesNotThrow(() => blocked.write(freshConfig(), true));
  const storage = memoryStorage();
  let full = true;
  const preferences = createConfigStorage(() => ({
    getItem: storage.getItem,
    setItem(key, value) {
      if (full) throw new Error("QuotaExceededError");
      storage.setItem(key, value);
    },
  }));
  preferences.write(freshConfig(), true);
  assert.equal(preferences.read(), null);
  full = false;
  preferences.write(freshConfig(), true);
  assert.deepEqual(preferences.read(), { config: freshConfig(), linkFullscreen: true });
});

test("repeated renders do not rewrite unchanged preferences", () => {
  let writes = 0;
  let value;
  const preferences = createConfigStorage(() => ({ getItem: () => value, setItem(key, next) { writes++; value = next; } }));
  preferences.write(freshConfig(), true);
  preferences.write(freshConfig(), true);
  assert.equal(writes, 1);
  preferences.write(freshConfig(), false);
  assert.equal(writes, 2);
});

test("links keep language, full screen and view independent of the preference code", () => {
  const base = "https://example.test/json-pastel/";
  for (const [graphic, colored, view] of [[true, true, ""], [false, true, "&view=c"], [false, false, "&view=r"]]) {
    const code = encodeConfig({ ...freshConfig(), hierarchicalColors: colored });
    const href = configurationUrl(new URL(base + "?lang=fr"), code, graphic, colored, true);
    assert.equal(href, base + "?lang=fr&fs=1" + view + "#cfg=" + code);
    const result = resolveConfigLink(new URL(href), null);
    assert.equal(result.invalid, false);
    assert.equal(result.graphic, graphic);
    assert.equal(result.config.hierarchicalColors, colored);
    assert.equal(result.fullscreen, true);
  }
  assert.equal(configurationUrl(new URL(base), "A", true, true, false), base + "#cfg=A");
});

test("shared and malformed links bypass storage, local preferences survive both", () => {
  const storage = memoryStorage();
  const preferences = createConfigStorage(() => storage);
  const local = { ...freshConfig(), fontSize: 18, themeMode: "light" };
  preferences.write(local, false);
  const open = suffix => resolveConfigLink(new URL("https://example.test/" + suffix), preferences);
  assert.deepEqual(open("#cfg=A").config, decodeConfig("A"));
  for (const code of ["", "AA", "JP11.gAB", "ZZZ"]) {
    const result = open("?fs=1&view=r#cfg=" + code);
    assert.ok(result.invalid && result.fullscreen && !result.graphic);
    assert.deepEqual(result.config, { ...freshConfig(), hierarchicalColors: false });
  }
  assert.deepEqual(open("").config, local);
  assert.deepEqual(open("?view=c").config, local);
  assert.equal(open("?view=c").graphic, false);
  assert.equal(open("").linkFullscreen, false);
  assert.equal(open("").graphic, true);
});

test("legacy links use the old text flag only with an explicit text view", () => {
  const open = suffix => resolveConfigLink(new URL("https://example.test/?fullscreen=1#config=" + suffix), null);
  const raw = open("JP11.gQAv7LQvA.00000000&view=text");
  assert.ok(raw.fullscreen && !raw.invalid && !raw.graphic && !raw.config.hierarchicalColors);
  assert.equal(open("JP11.gABf2WheA&view=text").config.hierarchicalColors, true);
  assert.ok(open("JP11.gQAv7LQvA.ba6ac79d").graphic);
  assert.deepEqual(open("JP11.gABf2WheQACAAgAAg.17b4bfc6").config, decodeConfig("A"));
});
