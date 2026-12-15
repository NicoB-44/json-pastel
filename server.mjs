import http from "node:http";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const host = "127.0.0.1";
const files = new Map([
  ["/", ["index.html", "text/html; charset=utf-8"]],
  ["/index.html", ["index.html", "text/html; charset=utf-8"]],
  ["/fr/", ["fr/index.html", "text/html; charset=utf-8"]],
  ["/fr/index.html", ["fr/index.html", "text/html; charset=utf-8"]],
  ["/fr/about.html", ["fr/about.html", "text/html; charset=utf-8"]],
  ["/sitemap.xml", ["sitemap.xml", "application/xml; charset=utf-8"]],
  ["/robots.txt", ["robots.txt", "text/plain; charset=utf-8"]],
  ["/social.png", ["social.png", "image/png"]],
  ["/social.fr.png", ["social.fr.png", "image/png"]],
  ["/styles.css", ["styles.css", "text/css; charset=utf-8"]],
  ["/mode-icons.css", ["mode-icons.css", "text/css; charset=utf-8"]],
  ["/graphic.css", ["graphic.css", "text/css; charset=utf-8"]],
  ["/graphic-export.mjs", ["graphic-export.mjs", "text/javascript; charset=utf-8"]],
  ["/app.mjs", ["app.mjs", "text/javascript; charset=utf-8"]],
  ["/scrollbars.mjs", ["scrollbars.mjs", "text/javascript; charset=utf-8"]],
  ["/graphic.mjs", ["graphic.mjs", "text/javascript; charset=utf-8"]],
  ["/language.mjs", ["language.mjs", "text/javascript; charset=utf-8"]],
  ["/engine.mjs", ["engine.mjs", "text/javascript; charset=utf-8"]],
  ["/surfaces.mjs", ["surfaces.mjs", "text/javascript; charset=utf-8"]],
  ["/fold-motion.mjs", ["fold-motion.mjs", "text/javascript; charset=utf-8"]],
  ["/color-picker.mjs", ["color-picker.mjs", "text/javascript; charset=utf-8"]],
  ["/breadcrumb.mjs", ["breadcrumb.mjs", "text/javascript; charset=utf-8"]],
  ["/config.mjs", ["config.mjs", "text/javascript; charset=utf-8"]],
  ["/config-storage.mjs", ["config-storage.mjs", "text/javascript; charset=utf-8"]],
  ["/accent.mjs", ["accent.mjs", "text/javascript; charset=utf-8"]],
  ["/example.fr.mjs", ["example.fr.mjs", "text/javascript; charset=utf-8"]],
  ["/example.mjs", ["example.mjs", "text/javascript; charset=utf-8"]],
  ["/file-input.mjs", ["file-input.mjs", "text/javascript; charset=utf-8"]],
  ["/png-export.mjs", ["png-export.mjs", "text/javascript; charset=utf-8"]],
  ["/about.html", ["about.html", "text/html; charset=utf-8"]],
  ["/about.mjs", ["about.mjs", "text/javascript; charset=utf-8"]],
  ["/contact.mjs", ["contact.mjs", "text/javascript; charset=utf-8"]],
  ["/analytics.mjs", ["analytics.mjs", "text/javascript; charset=utf-8"]],
  ["/LICENSE", ["LICENSE", "text/plain; charset=utf-8"]],
  ["/docs/images/json-pastel.fr.png", ["docs/images/json-pastel.fr.png", "image/png"]],
  ["/docs/images/json-pastel.png", ["docs/images/json-pastel.png", "image/png"]],
]);
// Reuse a server only if it serves the current module set. An older process may
// share this checkout while still rejecting modules added since it started.
const previewId = createHash("sha256").update(root).update(JSON.stringify([...files.keys()])).digest("hex");
export function createPreviewServer() {
  return http.createServer(async (request, response) => {
    if (request.method !== "GET" && request.method !== "HEAD") {
      response.writeHead(405, { Allow: "GET, HEAD" });
      response.end("Method not allowed");
      return;
    }
    let url;
    try { url = new URL(request.url, "http://localhost"); }
    catch {
      response.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
      response.end("Bad request");
      return;
    }
    if (url.pathname === "/fr") {
      response.writeHead(301, { Location: "/fr/" + url.search });
      response.end();
      return;
    }
    const file = files.get(url.pathname);
    if (!file) {
      response.writeHead(404);
      response.end("Not found");
      return;
    }
    try {
      const content = await readFile(path.join(root, file[0]));
      response.writeHead(200, {
        "X-JSON-Pastel-Preview": previewId,
        "Content-Type": file[1],
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
      });
      response.end(request.method === "HEAD" ? undefined : content);
    } catch (error) {
      console.error("Could not serve file:", error);
      response.writeHead(500);
      response.end("Internal server error");
    }
  });
}

async function servesThisProject(url) {
  try {
    const response = await fetch(url, { method: "HEAD", redirect: "error", signal: AbortSignal.timeout(1000) });
    return response.ok && response.headers.get("x-json-pastel-preview") === previewId;
  } catch {
    return false;
  }
}

export async function startPreview(port = 4173, attempts = 10) {
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error("PORT must be an integer between 0 and 65535.");
  }
  for (let offset = 0; offset < attempts && port + offset <= 65535; offset++) {
    const candidate = port + offset;
    const server = createPreviewServer();
    try {
      server.listen(candidate, host);
      await once(server, "listening");
    } catch (error) {
      if (error.code !== "EADDRINUSE" && error.code !== "EACCES") throw error;
      const url = `http://${host}:${candidate}/`;
      if (await servesThisProject(url)) return { url, server: null };
      continue;
    }
    const url = `http://${host}:${server.address().port}/`;
    if (await servesThisProject(url)) return { url, server };
    server.close();
    throw new Error(`The preview did not respond at ${url}`);
  }
  throw new Error(`No available preview port between ${port} and ${Math.min(port + attempts - 1, 65535)}.`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const open = process.argv.includes("--open");
    const { url: address, server } = await startPreview(Number(process.env.PORT || 4173), process.env.PORT ? 1 : 10);
    console.log(`JSON pastel: ${address}`);
    if (server) console.log("Ctrl+C to stop the preview.");
    if (open && process.platform === "win32") {
      const browser = spawn("explorer.exe", [address], { windowsHide: true, stdio: "ignore" });
      browser.on("error", () => console.error(`Open ${address} in your browser.`));
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
