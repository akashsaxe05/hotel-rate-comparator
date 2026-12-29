import { TestWorkflowEnvironment } from '@temporalio/testing';
import { Worker } from '@temporalio/worker';
import { createServer } from 'vite';
import { port } from './config.ts';
import { createApi, listen } from './http.ts';
import { startSearch, workerOptions } from './runtime.ts';

// Single-command demo using an isolated, real Temporal dev server and a real worker.
const env = await TestWorkflowEnvironment.createLocal();
const api = createApi(startSearch(env.client));
let vite: Awaited<ReturnType<typeof createServer>> | undefined;
try {
  const baseURL = await listen(api, port);
  const worker = await Worker.create({ ...workerOptions(baseURL), connection: env.nativeConnection });
  vite = await createServer();
  await vite.listen();
  vite.printUrls();
  console.log('Hotel API:', baseURL);
  await worker.run();
} finally {
  await vite?.close();
  api.close();
  await env.teardown();
}
