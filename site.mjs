import { startViewer } from "./viewer/app.mjs";
import { createConfigStorage, resolveConfigLink } from "./viewer/config-storage.mjs";
import { setupContact } from "./contact.mjs";

setupContact();
const storage = createConfigStorage();
const viewer = startViewer({ storage, siteUrl: new URL(location.pathname, location.origin) });

function openConfigLink() {
  viewer.openConfiguration(resolveConfigLink(new URL(location.href), storage));
}

openConfigLink();
window.addEventListener("hashchange", openConfigLink);
storage.watchPalette(palette => {
  // A shared configuration takes precedence over local preferences.
  const fragment = new URLSearchParams(location.hash.slice(1));
  if (!fragment.has("cfg") && !fragment.has("config")) viewer.syncPalette(palette);
});
