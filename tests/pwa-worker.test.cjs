'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('sw.js', 'utf8');

async function test(scope) {
  const handlers = {};
  const entries = new Map();
  let online = true, requests = [], claims = 0;
  const caches = {
    keys: async () => [...entries.keys()],
    delete: async key => entries.delete(key),
    open: async key => {
      if (!entries.has(key)) entries.set(key, new Map());
      const cache = entries.get(key);
      return {put: async (url, response) => cache.set(url, response),
        match: async url => cache.get(url)};
    }
  };
  vm.runInNewContext(source, {
    self: {registration: {scope}, addEventListener: (name, fn) => handlers[name] = fn,
      clients: {claim: async () => {claims++;}},
      skipWaiting: () => {throw new Error('must not skip waiting');}},
    URL, Response, caches,
    fetch: async (request, options) => {
      requests.push({request, options});
      if (!online) throw new Error('network offline');
      return new Response(typeof request === 'string' ? 'offline page' : 'live page');
    }
  });
  const dispatch = (name, request) => {
    let promise;
    handlers[name]({request, waitUntil: p => promise = p, respondWith: p => promise = p});
    return promise;
  };
  const prefix = 'atlas-pwa-offline:' + scope + ':';
  entries.set(prefix + 'old', new Map());
  entries.set('other-app-cache', new Map());
  await dispatch('install');
  assert.equal(requests[0].request, scope + 'pwa/offline.html');
  assert.equal(requests[0].options.credentials, 'same-origin');
  const digest = require('node:crypto').createHash('sha256')
    .update(fs.readFileSync('pwa/offline.html')).digest('base64');
  assert.equal(requests[0].options.integrity, 'sha256-' + digest);
  await dispatch('activate');
  assert.equal(claims, 1);
  assert.deepEqual([...entries.keys()].sort(), [prefix + 'v1', 'other-app-cache'].sort());
  const stored = entries.get(prefix + 'v1');
  assert.deepEqual([...stored.keys()], [scope + 'pwa/offline.html']);

  const nav = (url, method = 'GET', mode = 'navigate') => ({url, method, mode});
  for (const request of [
    nav('https://example.supabase.co/rest/v1/messages', 'GET','cors'),
    nav(scope + 'private-test', 'GET', 'cors'),
    nav(scope + 'index.html', 'POST'),
    nav(scope + 'assets/image.png', 'GET', 'no-cors'),
    nav(scope + 'other.html'),
    nav('https://other.example/'),
  ]) assert.equal(dispatch('fetch', request), undefined);
  const response = await dispatch('fetch', nav(scope));
  assert.equal(await response.text(), 'live page');
  assert.equal(requests.at(-1).options.cache, 'no-store');
  online = false;
  assert.equal(await (await dispatch('fetch', nav(scope + 'index.html?preview=1'))).text(), 'offline page');
  assert.deepEqual([...stored.keys()], [scope + 'pwa/offline.html']);
  stored.clear();
  assert.equal((await dispatch('fetch', nav(scope))).status, 503);
  console.log('PASS worker policy:', scope);
}
(async () => {
  await test('https://castelmara.github.io/');
  await test('https://example.github.io/preview/atlas/');
})().catch(error => {console.error(error); process.exitCode = 1;});
