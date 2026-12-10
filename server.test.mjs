import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { once } from "node:events";
import { createPreviewServer } from "./server.mjs";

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
    for (const asset of ["/", "/about.html", "/about.mjs", "/language.mjs", "/example.mjs", "/example.fr.mjs", "/file-input.mjs", "/png-export.mjs", "/accent.mjs", "/LICENSE"]) {
      assert.equal((await request(asset)).status, 200, asset);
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
