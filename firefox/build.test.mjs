import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { viewerAssets } from "../viewer-assets.mjs";
import { buildFirefox, viewerPage } from "./build.mjs";

const root = new URL("../", import.meta.url);
const source = await readFile(new URL("index.html", root), "utf8");

test("Firefox uses the shared page with a local entry point and locked full screen", () => {
  const page = viewerPage(source);
  assert.match(page, /connect-src 'none'/);
  assert.match(page, /id="json-input"/);
  assert.match(page, /id="settings"/);
  assert.match(page, /src="\.\/receiver\.mjs"/);
  assert.doesNotMatch(page, /id="workspace-fullscreen"|analytics\.mjs|site\.mjs|contact\.mjs|cloudflareinsights/);
  assert.match(source, /id="workspace-fullscreen"/);
  assert.throws(() => viewerPage(source.replace("<!-- site-only -->", "")), /boundary/);
  assert.throws(() => viewerPage(source + "<!-- viewer:styles -->"), /boundary/);
});

test("Firefox ships the site's viewer modules and styles byte for byte", async t => {
  const destination = await mkdtemp(join(tmpdir(), "json-pastel-build-"));
  t.after(() => rm(destination, { recursive: true, force: true }));
  await buildFirefox(destination);
  const assets = (await readdir(new URL("viewer/", root)))
    .filter(file => /\.(mjs|css)$/.test(file) && !file.endsWith(".test.mjs"))
    .map(file => "viewer/" + file);
  assert.deepEqual([...viewerAssets].sort(), assets.sort());
  for (const asset of assets) {
    const packaged = await readFile(join(destination, asset));
    assert.ok(packaged.equals(await readFile(new URL(asset, root))), asset);
  }
  const files = await readdir(destination);
  for (const name of ["site.mjs", "analytics.mjs", "contact.mjs", "tests", "server.mjs", "build.mjs"]) {
    assert.ok(!files.includes(name), name);
  }
  const manifest = JSON.parse(await readFile(join(destination, "manifest.json")));
  assert.equal(manifest.action.default_icon, "icon.svg");
  assert.equal(manifest.icons[48], "favicon.svg");
  assert.deepEqual(await readFile(join(destination, manifest.icons[48])), await readFile(new URL("favicon.svg", root)));
  const [page] = manifest.web_accessible_resources[0].resources;
  assert.equal(await readFile(join(destination, page), "utf8"), viewerPage(source));
  for (const file of [...manifest.background.scripts, manifest.action.default_popup, manifest.options_ui.page]) {
    assert.ok(files.includes(file), file);
  }
});
