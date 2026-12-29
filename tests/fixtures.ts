import type { Scenario, Search, Supplier } from '../server/domain.ts';

export const input: Search = {
  city: 'Jaipur', checkIn: '2030-03-16', checkOut: '2030-03-18', scenario: 'standard'
};

export const cases: [Scenario, Supplier | 'empty' | 'unavailable'][] = [
  ['a-cheaper', 'A'],
  ['b-cheaper', 'B'],
  ['tie', 'A'],
  ['a-fails', 'B'],
  ['both-fail', 'unavailable'],
  ['a-empty', 'B'],
  ['both-empty', 'empty'],
  ['slow-a', 'B'],
  ['retry-a', 'A']
];
