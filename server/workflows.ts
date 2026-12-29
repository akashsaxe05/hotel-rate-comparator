import {
  ActivityCancellationType, ActivityFailure, CancellationScope, isCancellation, proxyActivities
} from '@temporalio/workflow';
import type { createActivities } from './activities.ts';
import { compare, type Comparison, type Report, type Search, type Supplier } from './domain.ts';

const { fetchHotels } = proxyActivities<ReturnType<typeof createActivities>>({
  startToCloseTimeout: '7 seconds',
  scheduleToCloseTimeout: '8 seconds',
  heartbeatTimeout: '2 seconds',
  cancellationType: ActivityCancellationType.WAIT_CANCELLATION_COMPLETED,
  retry: { maximumAttempts: 3, initialInterval: '200 ms', backoffCoefficient: 2 }
});

async function quote(supplier: Supplier, input: Search): Promise<Report> {
  const parent = CancellationScope.current();
  try {
    // A single durable deadline includes time in the task queue, retries and backoff.
    return await CancellationScope.withTimeout('5 seconds', async () => {
      const result = await fetchHotels(supplier, input);
      // Ignore a late success if cancellation raced with activity completion.
      if (CancellationScope.current().consideredCancelled) return { supplier, status: 'timeout' } as const;
      return result;
    });
  } catch (error) {
    if (parent.consideredCancelled) throw error;
    if (isCancellation(error)) return { supplier, status: 'timeout' };
    if (error instanceof ActivityFailure) return { supplier, status: 'failed' };
    throw error;
  }
}

export async function searchHotels(input: Search): Promise<Comparison> {
  // Settle both cancellation acknowledgements before the workflow closes.
  const [a, b] = await Promise.allSettled([quote('A', input), quote('B', input)]);
  if (CancellationScope.current().consideredCancelled) await CancellationScope.current().cancelRequested;
  if (a.status === 'rejected') throw a.reason;
  if (b.status === 'rejected') throw b.reason;
  return compare(a.value, b.value);
}
