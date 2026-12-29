import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { createApi, listen, type StartSearch } from '../server/http.ts';
import { compare, summarize } from '../server/domain.ts';
import { input } from './fixtures.ts';

async function serve(t: TestContext, start: StartSearch) {
  const api = createApi(start);
  t.after(() => { api.close(); api.closeAllConnections(); });
  return listen(api, 0);
}
const post = (url: string, body: string, signal?: AbortSignal) =>
  fetch(url + '/api/search-hotels', { method: 'POST', body, signal });

test('invalid requests never start a workflow', async t => {
  const url = await serve(t, async () => assert.fail('started workflow'));
  for (const body of ['{', '{}', JSON.stringify({ ...input, city: '  ' }), 'x'.repeat(9000)]) {
    assert.equal((await post(url, body)).status, 400);
  }
});

test('HTTP maps workflow outcomes and never cancels a normal response', async t => {
  let cancellations = 0;
  const url = await serve(t, async search => ({
    async result() {
      const a = summarize('A', [], 1);
      if (search.scenario === 'both-empty') return compare(a, summarize('B', [], 1));
      if (search.scenario === 'both-fail') return compare({ supplier: 'A', status: 'failed' },
        { supplier: 'B', status: 'failed' });
      return compare(a, summarize('B', [{ hotelId: 'B', name: 'Lake', price: 4000 }], 1));
    },
    async cancel() { cancellations++; }
  }));
  for (const [scenario, status] of [['standard', 200], ['both-empty', 404], ['both-fail', 502]]) {
    const response = await post(url, JSON.stringify({ ...input, scenario }));
    assert.equal(response.status, status);
    assert.match(response.headers.get('X-Workflow-Id')!, /^hotel-/);
    const data = await response.json();
    if (status === 200) assert.equal(data.best.supplier, 'B');
    if (status === 404) assert.equal(data.message, 'No hotels found');
  }
  assert.equal(cancellations, 0);
});

for (const duringStart of [true, false]) {
  test('client disconnect cancels once ' + (duringStart ? 'during start' : 'during result'), { timeout: 3000 }, async t => {
    const started = Promise.withResolvers<void>();
    const stopped = Promise.withResolvers<void>();
    let count = 0;
    const url = await serve(t, async () => {
      started.resolve();
      if (duringStart) await delay(90);
      return {
        async result() { await stopped.promise; throw new Error('cancelled'); },
        async cancel() { count++; stopped.resolve(); }
      };
    });
    const controller = new AbortController();
    const response = post(url, JSON.stringify(input), controller.signal);
    await started.promise;
    controller.abort();
    await assert.rejects(response, { name: 'AbortError' });
    await stopped.promise;
    assert.equal(count, 1);
  });
}

test('mock endpoints return arrays, empty responses and attempt-specific HTTP errors', async t => {
  const url = await serve(t, async () => assert.fail('unexpected workflow'));
  const get = (supplier: string, scenario: string, attempt = '1') =>
    fetch(url + '/supplier' + supplier + '/hotels?' + new URLSearchParams({ ...input, scenario, attempt }));
  const [a, b, failed, recovered] = await Promise.all([
    get('A', 'a-empty'), get('B', 'a-cheaper'), get('A', 'retry-a'), get('A', 'retry-a', '3')
  ]);
  assert.deepEqual(await a.json(), []);
  assert.equal((await b.json()).length, 3);
  assert.equal(failed.status, 503);
  assert.equal(recovered.status, 200);
});
