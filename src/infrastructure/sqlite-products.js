import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

export function openProductRepository(path) {
  const db = new DatabaseSync(path, { timeout: 3000 });
  db.exec(`
    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 100),
      price_cents INTEGER NOT NULL CHECK(price_cents BETWEEN 0 AND 100000000)
    ) STRICT
  `);

  // O SQL é fixo. O driver recebe cada valor em um parâmetro separado.
  const insert = db.prepare(`
    INSERT INTO products (id, name, price_cents) VALUES (?, ?, ?)
    RETURNING id, name, price_cents AS priceCents
  `);
  const selectPage = db.prepare(`
    SELECT id, name, price_cents AS priceCents FROM products
    ORDER BY rowid LIMIT ? OFFSET ?
  `);
  const selectOne = db.prepare('SELECT id, name, price_cents AS priceCents FROM products WHERE id = ?');
  const update = db.prepare(`
    UPDATE products SET name = ?, price_cents = ? WHERE id = ?
    RETURNING id, name, price_cents AS priceCents
  `);
  const remove = db.prepare('DELETE FROM products WHERE id = ?');

  return {
    create: ({ name, priceCents }) => insert.get(randomUUID(), name, priceCents),
    list: (limit, offset) => selectPage.all(limit, offset),
    find: id => selectOne.get(id),
    update: (id, { name, priceCents }) => update.get(name, priceCents, id),
    remove: id => remove.run(id).changes === 1,
    close: () => db.close()
  };
}
