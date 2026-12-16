import test from "node:test";
import assert from "node:assert/strict";
import { viewerAssets } from "./viewer-assets.mjs";
import http from "node:http";
import { once } from "node:events";
import { createPreviewServer, previewRange, startPreview } from "./server.mjs";

test("only release branches get 4170, even when Git is unavailable", () => {
  assert.deepEqual(previewRange("release/1.1.0"), { port: 4170, attempts: 1 });
  for (const branch of ["feature/sort", "fix/release/typo", "main", ""]) {
    assert.deepEqual(previewRange(branch), { port: 4171, attempts: 9 });
    assert.throws(() => previewRange(branch, "4170"), /reserved/);
  }
  assert.throws(() => previewRange("release/1.1.0", "4179"), /reserved/);
  assert.deepEqual(previewRange("feature/sort", "4174"), { port: 4174, attempts: 1 });
  assert.deepEqual(previewRange("release/1.1.0", "4180"), { port: 4180, attempts: 1 });
  assert.deepEqual(previewRange("", "0"), { port: 0, attempts: 1 });
});

test("a running preview keeps its URL when a lower port becomes free", async (t) => {
  const { url, server } = await startPreview(0);
  t.after(() => server.close());
  const port = server.address().port;
  const result = await startPreview(port - 1, 2);
  t.after(() => result.server?.close());
  assert.deepEqual(result, { url, server: null });
});

test("the launcher returns a verified loopback URL and reuses the same project", async (t) => {
  const { url, server } = await startPreview(0);
  t.after(() => server.close());
  assert.equal(url, `http://127.0.0.1:${server.address().port}/`);
  const response = await fetch(url);
  assert.match(await response.text(), /id="json-input"/);
  assert.deepEqual(await startPreview(server.address().port), { url, server: null });
});

test("the launcher skips an unrelated server without following its redirects", async (t) => {
  let followed = false;
  const other = http.createServer((request, response) => {
    if (request.url !== "/") followed = true;
    response.writeHead(302, { Location: "/other" });
    response.end();
  });
  other.listen(0, "127.0.0.1");
  await once(other, "listening");
  t.after(() => other.close());
  const { port } = other.address();
  await assert.rejects(startPreview(port, 1), /No available preview port/);
  if (port === 65535) return;
  const { url, server } = await startPreview(port);
  t.after(() => server?.close());
  assert.notEqual(Number(new URL(url).port), port);
  assert.equal(followed, false);
  const response = await fetch(new URL("site.mjs", url), { method: "HEAD" });
  assert.equal(response.status, 200);
});

test("an invalid port fails before starting a preview", async () => {
  for (const port of [NaN, -1, 1.5, 65536]) await assert.rejects(startPreview(port), /PORT/);
});

test("the preview server serves only public assets and survives malformed requests", async () => {
  const server = createPreviewServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const request = (path, method = "GET") => new Promise((resolve, reject) => {
    const req = http.request({ hostname: "127.0.0.1", port: server.address().port, path, method }, response => {
      let body = "";
      response.setEncoding("utf8");
      response.on("data", chunk => { body += chunk; });
      response.on("end", () => resolve({ status: response.statusCode, headers: response.headers, body }));
    });
    req.on("error", reject);
    req.end();
  });
  try {
    for (const asset of ["/", "/about.html", "/about.mjs", "/about.css", "/json-widget.mjs", ...viewerAssets.map(file => "/" + file), "/LICENSE"]) {
      assert.equal((await request(asset)).status, 200, asset);
    }
    for (const dir of ["/", "/fr/"]) {
      const home = (await request(dir)).body;
      const link = home.match(/id="about-link" href="([^"]+)"/)[1];
      const path = new URL(link, "http://localhost" + dir).pathname;
      assert.equal(path, dir + "about.html");
      const about = (await request(path)).body;
      assert.match(about, /id="read"[^>]*aria-controls="reading"/);
      assert.deepEqual([...about.matchAll(/name="widget-mode" value="([^"]+)"/g)].map(match => match[1]), ["graphic", "colored", "raw"]);
    }
    const analytics = await request("/analytics.mjs");
    const french = await request("/fr?view=r");
    assert.equal(french.status, 301);
    assert.equal(french.headers.location, "/fr/?view=r");
    for (const path of ["/fr/", "/fr/index.html", "/fr/about.html"]) {
      assert.match((await request(path)).body, /<html lang="fr"/);
    }
    for (const [path, type] of [["/sitemap.xml", "application/xml"], ["/robots.txt", "text/plain"],
      ["/favicon.svg", "image/svg+xml"], ["/social.png", "image/png"], ["/social.fr.png", "image/png"]]) {
      const { headers, status } = await request(path, "HEAD");
      assert.equal(status, 200);
      assert.ok(headers["content-type"].startsWith(type));
    }
    assert.equal((await request("/build-seo.mjs")).status, 404);
    for (const file of ["/viewer/app.test.mjs", "/viewer/engine.test.mjs", "/firefox/extension/manifest.json"]) {
      assert.equal((await request(file)).status, 404);
    }
    assert.equal(analytics.status, 200);
    assert.match(analytics.headers["content-type"], /text\/javascript/);
    assert.match((await request("/viewer/graphic.css")).headers["content-type"], /text\/css/);
    for (const asset of ["/viewer/graphic.mjs", "/contact.mjs"]) {
      const module = await request(asset);
      assert.equal(module.status, 200, asset);
      assert.match(module.headers["content-type"], /text\/javascript/);
    }
    const head = await request("/", "HEAD");
    assert.equal(head.status, 200);
    assert.equal(head.body, "");
    assert.equal(head.headers["x-content-type-options"], "nosniff");
    assert.match(head.headers["content-security-policy"], /connect-src 'none'/);
    for (const forbidden of ["/.git/config", "/.env", "/engine.test.mjs", "/../package.json", "/%2e%2e/package.json"]) {
      assert.equal((await request(forbidden)).status, 404, forbidden);
    }
    assert.equal((await request("/", "POST")).status, 405);
    assert.equal((await request("//[")).status, 400);
    assert.equal((await request("/")).status, 200, "the process still serves requests after invalid URL input");
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
});
