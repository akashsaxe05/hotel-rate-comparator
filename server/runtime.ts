import { fileURLToPath } from 'node:url';
import type { Client } from '@temporalio/client';
import type { WorkerOptions } from '@temporalio/worker';
import { createActivities } from './activities.ts';
import { taskQueue } from './config.ts';
import type { StartSearch } from './http.ts';
import type { searchHotels } from './workflows.ts';

export function startSearch(client: Client): StartSearch {
  return (input, workflowId) => client.workflow.start<typeof searchHotels>('searchHotels', {
    taskQueue, workflowId, args: [input], workflowExecutionTimeout: '20 seconds'
  });
}

export function workerOptions(baseURL: string): WorkerOptions {
  return {
    taskQueue,
    workflowsPath: fileURLToPath(new URL('./workflows.js', import.meta.url)),
    activities: createActivities(baseURL),
    maxHeartbeatThrottleInterval: '200 ms'
  };
}
