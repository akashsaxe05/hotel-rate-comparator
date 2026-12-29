// Imported by the workflow and UI. Keep this module deterministic and free of I/O.
export const scenarios = {
  standard: 'Standard search',
  'a-cheaper': 'A is cheaper',
  'b-cheaper': 'B is cheaper',
  tie: 'Same price',
  'a-fails': 'A fails',
  'both-fail': 'Both fail',
  'a-empty': 'A has no rooms',
  'both-empty': 'No rooms available',
  'slow-a': 'A takes over 5 seconds',
  'retry-a': 'A fails twice, then succeeds',
  cancel: 'Slow search for cancellation'
} as const;

export type Scenario = keyof typeof scenarios;
export type Supplier = 'A' | 'B';
export type Search = { city: string; checkIn: string; checkOut: string; scenario: Scenario };
export type Hotel = { hotelId: string; name: string; price: number };
export type Offer = Hotel & { supplier: Supplier };
export type Report =
  | { supplier: Supplier; status: 'ok'; hotel: Hotel; attempts: number }
  | { supplier: Supplier; status: 'empty'; attempts: number }
  | { supplier: Supplier; status: 'failed' | 'timeout' };

export type Comparison = { reports: Report[] } & (
  | { status: 'found'; best: Offer }
  | { status: 'empty' | 'unavailable'; message: string }
);

export function isDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

export function parseSearch(data: unknown): Search {
  if (!data || typeof data !== 'object') throw new Error('Enter your search details.');
  const { city, checkIn, checkOut, scenario = 'standard' } = data as Record<string, unknown>;
  if (typeof city !== 'string' || city.trim().length > 80 || !/\p{L}/u.test(city) ||
      /[\u0000-\u001f]/.test(city)) throw new Error('Enter a city of up to 80 characters.');
  if (!isDate(checkIn) || !isDate(checkOut)) throw new Error('Use valid dates in YYYY-MM-DD format.');
  if (checkIn >= checkOut) throw new Error('Check-out must be after check-in.');
  if (typeof scenario !== 'string' || !Object.hasOwn(scenarios, scenario)) {
    throw new Error('Unknown search scenario.');
  }
  return { city: city.trim().replace(/\s+/g, ' '), checkIn, checkOut, scenario: scenario as Scenario };
}

export function nights(stay: Pick<Search, 'checkIn' | 'checkOut'>) {
  return (Date.parse(stay.checkOut) - Date.parse(stay.checkIn)) / 86_400_000;
}

export function isHotel(item: unknown): item is Hotel {
  if (!item || typeof item !== 'object') return false;
  const { hotelId, name, price } = item as Partial<Hotel>;
  return typeof hotelId === 'string' && !!hotelId.trim() && typeof name === 'string' &&
    !!name.trim() && typeof price === 'number' && Number.isSafeInteger(price) && price > 0;
}

export function summarize(supplier: Supplier, hotels: Hotel[], attempts: number): Report {
  let hotel: Hotel | undefined;
  for (const candidate of hotels) {
    if (!hotel || candidate.price < hotel.price ||
        (candidate.price === hotel.price && candidate.hotelId < hotel.hotelId)) hotel = candidate;
  }
  return hotel ? { supplier, status: 'ok', hotel, attempts } : { supplier, status: 'empty', attempts };
}

export function compare(first: Report, second: Report): Comparison {
  const reports = [first, second];
  let best: Offer | undefined;
  for (const report of reports) {
    if (report.status !== 'ok') continue;
    const { hotel, supplier } = report;
    if (!best || hotel.price < best.price || (hotel.price === best.price && supplier < best.supplier)) {
      best = { ...hotel, supplier };
    }
  }
  if (best) return { status: 'found', best, reports };
  if (reports.every(report => report.status === 'empty')) {
    return { status: 'empty', message: 'No hotels found', reports };
  }
  // An empty list plus an outage doesn't prove that the city has no rooms.
  return { status: 'unavailable', message: 'Could not get hotel rates. Please try again.', reports };
}
