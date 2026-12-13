import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { contactEndpoint, contactData, sendContact } from "./contact.mjs";

test("both contact pages allow only the configured Formspree endpoint", async () => {
  const endpoint = contactEndpoint("https://jsonpastel.net");
  assert.ok(endpoint);
  assert.equal(contactEndpoint("http://127.0.0.1:4173"), null);
  for (const page of ["index.html", "about.html", "fr/index.html", "fr/about.html"]) {
    const html = await readFile(new URL(page, import.meta.url), "utf8");
    const targets = html.match(/connect-src ([^;]+)/)[1].split(/\s+/);
    assert.deepEqual(targets.filter(url => url.includes("formspree.io")), [endpoint]);
  }
});

test("delivery requires a public form ID on the official HTTPS origin", () => {
  for (const origin of ["http://127.0.0.1:4173", "http://jsonpastel.net", "https://jsonpastel.com",
    "null", "https://jsonpastel.net.example.org"]) {
    assert.equal(contactEndpoint(origin, "abcd1234"), null);
  }
  for (const id of ["", "abc/def", "?id=a", "../secret"]) {
    assert.equal(contactEndpoint("https://jsonpastel.net", id), null);
  }
  assert.equal(contactEndpoint("https://jsonpastel.net", "abcd1234"), "https://formspree.io/f/abcd1234");
});

test("only explicit contact fields are forwarded, including the spam trap if filled", () => {
  const fields = new URLSearchParams({
    topic: "collaboration", message: "  Bonjour !  ", name: " ", email: "",
    json: "sensitive", settings: "private", subject: "untrusted", document: "example",
  });
  const result = Object.fromEntries(contactData(fields));
  assert.deepEqual(result, { subject: "[COLLABORATION] JSON Pastel", message: "Bonjour !" });
  fields.set("email", " visitor@example.org ");
  fields.set("name", " Example ");
  fields.set("_gotcha", "spam");
  assert.deepEqual(Object.fromEntries(contactData(fields)), {
    ...result, email: "visitor@example.org", name: "Example", _gotcha: "spam",
  });
});

test("restrict contact topics and require a non-blank message", () => {
  const fields = new URLSearchParams({ message: "Hello" });
  for (const topic of ["", "unknown", "toString"]) {
    fields.set("topic", topic);
    assert.equal(contactData(fields), null);
  }
  for (const topic of ["bug", "suggestion", "collaboration", "other"]) {
    fields.set("topic", topic);
    assert.ok(contactData(fields));
  }
  fields.set("message", "  \n ");
  assert.equal(contactData(fields), null);
});

test("contact requests omit credentials and URL details, and require confirmation", async t => {
  const url = "https://formspree.io/f/example";
  const data = contactData(new URLSearchParams({ topic: "bug", message: "Example" }));
  let response;
  t.mock.method(globalThis, "fetch", async (endpoint, options) => {
    assert.equal(endpoint, url);
    assert.equal(options.body, data);
    assert.equal(options.method, "POST");
    assert.equal(options.credentials, "omit");
    assert.equal(options.referrerPolicy, "origin");
    assert.equal(options.redirect, "error");
    return response;
  });
  for (response of [Response.json({ ok: false }), Response.json({ ok: true }, { status: 429 }),
    new Response("<html>error</html>")]) {
    await assert.rejects(sendContact(url, data));
  }
  response = Response.json({ ok: true });
  await sendContact(url, data);
});
