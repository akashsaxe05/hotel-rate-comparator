import test from 'node:test';
import assert from 'node:assert/strict';
import { compare, summarize, isHotel, parseSearch, nights, type Report } from '../server/domain.ts';
import { planFor } from '../server/suppliers.ts';
import { cases, input } from './fixtures.ts';

for (const [scenario, expected] of cases) {
  test('comparison: ' + scenario, () => {
    const search = { ...input, scenario };
    const attempt = scenario === 'retry-a' ? 3 : 1;
    const [a, b] = (['A', 'B'] as const).map((supplier): Report => {
      const plan = planFor(supplier, search, attempt);
      if (plan.delayMs > 5000) return { supplier, status: 'timeout' };
      if (plan.status !== 200) return { supplier, status: 'failed' };
      return summarize(supplier, plan.hotels, attempt);
    });
    // Deliberately reverse the order. A must win ties even when B finishes first.
    const result = compare(b, a);
    assert.equal(result.status === 'found' ? result.best.supplier : result.status, expected);
    if (result.status === 'empty') assert.equal(result.message, 'No hotels found');
  });
}

test('the cheapest item can be in the middle; equal prices use the lowest ID', () => {
  const hotels = [500, 350, 900, 350].map((price, i) => ({ hotelId: 'dcba'[i], name: 'House', price }));
  const report = summarize('A', hotels, 1);
  assert.equal(report.status, 'ok');
  assert.equal(report.hotel.hotelId, 'a');
  assert.equal(report.hotel.price, 350);
});

test('one empty and one failed supplier is inconclusive', () => {
  const result = compare({ supplier: 'A', status: 'failed' }, summarize('B', [], 1));
  assert.equal(result.status, 'unavailable');
});

test('the mock fails exactly twice per search without global state', () => {
  const search = { ...input, scenario: 'retry-a' as const };
  assert.deepEqual([1, 2, 3, 1].map(n => planFor('A', search, n).status), [503, 503, 200, 503]);
});

test('calendar validation rejects malformed, reversed and impossible dates', () => {
  for (const patch of [{ city: ' ' }, { city: 123 }, { checkIn: '2030-02-29' },
    { checkOut: '2030-03-15' }, { checkOut: input.checkIn }, { scenario: 'constructor' }]) {
    assert.throws(() => parseSearch({ ...input, ...patch }));
  }
  assert.equal(nights({ checkIn: '2028-02-28', checkOut: '2028-03-01' }), 2);
  assert.equal(parseSearch({ ...input, city: ' New   Delhi ' }).city, 'New Delhi');
});

test('bad supplier rates cannot become a cheapest offer', () => {
  for (const price of [NaN, -1, 0, 0.45, Infinity, '123']) {
    assert.equal(isHotel({ name: 'Court', hotelId: 'x', price }), false);
  }
  assert.ok(isHotel({ name: 'Court', hotelId: 'x', price: 100 }));
});
