import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { buildPages } from "./build-seo.mjs";
import { viewerAssets } from "./viewer-assets.mjs";
import { french, localizedUrl } from "./viewer/language.mjs";

const files = await buildPages();
const site = "https://" + (await readFile(new URL("./CNAME", import.meta.url), "utf8")).trim() + "/";

test("static output is up to date, including the French pages", async () => {
  for (const [file, expected] of files) {
    const actual = await readFile(new URL(file, import.meta.url), "utf8");
    assert.ok(actual.replaceAll("\r\n", "\n") === expected, "Run node build-seo.mjs to update " + file);
  }
  // setupLanguage recovers English keys when the initial markup is French.
  assert.equal(new Set(Object.values(french)).size, Object.keys(french).length);
});

test("robots and sitemap list only canonical pages on the official domain", () => {
  assert.match(files.get("robots.txt"), /^User-agent: \*\nAllow: \/[\s\S]+Sitemap: /);
  assert.ok(files.get("robots.txt").includes(site + "sitemap.xml"));
  const locations = Array.from(files.get("sitemap.xml").matchAll(/<loc>(.*?)<\/loc>/g), m => m[1]);
  assert.deepEqual(locations.sort(), ["", "fr/", "about.html", "fr/about.html"].map(p => site + p).sort());
});

for (const dir of ["", "fr/"]) {
  const lang = dir ? "fr" : "en";
  test(lang + " shares header controls and keeps the privacy reminder with the example", () => {
    const home = files.get(dir + "index.html");
    const header = html => html.match(/<header class="topbar">([\s\S]*?)<\/header>/)[1];
    const tools = html => header(html).match(/<div class="topbar-tools">([\s\S]*?)\n          <\/div>/)[1];
    const about = files.get(dir + "about.html");
    assert.doesNotMatch(header(home), /local-badge|Your JSON stays|Votre JSON reste/);
    assert.match(home, /id="local-privacy"/);
    assert.match(tools(home), /id="tour-replay"/);
    assert.match(tools(about), /id="theme-toggle"/);
    assert.ok(tools(home).includes('id="language-code">' + lang.toUpperCase() + "<"));
    assert.equal(tools(home).match(/role="menuitemradio"/g).length, 2);
    assert.equal(tools(about), tools(home).replace(/^.*id="tour-replay".*\n/m, ""));
  });
  for (const page of ["index.html", "about.html"]) {
    test(dir + page + " has localized metadata and reciprocal alternatives before JavaScript", () => {
      const html = files.get(dir + page);
      const slug = page === "index.html" ? "" : page;
      const canonical = site + dir + slug;
      assert.ok(html.includes('<html lang="' + lang + '"'));
      assert.equal(html.match(/rel="canonical"/g).length, 1);
      assert.ok(html.includes('rel="canonical" href="' + canonical + '"'));
      for (const code of ["en", "fr", "x-default"]) {
        const url = site + (code === "fr" ? "fr/" : "") + slug;
        assert.ok(html.includes('hreflang="' + code + '" href="' + url + '"'));
      }
      assert.ok(html.includes('rel="icon" type="image/svg+xml" href="' + (dir ? "../" : "./") + 'favicon.svg"'));
      const title = html.match(/<title>(.+?)<\/title>/)[1];
      if (slug) {
        assert.match(title, dir ? /À propos/ : /About/);
        assert.match(html, dir ? /Beaucoup plus de clarté\./ : /A lot more clarity\./);
        const intro = html.match(/<p id="statement">(.+?)<\/p>/)[1];
        assert.match(intro, dir ? /projet personnel et expérimental/ : /personal experiment/);
      } else {
        assert.match(title, dir ? /Formater et visualiser du JSON en ligne/ : /JSON Formatter &amp; Beautifier/);
      }
      assert.match(html.replace(/<[^>]+>/g, ""), dir ? /Votre JSON\.|Un peu de couleur\./ : /Your JSON\.|A little color\./);
      const og = Object.fromEntries([...html.matchAll(/property="og:([^"]+)" content="([^"]*)"/g)].map(m => [m[1], m[2]]));
      assert.equal(og.url, canonical);
      assert.equal(og.title, title);
      assert.equal(og.description, html.match(/name="description" content="([^"]+)"/)[1]);
      assert.equal(og.image, site + (dir ? "social.fr.png" : "social.png"));
      const data = JSON.parse(html.match(/<script type="application\/ld\+json">(.+?)<\/script>/)[1]);
      assert.equal(data["@type"], slug ? "AboutPage" : "WebApplication");
      assert.equal(data.url, canonical);
      assert.equal(data.inLanguage, lang);
      assert.equal(data.image, og.image);
      assert.equal(data.description, og.description);
      for (const [, asset] of html.matchAll(/(?:src|href)="([^"]+\.(?:css|mjs))"/g)) {
        const url = new URL(asset, canonical);
        assert.equal(url.origin + "/", site);
        assert.ok(["site.mjs", "about.mjs", "about.css", "analytics.mjs", ...viewerAssets].includes(url.pathname.slice(1)), asset);
      }
    });
  }
}

test("both social cards are 1200 by 630 PNGs", async () => {
  for (const image of ["social.png", "social.fr.png"]) {
    const bytes = await readFile(new URL(image, import.meta.url));
    assert.equal(bytes.toString("ascii", 1, 4), "PNG");
    assert.equal(bytes.readUInt32BE(16), 1200);
    assert.equal(bytes.readUInt32BE(20), 630);
  }
});

test("language changes keep configuration fragments and view parameters", () => {
  const link = new URL(site + "?lang=fr&view=r&fs=1#cfg=abc");
  assert.equal(localizedUrl(link, "fr").href, site + "fr/?view=r&fs=1#cfg=abc");
  assert.equal(localizedUrl(link, "en").href, site + "?view=r&fs=1&lang=en#cfg=abc");
  assert.equal(localizedUrl(new URL(site + "fr/about.html"), "en").href, site + "about.html?lang=en");
  assert.equal(localizedUrl(new URL(site + "project/"), "fr").href, site + "project/?lang=fr");
});
