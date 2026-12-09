import test from "node:test";
import assert from "node:assert/strict";
import { createFileLoader, MAX_FILE_BYTES } from "./file-input.mjs";
import { MAX_LENGTH } from "./engine.mjs";

function fixture() {
  const loaded = [];
  const errors = [];
  const loader = createFileLoader({ onLoad: text => loaded.push(text), onError: error => errors.push(error.message) });
  return { loaded, errors, loader };
}

test("oversized files are rejected before reading their contents", async () => {
  const { loader, loaded, errors } = fixture();
  let read = false;
  await loader.load({ size: MAX_FILE_BYTES + 1, text() { read = true; return Promise.resolve('{}'); } });
  assert.equal(read, false);
  assert.deepEqual(loaded, []);
  assert.match(errors[0], /volumineux/);
});

test("file loading enforces decoded characters while accepting valid multibyte UTF-8", async () => {
  const { loader, loaded, errors } = fixture();
  const text = '"' + '界'.repeat(MAX_LENGTH - 2) + '"';
  await loader.load(new Blob([text]));
  assert.deepEqual(loaded, [text]);
  await loader.load(new Blob([' '.repeat(MAX_LENGTH + 1)]));
  assert.equal(loaded.length, 1);
  assert.match(errors[0], /caractères/);
});

test("typing or clearing during a file read prevents a stale replacement", async () => {
  const { loader, loaded, errors } = fixture();
  let finish;
  const pending = loader.load({ size: 2, text: () => new Promise(resolve => { finish = resolve; }) });
  loader.cancel();
  finish('{}');
  await pending;
  assert.deepEqual(loaded, []);
  assert.deepEqual(errors, []);
});

test("a later drop wins even when the earlier file finishes last", async () => {
  const { loader, loaded } = fixture();
  let finish;
  const pending = loader.load({ size: 2, text: () => new Promise(resolve => { finish = resolve; }) });
  await loader.load(new Blob(['{"new":true}']));
  finish('{"old":true}');
  await pending;
  assert.deepEqual(loaded, ['{"new":true}']);
});

test("read errors are reported only while their request is still current", async () => {
  const { loader, errors } = fixture();
  let fail;
  const pending = loader.load({ size: 2, text: () => new Promise((resolve, reject) => { fail = reject; }) });
  loader.cancel();
  fail(new Error('stale'));
  await pending;
  assert.deepEqual(errors, []);
  await loader.load({ size: 2, text: async () => { throw new Error('unreadable'); } });
  assert.deepEqual(errors, ['unreadable']);
});
