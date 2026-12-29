import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { TestWorkflowEnvironment } from '@temporalio/testing';
import { Worker } from '@temporalio/worker';
import { createApi, listen } from '../server/http.ts';
import { startSearch, workerOptions } from '../server/runtime.ts';
import type { Comparison, Scenario } from '../server/domain.ts';
import { cases, input } from './fixtures.ts';

async function waitFor(check: () => boolean) {
  const end = Date.now() + 4000;
  while (!check() && Date.now() < end) await delay(25);
  assert.ok(check(), 'expected supplier event did not arrive');
}

test('HTTP → Temporal worker → two HTTP suppliers', { timeout: 150_000 }, async t => {
  const env = await TestWorkflowEnvironment.createLocal();
  const start = startSearch(env.client);
  let workflowId = '';
  const api = createApi((query, id) => {
    workflowId = id;
    return start(query, id);
  });
  t.after(async () => {
    api.close();
    api.closeAllConnections();
    await env.teardown();
  });
  const base = await listen(api, 0);
  const calls: string[] = [];
  const aborted: string[] = [];
  api.on('request', (req, res) => {
    if (!req.url?.startsWith('/supplier')) return;
    const url = new URL(req.url, base);
    const tag = url.searchParams.get('scenario') + ':' + url.pathname.split('/')[1];
    calls.push(tag);
    res.on('close', () => { if (!res.writableEnded) aborted.push(tag); });
  });
  const worker = await Worker.create({ ...workerOptions(base), connection: env.nativeConnection });
  const post = (scenario: Scenario, signal?: AbortSignal) => fetch(base + '/api/search-hotels', {
    method: 'POST', signal, headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...input, scenario })
  });

  await worker.runUntil(async () => {
    for (const [scenario, expected] of cases) {
      await t.test(scenario, async () => {
        const began = Date.now();
        const res = await post(scenario);
        const data = await res.json() as Comparison;
        assert.equal(res.status, expected === 'empty' ? 404 : expected === 'unavailable' ? 502 : 200);
        assert.equal(data.status === 'found' ? data.best.supplier : data.status, expected);
        assert.equal(data.reports.length, 2);
        if (data.status === 'found') {
          assert.equal(data.best.hotelId, expected + '-2');
          assert.ok(data.best.price > 0);
        }
        if (data.status === 'empty') assert.equal(data.message, 'No hotels found');
        const countA = calls.filter(tag => tag === scenario + ':supplierA').length;
        if (scenario === 'a-fails' || scenario === 'both-fail') assert.equal(countA, 3);
        if (scenario === 'tie') {
          const [a, b] = data.reports;
          assert.ok(a.status === 'ok' && b.status === 'ok');
          assert.equal(a.hotel.price, b.hotel.price);
        }
        if (scenario === 'retry-a') {
          assert.equal(countA, 3);
          const a = data.reports[0];
          assert.ok(a.status === 'ok' && a.attempts === 3);
          assert.equal(calls.filter(tag => tag === 'retry-a:supplierB').length, 1);
        }
        if (scenario === 'slow-a') {
          const elapsed = Date.now() - began;
          assert.equal(data.reports[0].status, 'timeout');
          assert.ok(elapsed >= 4800 && elapsed < 8500, 'duration ' + elapsed + ' ms');
          await waitFor(() => aborted.includes('slow-a:supplierA'));
          assert.equal(countA, 1);
        }
      });
    }
    await t.test('aborting the client cancels the workflow and both in-flight HTTP requests', async () => {
      const controller = new AbortController();
      const response = post('cancel', controller.signal);
      // Both nine-second requests must have started together, before the timer can fire.
      await waitFor(() => calls.filter(tag => tag.startsWith('cancel:')).length === 2);
      const handle = env.client.workflow.getHandle(workflowId);
      controller.abort();
      await assert.rejects(response, { name: 'AbortError' });
      await assert.rejects(handle.result());
      assert.equal((await handle.describe()).status.name, 'CANCELLED');
      await waitFor(() => aborted.includes('cancel:supplierA') && aborted.includes('cancel:supplierB'));
    });
  });
});
