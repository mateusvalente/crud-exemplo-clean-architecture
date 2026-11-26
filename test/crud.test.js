import assert from 'node:assert/strict';
import { test, before, after } from 'node:test';
import { once } from 'node:events';
import { get } from 'node:http';
import { productUseCases } from '../src/application/products.js';
import { openProductRepository } from '../src/infrastructure/sqlite-products.js';
import { createHttpServer } from '../src/interfaces/http/server.js';

const repository = openProductRepository(':memory:');
const server = createHttpServer(productUseCases(repository));
let base;

before(async () => {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise(resolve => server.close(resolve));
  repository.close();
});

function json(method, input) {
  return { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) };
}

test('cadastra, pagina, consulta, edita e exclui um produto', async () => {
  const input = { name: "Caderno d'água <Edição Especial>", priceCents: 4990 };
  const created = await fetch(`${base}/api/products`, json('POST', input));
  assert.equal(created.status, 201);
  const product = await created.json();
  assert.equal(product.name, input.name);
  const path = created.headers.get('location');
  assert.equal(path, `/api/products/${product.id}`);

  const page = await fetch(`${base}/api/products?limit=1&offset=0`);
  assert.deepEqual(await page.json(), [product]);
  const next = await fetch(`${base}/api/products?limit=1&offset=1`);
  assert.deepEqual(await next.json(), []);
  assert.deepEqual(await (await fetch(base + path)).json(), product);

  const update = { name: 'Caderno universitário', priceCents: 5590 };
  const updated = await fetch(base + path, json('PUT', update));
  assert.equal(updated.status, 200);
  assert.deepEqual(await updated.json(), { id: product.id, ...update });

  assert.equal((await fetch(base + path, { method: 'DELETE' })).status, 204);
  assert.equal((await fetch(base + path)).status, 404);
});

test('rejeita campos extras, preço inválido e paginação acima do limite', async () => {
  const path = `${base}/api/products`;
  for (const input of [{ name: 'Livro', priceCents: 100, id: 'extra' }, { name: 'Livro', priceCents: 1.5 }]) {
    assert.equal((await fetch(path, json('POST', input))).status, 400);
  }
  assert.equal((await fetch(path + '?limit=101')).status, 400);
});

test('limita o corpo e exige JSON nas rotas de escrita', async () => {
  const path = `${base}/api/products`;
  assert.equal((await fetch(path, json('POST', { name: 'x'.repeat(5000) }))).status, 413);
  assert.equal((await fetch(path, { method: 'POST', body: 'texto' })).status, 415);
});

test('rejeita host e origem externos e envia cabeçalhos de segurança', async () => {
  const input = { name: 'Livro', priceCents: 200 };
  const options = json('POST', input);
  options.headers.Origin = 'https://example.org';
  assert.equal((await fetch(`${base}/api/products`, options)).status, 403);
  const invalidHost = await new Promise((resolve, reject) => {
    get(base, { headers: { Host: 'example.org' } }, response => {
      response.resume();
      resolve(response.statusCode);
    }).on('error', reject);
  });
  assert.equal(invalidHost, 403);

  const page = await fetch(base);
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-security-policy'), /script-src 'self'/u);
  assert.equal(page.headers.get('x-content-type-options'), 'nosniff');
});
