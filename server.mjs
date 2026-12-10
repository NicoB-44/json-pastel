import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const files = new Map([
  ["/", ["index.html", "text/html; charset=utf-8"]],
  ["/index.html", ["index.html", "text/html; charset=utf-8"]],
  ["/styles.css", ["styles.css", "text/css; charset=utf-8"]],
  ["/app.mjs", ["app.mjs", "text/javascript; charset=utf-8"]],
  ["/language.mjs", ["language.mjs", "text/javascript; charset=utf-8"]],
  ["/engine.mjs", ["engine.mjs", "text/javascript; charset=utf-8"]],
  ["/config.mjs", ["config.mjs", "text/javascript; charset=utf-8"]],
  ["/accent.mjs", ["accent.mjs", "text/javascript; charset=utf-8"]],
  ["/example.fr.mjs", ["example.fr.mjs", "text/javascript; charset=utf-8"]],
  ["/example.mjs", ["example.mjs", "text/javascript; charset=utf-8"]],
  ["/file-input.mjs", ["file-input.mjs", "text/javascript; charset=utf-8"]],
  ["/png-export.mjs", ["png-export.mjs", "text/javascript; charset=utf-8"]],
  ["/about.html", ["about.html", "text/html; charset=utf-8"]],
  ["/about.mjs", ["about.mjs", "text/javascript; charset=utf-8"]],
  ["/LICENSE", ["LICENSE", "text/plain; charset=utf-8"]],
  ["/docs/images/json-pastel.fr.png", ["docs/images/json-pastel.fr.png", "image/png"]],
  ["/docs/images/json-pastel.png", ["docs/images/json-pastel.png", "image/png"]],
]);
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
    const file = files.get(url.pathname);
    if (!file) {
      response.writeHead(404);
      response.end("Not found");
      return;
    }
    try {
      const content = await readFile(path.join(root, file[0]));
      response.writeHead(200, {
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

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 4173);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    console.error("PORT must be an integer between 0 and 65535.");
    process.exitCode = 1;
  } else {
    const server = createPreviewServer();
    server.on("error", (error) => {
      console.error(`Could not start JSON pastel on port ${port}: ${error.message}`);
      process.exitCode = 1;
    });
    server.listen(port, "127.0.0.1", () => {
      console.log(`JSON pastel: http://localhost:${server.address().port}`);
    });
  }
}
