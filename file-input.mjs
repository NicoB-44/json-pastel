import { MAX_LENGTH } from "./engine.mjs";

// UTF-8 needs at most three bytes per UTF-16 code unit. The decoded text is
// checked too, so ASCII files cannot bypass the character limit.
export const MAX_FILE_BYTES = MAX_LENGTH * 3;

export function createFileLoader({ onLoad, onError }) {
  let revision = 0;
  return {
    cancel() { revision++; },
    async load(file) {
      const request = ++revision;
      try {
        if (file.size > MAX_FILE_BYTES) {
          throw new Error("Ce fichier est trop volumineux. La limite est de 1 000 000 de caractères (3 Mo maximum en UTF-8).");
        }
        const text = await file.text();
        if (request !== revision) return;
        if (text.length > MAX_LENGTH) throw new Error("Le JSON dépasse la limite de 1 000 000 de caractères.");
        onLoad(text);
      } catch (error) {
        // A later drop, edit or clear supersedes both the result and its errors.
        if (request === revision) onError(error);
      }
    },
  };
}
