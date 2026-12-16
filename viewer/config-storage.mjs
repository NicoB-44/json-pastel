import { encodeConfig, decodeConfig, freshConfig } from "./config.mjs";

const storageKey = "json-pastel-config-v1";

export function createConfigStorage(getStorage = () => globalThis.localStorage) {
  return {
    read() {
      try {
        const saved = JSON.parse(getStorage().getItem(storageKey));
        if (saved?.version !== 1 || typeof saved.linkFullscreen !== "boolean") return null;
        return { config: decodeConfig(saved.code), linkFullscreen: saved.linkFullscreen };
      } catch { return null; /* Storage can be unavailable or contain invalid data. */ }
    },
    writePalette(palette) {
      // About can stay open while another tab edits unrelated preferences.
      const saved = this.read();
      this.write({ ...(saved?.config ?? freshConfig()), palette }, saved?.linkFullscreen ?? true);
    },
    watchPalette(callback, target = window) {
      const sync = () => {
        const saved = this.read();
        if (saved) callback(saved.config.palette);
      };
      target.addEventListener("storage", event => {
        if (event.key === storageKey) sync();
      });
      target.addEventListener("pageshow", event => {
        if (event.persisted) sync();
      });
    },
    write(config, linkFullscreen) {
      try {
        const value = JSON.stringify({ version: 1, code: encodeConfig(config), linkFullscreen });
        const storage = getStorage();
        if (storage.getItem(storageKey) !== value) storage.setItem(storageKey, value);
      } catch { /* Settings and sharing still work when storage is unavailable or full. */ }
    },
  };
}

// Pasted links are data only. Never navigate or import view, language or fullscreen.
export function configInputCode(value) {
  const whitespace = /[\s\u200B\u2060]+/gu;
  const text = value.replace(whitespace, "").replace(/^["'`“‘«<]|["'`”’»>]$/gu, "");
  const match = /#cfg=([^&#?]*)/i.exec(text) ?? /(?:^|[?&])cfg=([^&#?]*)/i.exec(text);
  if (!match) return text;
  return new URLSearchParams("cfg=" + match[1]).get("cfg").replace(whitespace, "");
}

// Only missing configuration falls back to local preferences. A shared default
// is explicit, and a damaged link must never inherit part of a local theme.
export function resolveConfigLink(url, storage) {
  const fragment = new URLSearchParams(url.hash.slice(1));
  const token = fragment.get("cfg") ?? fragment.get("config");
  const saved = token === null ? storage.read() : null;
  let config = saved?.config ?? freshConfig();
  let invalid = false;
  const legacyText = fragment.has("config") && !fragment.has("cfg") && fragment.get("view") === "text";
  if (token !== null) {
    try { config = decodeConfig(token, { legacyText }); }
    catch { invalid = true; }
  }
  const query = url.searchParams;
  const view = query.get("view") ?? (legacyText && !invalid ? config.hierarchicalColors ? "c" : "r" : "g");
  config.hierarchicalColors = view !== "r";
  const fs = query.get("fs") ?? query.get("fullscreen");
  const fullscreen = fs === "1";
  const linkFullscreen = token === null && fs === null ? saved?.linkFullscreen ?? true : fullscreen;
  return { config, invalid, graphic: view !== "r" && view !== "c", fullscreen, linkFullscreen };
}

export function configurationUrl(url, code, graphic, colored, fullscreen) {
  if (fullscreen) url.searchParams.set("fs", "1");
  if (!graphic) url.searchParams.set("view", colored ? "c" : "r");
  url.hash = "cfg=" + code;
  return url.href;
}
