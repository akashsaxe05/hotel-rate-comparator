export const taskQueue = 'hotel-comparison';
export const port = Number(process.env.PORT ?? 3000);
export const address = process.env.TEMPORAL_ADDRESS ?? '127.0.0.1:7233';
export const namespace = process.env.TEMPORAL_NAMESPACE ?? 'default';
export const supplierBaseURL = process.env.SUPPLIER_URL ?? 'http://127.0.0.1:' + port;
