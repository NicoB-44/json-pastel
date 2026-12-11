import test from "node:test";
import assert from "node:assert/strict";
import { freshConfig } from "./config.mjs";
import { createConfigStorage } from "./config-storage.mjs";

function memoryStorage() {
  const entries = new Map();
  return { entries, getItem: key => entries.get(key) ?? null, setItem: (key, value) => entries.set(key, value) };
}

test("preferences survive a new session, including disabled settings and the share-link mode", () => {
  const storage = memoryStorage();
  const config = { ...freshConfig(), paletteMode: "hybrid", themeMode: "light", fontSize: 17,
    saturationEnabled: false, saturationStart: 35, sourceHidden: true, collapsed: [["0.0", true]] };
  createConfigStorage(() => storage).write(config, false);
  assert.deepEqual(createConfigStorage(() => storage).read(), { config, linkFullscreen: false });
  assert.equal(storage.entries.size, 1);
  assert.deepEqual(Object.keys(JSON.parse([...storage.entries.values()][0])), ["version", "code", "linkFullscreen"]);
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
  const preferences = createConfigStorage(() => ({ setItem() { writes++; } }));
  preferences.write(freshConfig(), true);
  preferences.write(freshConfig(), true);
  assert.equal(writes, 1);
  preferences.write(freshConfig(), false);
  assert.equal(writes, 2);
});
