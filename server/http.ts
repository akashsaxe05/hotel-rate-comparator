import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { parseSearch, type Comparison, type Search, type Supplier } from './domain.ts';
import { planFor } from './suppliers.ts';

export type SearchHandle = { result(): Promise<Comparison>; cancel(): Promise<unknown> };
export type StartSearch = (input: Search, workflowId: string) => Promise<SearchHandle>;

function json(res: ServerResponse, status: number, body: unknown) {
  if (res.destroyed || res.writableEnded) return;
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

async function readInput(req: IncomingMessage): Promise<Search> {
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > 8192) {
      req.resume();
      throw new Error('Search request is too large.');
    }
    chunks.push(chunk);
  }
  let input: unknown;
  try { input = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw new Error('Expected a JSON request body.'); }
  return parseSearch(input);
}

async function search(req: IncomingMessage, res: ServerResponse, start: StartSearch) {
  let input: Search;
  try { input = await readInput(req); }
  catch (error) { return json(res, 400, { message: (error as Error).message }); }
  if (res.destroyed) return;

  const workflowId = 'hotel-' + randomUUID();
  res.setHeader('X-Workflow-Id', workflowId);
  let handle: SearchHandle | undefined;
  let stopped = false;
  function stop() {
    if (stopped) return;
    stopped = true;
    void handle?.cancel().catch(error => console.error('Cancel failed', workflowId, error));
  }
  // A normal request body also emits "close". Observe the response socket instead.
  res.once('close', () => { if (!res.writableEnded) stop(); });
  const timeout = setTimeout(() => {
    stop();
    json(res, 504, { message: 'The search timed out. Please try again.' });
  }, 15_000);
  try {
    handle = await start(input, workflowId);
    if (stopped) {
      await handle.cancel(); // Disconnect while the start RPC was still in flight.
      return;
    }
    const result = await handle.result();
    if (!stopped) json(res, result.status === 'found' ? 200 : result.status === 'empty' ? 404 : 502,
      { ...result, workflowId });
  } catch (error) {
    if (!stopped) {
      console.error('Search failed', workflowId, error);
      json(res, 503, { message: 'The search service is unavailable. Please try again.' });
    }
  } finally { clearTimeout(timeout); }
}

function serveSupplier(url: URL, supplier: Supplier, res: ServerResponse) {
  let input: Search;
  try { input = parseSearch(Object.fromEntries(url.searchParams)); }
  catch (error) { return json(res, 400, { message: (error as Error).message }); }
  const attempt = Number(url.searchParams.get('attempt') ?? 1);
  if (!Number.isSafeInteger(attempt) || attempt < 1) return json(res, 400, { message: 'Invalid attempt.' });
  const plan = planFor(supplier, input, attempt);
  const timer = setTimeout(() => json(res, plan.status, plan.status === 200
    ? plan.hotels : { message: 'Supplier temporarily unavailable.' }), plan.delayMs);
  res.once('close', () => clearTimeout(timer));
}

export function createApi(start: StartSearch) {
  return createServer((req, res) => {
    const url = new URL('http://localhost' + req.url);
    if (req.method === 'GET' && url.pathname === '/health') return json(res, 200, { status: 'ok' });
    if (req.method === 'POST' && url.pathname === '/api/search-hotels') return void search(req, res, start);
    const match = /^\/supplier([AB])\/hotels$/.exec(url.pathname);
    if (req.method === 'GET' && match) return serveSupplier(url, match[1] as Supplier, res);
    json(res, 404, { message: 'Route not found.' });
  });
}

export async function listen(server: ReturnType<typeof createApi>, port: number) {
  server.listen(port, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Missing TCP address.');
  return 'http://127.0.0.1:' + address.port;
}
