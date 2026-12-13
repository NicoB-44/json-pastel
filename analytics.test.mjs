import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const source = await readFile(new URL("./analytics.mjs", import.meta.url), "utf8");
const hostname = (await readFile(new URL("./CNAME", import.meta.url), "utf8")).trim();

test("analytics never accesses the document on previews, local files or other hosted copies", () => {
  for (const address of [
    "http://127.0.0.1:4173/", "http://localhost:4173/about.html",
    "file:///C:/json-pastel/index.html", "https://example.com/json-pastel/",
    "https://nicob-44.github.io/json-pastel/", "https://nicob-44.github.io/json-pastel/about.html",
    "https://jsonpastel.com/", "https://www.jsonpastel.net/", "https://jsonpastel.net.example.com/",
    "http://jsonpastel.net/", "https://jsonpastel.net:8443/", "https://jsonpastel.net/copy/index.html",
  ]) {
    vm.runInNewContext(source, { location: new URL(address) });
  }
});

test("both public pages load the supplied beacon without passing settings or document content", () => {
  for (const page of ["", "index.html", "about.html", "fr/", "fr/index.html", "fr/about.html"]) {
    const scripts = [];
    const location = new URL(`https://${hostname}/${page}?lang=fr&view=c#cfg=private-settings`);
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
