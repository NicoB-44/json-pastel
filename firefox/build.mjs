import { copyFile, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { viewerAssets } from "../viewer-assets.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const output = join(root, "dist", "firefox");

// Keep the site's static markup authoritative. Only the surrounding page
// and the ability to leave full screen differ between hosts.
function splitOnce(text, marker) {
  const parts = text.split(marker);
  if (parts.length !== 2) throw new Error("Missing or repeated HTML boundary " + marker);
  return parts;
}

export function viewerPage(html) {
  const [, stylesAndPage] = splitOnce(html, "<!-- viewer:styles -->");
  const [styles, page] = splitOnce(stylesAndPage, "<!-- /viewer:styles -->");
  const [, body] = splitOnce(page, "<body>");
  const [before, controls] = splitOnce(body, "<!-- site-only -->");
  const [, after] = splitOnce(controls, "<!-- /site-only -->");
  return `<!doctype html>
<html lang="en" data-theme="dark">
  <head>
    <meta charset="UTF-8">
    <meta http-equiv="Content-Security-Policy" content="default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="color-scheme" content="dark light">
    <title>JSON Pastel</title>
    ${styles.trim()}
    <script type="module" src="./receiver.mjs"></script>
  </head>
  <body>${before}${after}`;
}

export async function buildFirefox(destination = output) {
  const html = viewerPage(await readFile(join(root, "index.html"), "utf8"));
  const extension = join(root, "firefox", "extension");
  await mkdir(join(destination, "viewer"), { recursive: true });
  for (const file of await readdir(extension, { withFileTypes: true })) {
    if (file.isFile()) await copyFile(join(extension, file.name), join(destination, file.name));
  }
  for (const locale of await readdir(join(extension, "_locales"))) {
    const folder = join("_locales", locale);
    await mkdir(join(destination, folder), { recursive: true });
    await copyFile(join(extension, folder, "messages.json"), join(destination, folder, "messages.json"));
  }
  for (const file of ["LICENSE", "favicon.svg", ...viewerAssets]) {
    await copyFile(join(root, file), join(destination, file));
  }
  await writeFile(join(destination, "index.html"), html);
  return destination;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log(await buildFirefox());
}
