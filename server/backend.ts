import { Client, Connection } from '@temporalio/client';
import { address, namespace, port } from './config.ts';
import { createApi, listen } from './http.ts';
import { startSearch } from './runtime.ts';

const connection = await Connection.connect({ address });
const client = new Client({ connection, namespace });
const api = createApi(startSearch(client));
console.log('Hotel API:', await listen(api, port));

function close() {
  api.close(() => void connection.close());
}
process.once('SIGINT', close);
process.once('SIGTERM', close);
