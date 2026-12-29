import { Context } from '@temporalio/activity';
import { ApplicationFailure, CancelledFailure } from '@temporalio/common';
import { isHotel, summarize, type Search, type Supplier, type Report } from './domain.ts';

export function createActivities(baseURL: string) {
  return {
    async fetchHotels(supplier: Supplier, input: Search): Promise<Report> {
      const ctx = Context.current();
      const { attempt } = ctx.info;
      const url = new URL('/supplier' + supplier + '/hotels', baseURL);
      url.search = new URLSearchParams({ ...input, attempt: String(attempt) }).toString();
      // Heartbeats deliver cancellation while fetch is blocked on a slow supplier.
      const pulse = () => ctx.heartbeat({ supplier, attempt });
      pulse();
      const interval = setInterval(pulse, 150);
      try {
        const response = await fetch(url, {
          signal: AbortSignal.any([ctx.cancellationSignal, AbortSignal.timeout(6_000)])
        });
        if (!response.ok) {
          await response.body?.cancel();
          const message = 'Supplier ' + supplier + ' returned HTTP ' + response.status;
          if (response.status < 500 && ![408, 429].includes(response.status)) {
            throw ApplicationFailure.nonRetryable(message, 'InvalidRequest');
          }
          throw new Error(message);
        }
        const data: unknown = await response.json();
        if (!Array.isArray(data) || !data.every(isHotel)) {
          throw ApplicationFailure.nonRetryable('Malformed supplier response', 'InvalidRates');
        }
        return summarize(supplier, data, attempt);
      } catch (error) {
        if (ctx.cancellationSignal.aborted) throw new CancelledFailure('Search cancelled');
        if (error instanceof SyntaxError) throw ApplicationFailure.nonRetryable('Malformed JSON', 'InvalidRates');
        throw error;
      } finally { clearInterval(interval); }
    }
  };
}
