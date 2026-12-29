import { nights, type Hotel, type Search, type Supplier } from './domain.ts';

export type Plan = { delayMs: number; status: number; hotels: Hotel[] };

// The attempt comes from Temporal, so concurrent searches never share a retry counter.
export function planFor(supplier: Supplier, search: Search, attempt: number): Plan {
  const { city, checkIn, scenario } = search;
  const a = supplier === 'A';
  const delayMs = scenario === 'cancel' || (a && scenario === 'slow-a') ? 9_000
    : scenario === 'standard' ? (a ? 680 : 940) : (a ? 160 : 100);
  if (scenario === 'both-fail' || (a && (scenario === 'a-fails' ||
      (scenario === 'retry-a' && attempt < 3)))) {
    return { delayMs, status: 503, hotels: [] };
  }
  if (scenario === 'both-empty' || (a && scenario === 'a-empty')) {
    return { delayMs, status: 200, hotels: [] };
  }

  const key = city.toLowerCase() + checkIn;
  let seed = 0;
  for (const char of key) seed = (seed * 31 + char.charCodeAt(0)) % 997;
  const cheapest = scenario === 'b-cheaper' || (scenario === 'standard' && seed % 2 === 1) ? 'B' : 'A';
  const extra = scenario === 'tie' || supplier === cheapest ? 0 : 350 + seed % 400;
  const price = 1800 + seed * 2 + extra;
  const names = a ? ['Amber House', 'The Courtyard', 'Olive Suites']
    : ['Cedar Lodge', 'The Fern House', 'Palm Residency'];
  const hotels = names.map((name, i) => ({
    hotelId: supplier + '-' + (i + 1),
    name: name + ', ' + city,
    price: (price + [950, 0, 425][i]) * nights(search)
  }));
  return { delayMs, status: 200, hotels };
}
