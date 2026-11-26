import { createServer } from 'node:http';
import { TextDecoder } from 'node:util';
import { readFileSync } from 'node:fs';
import { InvalidProduct } from '../../domain/product.js';
import { ProductNotFound } from '../../application/products.js';

const staticFiles = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/styles.css', ['styles.css', 'text/css; charset=utf-8']]
].map(([route, [file, type]]) => [
  route, [readFileSync(new URL(`../../../public/${file}`, import.meta.url)), type]
]));

const maxBodyBytes = 4096;
const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u;
const mutations = new Set(['POST', 'PUT', 'DELETE']);

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function sendJson(res, status, payload) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

async function readJson(req) {
  const type = req.headers['content-type']?.split(';')[0].trim().toLowerCase();
  if (type !== 'application/json') throw new HttpError(415, 'Use application/json.');
  if (Number(req.headers['content-length']) > maxBodyBytes) {
    throw new HttpError(413, 'Corpo da requisição excede 4 KiB.');
  }

  let size = 0;
  const chunks = [];
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > maxBodyBytes) throw new HttpError(413, 'Corpo da requisição excede 4 KiB.');
    chunks.push(chunk);
  }

  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
  } catch {
    throw new HttpError(400, 'JSON inválido.');
  }
}

function pageOptions(params) {
  const limit = params.get('limit') ?? '20';
  const offset = params.get('offset') ?? '0';

  if (!/^\d{1,3}$/u.test(limit) || Number(limit) < 1 || Number(limit) > 100 ||
      !/^\d{1,7}$/u.test(offset) || Number(offset) > 1_000_000) {
    throw new HttpError(400, 'Use limit de 1 a 100 e offset de 0 a 1.000.000.');
  }

  return { limit: Number(limit), offset: Number(offset) };
}

function localOrigin(req) {
  const { localPort } = req.socket;
  const host = req.headers.host;
  if (host !== `127.0.0.1:${localPort}` && host !== `localhost:${localPort}`) {
    throw new HttpError(403, 'Host não permitido.');
  }
  return `http://${host}`;
}

function checkWriteOrigin(req, origin) {
  const site = req.headers['sec-fetch-site'];
  if ((req.headers.origin && req.headers.origin !== origin) ||
      (site && site !== 'same-origin' && site !== 'none')) {
    throw new HttpError(403, 'Origem não permitida.');
  }
}

function methodNotAllowed(res, allow) {
  res.setHeader('Allow', allow);
  throw new HttpError(405, 'Método não permitido.');
}

export function createHttpServer(products) {
  return createServer({ requestTimeout: 15_000, headersTimeout: 10_000 }, async (req, res) => {
    res.setHeader('Content-Security-Policy',
      "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; " +
      "base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cache-Control', 'no-store');

    try {
      const origin = localOrigin(req);
      if (mutations.has(req.method)) checkWriteOrigin(req, origin);

      if (!req.url.startsWith('/') || req.url.startsWith('//') || req.url.includes('\\')) {
        throw new HttpError(400, 'Caminho inválido.');
      }
      const { pathname, searchParams } = new URL(req.url, origin);
      const asset = staticFiles.get(pathname);
      if (asset) {
        if (req.method !== 'GET') methodNotAllowed(res, 'GET');
        const [content, type] = asset;
        res.writeHead(200, { 'Content-Type': type });
        return res.end(content);
      }

      if (pathname === '/health') {
        if (req.method !== 'GET') methodNotAllowed(res, 'GET');
        return sendJson(res, 200, { status: 'ok' });
      }

      if (pathname === '/api/products') {
        if (req.method === 'GET') {
          return sendJson(res, 200, products.list(pageOptions(searchParams)));
        }
        if (req.method === 'POST') {
          const product = products.create(await readJson(req));
          res.setHeader('Location', `/api/products/${product.id}`);
          return sendJson(res, 201, product);
        }
        methodNotAllowed(res, 'GET, POST');
      }

      const match = /^\/api\/products\/([^/]+)$/u.exec(pathname);
      if (!match) throw new HttpError(404, 'Rota não encontrada.');
      const id = match[1];
      if (!uuidV4.test(id)) throw new HttpError(400, 'ID inválido.');

      if (req.method === 'GET') return sendJson(res, 200, products.find(id));
      if (req.method === 'PUT') return sendJson(res, 200, products.update(id, await readJson(req)));
      if (req.method === 'DELETE') {
        products.remove(id);
        res.writeHead(204);
        return res.end();
      }
      methodNotAllowed(res, 'GET, PUT, DELETE');
    } catch (error) {
      if (!req.complete) res.setHeader('Connection', 'close');
      if (error instanceof HttpError) return sendJson(res, error.status, { error: error.message });
      if (error instanceof InvalidProduct) return sendJson(res, 400, { error: error.message });
      if (error instanceof ProductNotFound) return sendJson(res, 404, { error: error.message });
      console.error(error);
      return sendJson(res, 500, { error: 'Erro interno.' });
    }
  });
}
