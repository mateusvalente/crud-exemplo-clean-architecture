import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { productUseCases } from './application/products.js';
import { openProductRepository } from './infrastructure/sqlite-products.js';
import { createHttpServer } from './interfaces/http/server.js';

const path = process.env.DB_PATH ?? './data/products.sqlite';
if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true, mode: 0o700 });

const repository = openProductRepository(path);
const server = createHttpServer(productUseCases(repository));
server.listen(3000, process.env.HOST ?? '127.0.0.1', () => {
  console.log('Catálogo disponível em http://127.0.0.1:3000');
});

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.once(signal, () => server.close(() => repository.close()));
}
