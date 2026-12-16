import http from "node:http";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { execFileSync, spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { viewerAssets } from "./viewer-assets.mjs";

const root = path.dirname(fileURLToPath(import.meta.url));
const host = "127.0.0.1";
const files = new Map([
  ["/", ["index.html", "text/html; charset=utf-8"]],
  ["/index.html", ["index.html", "text/html; charset=utf-8"]],
  ["/fr/", ["fr/index.html", "text/html; charset=utf-8"]],
  ["/fr/index.html", ["fr/index.html", "text/html; charset=utf-8"]],
  ["/fr/about.html", ["fr/about.html", "text/html; charset=utf-8"]],
  ["/sitemap.xml", ["sitemap.xml", "application/xml; charset=utf-8"]],
  ["/favicon.svg", ["favicon.svg", "image/svg+xml"]],
  ["/robots.txt", ["robots.txt", "text/plain; charset=utf-8"]],
  ["/social.png", ["social.png", "image/png"]],
  ["/social.fr.png", ["social.fr.png", "image/png"]],
  ["/site.mjs", ["site.mjs", "text/javascript; charset=utf-8"]],
  ...viewerAssets.map(file => ["/" + file, [file, file.endsWith(".css") ? "text/css; charset=utf-8" : "text/javascript; charset=utf-8"]]),
  ["/about.html", ["about.html", "text/html; charset=utf-8"]],
  ["/about.mjs", ["about.mjs", "text/javascript; charset=utf-8"]],
  ["/about.css", ["about.css", "text/css; charset=utf-8"]],
  ["/json-widget.mjs", ["json-widget.mjs", "text/javascript; charset=utf-8"]],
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

function currentBranch() {
  try {
    return execFileSync("git", ["branch", "--show-current"], {
      cwd: root, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return ""; // A source archive or a machine without Git can still run the preview.
  }
}

export function previewRange(branch, override) {
  const release = branch.startsWith("release/");
  if (!override) return release ? { port: 4170, attempts: 1 } : { port: 4171, attempts: 9 };

  const port = Number(override);
  if (port >= 4170 && port <= 4179 && release !== (port === 4170)) {
    throw new Error("Port 4170 is reserved for release branches and 4171–4179 for development. Unset PORT for automatic selection.");
  }
  return { port, attempts: 1 };
}

export async function startPreview(port, attempts = 10) {
  if (port === undefined) ({ port, attempts } = previewRange(currentBranch(), process.env.PORT));
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error("PORT must be an integer between 0 and 65535.");
  }
  const last = Math.min(port + attempts - 1, 65535);
  // Look for this worktree across the whole range before claiming a newly freed lower port.
  if (last > port && port !== 0) {
    const urls = Array.from({ length: last - port + 1 }, (_, i) => `http://${host}:${port + i}/`);
    const matches = await Promise.all(urls.map(servesThisProject));
    const existing = urls[matches.indexOf(true)];
    if (existing) return { url: existing, server: null };
  }
  for (let candidate = port; candidate <= last; candidate++) {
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
  const range = port === last ? `at ${port}` : `between ${port} and ${last}`;
  throw new Error(`No available preview port ${range}. Stop an unused preview and retry.`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const open = process.argv.includes("--open");
    const branch = currentBranch();
    const { port, attempts } = previewRange(branch, process.env.PORT);
    const { url: address, server } = await startPreview(port, attempts);
    console.log(`JSON Pastel [${branch || "local"}] ${server ? "started" : "reused"}: ${address}`);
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
