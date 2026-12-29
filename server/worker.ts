import { NativeConnection, Worker } from '@temporalio/worker';
import { address, namespace, supplierBaseURL } from './config.ts';
import { workerOptions } from './runtime.ts';

const connection = await NativeConnection.connect({ address });
try {
  const worker = await Worker.create({ ...workerOptions(supplierBaseURL), connection, namespace });
  await worker.run();
} finally {
  await connection.close();
}
