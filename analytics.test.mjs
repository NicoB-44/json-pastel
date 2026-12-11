import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const source = await readFile(new URL("./analytics.mjs", import.meta.url), "utf8");

test("analytics never accesses the document on previews, local files or other hosted copies", () => {
  for (const address of [
    "http://127.0.0.1:4173/", "http://localhost:4173/about.html",
    "file:///C:/json-pastel/index.html", "https://example.com/json-pastel/",
    "https://nicob-44.github.io/another-project/", "https://nicob-44.github.io/json-pastel-copy/",
    "https://nicob-44.github.io.example.com/json-pastel/", "http://nicob-44.github.io/json-pastel/",
  ]) {
    vm.runInNewContext(source, { location: new URL(address) });
  }
});

test("both public pages load the supplied beacon without passing settings or document content", () => {
  for (const page of ["", "index.html", "about.html"]) {
    const scripts = [];
    const location = new URL(`https://nicob-44.github.io/json-pastel/${page}?lang=fr#config=private-settings`);
    vm.runInNewContext(source, {
      location,
      document: {
        createElement(tag) { assert.equal(tag, "script"); return { dataset: {} }; },
        head: { append(script) { scripts.push(script); } },
      },
    });
    assert.equal(scripts.length, 1);
    assert.equal(scripts[0].type, "module");
    assert.equal(scripts[0].src, "https://static.cloudflareinsights.com/beacon.min.js");
    assert.deepEqual(JSON.parse(scripts[0].dataset.cfBeacon), { token: "573105a046a442dd8e78a5d75681a946" });
  }
});
