import { encodeConfig, decodeConfig } from "./config.mjs";

const storageKey = "json-pastel-config-v1";

export function createConfigStorage(getStorage = () => globalThis.localStorage) {
  let lastSaved;
  return {
    read() {
      try {
        const saved = JSON.parse(getStorage().getItem(storageKey));
        if (saved?.version !== 1 || typeof saved.linkFullscreen !== "boolean") return null;
        return { config: decodeConfig(saved.code), linkFullscreen: saved.linkFullscreen };
      } catch { return null; /* Storage can be unavailable or contain invalid data. */ }
    },
    write(config, linkFullscreen) {
      try {
        const value = JSON.stringify({ version: 1, code: encodeConfig(config), linkFullscreen });
        if (value !== lastSaved) {
          getStorage().setItem(storageKey, value);
          lastSaved = value;
        }
      } catch { /* Settings and sharing still work when storage is unavailable or full. */ }
    },
  };
}
