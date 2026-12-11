import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { fetchHtml } from '../server.ts';

test('browser fetch waits for challenges, caches success, rejects errors and always closes', async t => {
  let closes = 0;
  let launches = 0;
  let reads = 0;
  let status = 200;
  let navigationFails = false;
  const page = {
    on(_event: string, listener: Function) {
      listener({ request: () => ({ isNavigationRequest: () => true }), frame: () => page, status: () => status });
    },
    mainFrame: () => page,
    async goto() { if (navigationFails) throw new Error('navigation failed'); },
    async waitForLoadState() {},
    async content() { return ++reads === 1 ? '<html><title>Just a moment</title></html>' : '<html><table>Results</table></html>'; },
    async waitForTimeout() {},
  };
  t.mock.method(chromium, 'launch', async () => {
    launches++;
    return {
      version: () => '123.0.0.0',
      newContext: async () => ({ newPage: async () => page }),
      close: async () => { closes++; },
    };
  });
  const url = 'https://example.test/results';
  const results = await Promise.all([fetchHtml(url), fetchHtml(url)]);
  assert.equal(results[0], '<html><table>Results</table></html>');
  assert.equal(results[0], results[1]);
  assert.equal(reads, 2);
  await fetchHtml(url);
  assert.equal(launches, 1);
  assert.equal(closes, 1);
  status = 403;
  await assert.rejects(fetchHtml(url + '/blocked'), /HTTP 403/);
  status = 200;
  await fetchHtml(url + '/blocked'); // Failed requests must not be cached or remain pending.
  navigationFails = true;
  await assert.rejects(fetchHtml(url + '/timeout'), /navigation failed/);
  assert.equal(closes, 4);
});
