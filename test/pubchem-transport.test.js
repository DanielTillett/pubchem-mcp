import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import axios from 'axios';
import { pubchemTransport } from '../build/pubchem-transport.js';

function unavailable(status, headers) {
  return new axios.AxiosError('unavailable', 'ERR_BAD_RESPONSE', null, null, { status, headers });
}

test('paces concurrent calls even when a previous request failed', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] });
  const starts = [];
  const request = pubchemTransport(async () => {
    starts.push(Date.now());
    if (starts.length === 1) throw unavailable(404, {});
    return 'ok';
  });
  const results = Promise.allSettled([request({}), request({}), request({})]);
  await setImmediate();
  assert.deepEqual(starts, [0]);
  t.mock.timers.tick(250);
  await setImmediate();
  t.mock.timers.tick(250);
  assert.deepEqual((await results).map(r => r.status), ['rejected', 'fulfilled', 'fulfilled']);
  assert.deepEqual(starts, [0, 250, 500]);
});

for (const [status, value] of [[429, '30'], [503, new Date(30000).toUTCString()]]) {
  test(`respects Retry-After on HTTP ${status} and retries the same request once`, async t => {
    t.mock.timers.enable({ apis: ['Date', 'setTimeout'] });
    const starts = [];
    const request = pubchemTransport(async config => {
      starts.push(Date.now());
      if (starts.length === 1) throw unavailable(status, { 'retry-after': value });
      return config.data;
    });
    const result = request({ data: 'smiles=CCO' });
    await setImmediate();
    t.mock.timers.tick(29999);
    await setImmediate();
    assert.deepEqual(starts, [0]);
    t.mock.timers.tick(1);
    assert.equal(await result, 'smiles=CCO');
    assert.deepEqual(starts, [0, 30000]);
  });
}

test('an explicit block stops queued requests, then expires', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] });
  let calls = 0;
  const request = pubchemTransport(async () => {
    if (++calls === 1) throw unavailable(503, {
      'retry-after': '30',
      'x-throttling-control': 'Message: On the blacklist.',
    });
    return 'ok';
  });
  const results = await Promise.allSettled([request({}), request({})]);
  for (const { reason } of results) assert.match(reason.message, /blocked.*30 seconds/);
  assert.equal(calls, 1);
  t.mock.timers.tick(30000);
  assert.equal(await request({}), 'ok');
  assert.equal(calls, 2);
});

test('does not shorten long cooldowns or keep retrying a busy provider', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] });
  let calls = 0;
  const request = pubchemTransport(async () => {
    throw unavailable(503, { 'retry-after': ++calls === 1 ? '120' : '2' });
  });
  await assert.rejects(request({}), /120 seconds/);
  t.mock.timers.tick(119000);
  await assert.rejects(request({}), /1 second\./);
  assert.equal(calls, 1);
  t.mock.timers.tick(1000);
  const result = assert.rejects(request({}), /HTTP 503/);
  await setImmediate();
  t.mock.timers.tick(2000);
  await result;
  assert.equal(calls, 3);
});
