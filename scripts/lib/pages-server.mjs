/**
 * A tiny copy of how GitHub Pages serves a project site: base path, directory index,
 * redirect to the trailing slash, 404.html with a real 404 status, and gzip.
 */
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { createGzip } from 'node:zlib';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};
const COMPRESSED = new Set(['.html', '.js', '.css', '.json', '.webmanifest', '.txt']);
const info = (file) => stat(file).catch(() => null);

export function servePages({ dir, base, port }) {
  const root = path.resolve(dir);
  const server = http.createServer(async (req, res) => {
    const { pathname, search } = new URL(req.url, 'http://localhost');
    const send = (file, status = 200) => {
      const type = path.extname(file);
      const headers = { 'Content-Type': TYPES[type] ?? 'application/octet-stream', 'Cache-Control': 'max-age=600' };
      if (COMPRESSED.has(type) && /gzip/.test(req.headers['accept-encoding'] ?? '')) {
        res.writeHead(status, { ...headers, 'Content-Encoding': 'gzip' });
        createReadStream(file).pipe(createGzip()).pipe(res);
      } else {
        res.writeHead(status, headers);
        createReadStream(file).pipe(res);
      }
    };
    const missing = () => send(path.join(root, '404.html'), 404);

    if (!pathname.startsWith(base)) {
      if (`${pathname}/` === base) return res.writeHead(301, { Location: base + search }).end();
      return missing();
    }
    const file = path.join(root, decodeURIComponent(pathname.slice(base.length)));
    if (file !== root && !file.startsWith(root + path.sep)) return missing();
    const found = await info(file);
    if (found?.isFile()) return send(file);
    if (found?.isDirectory()) {
      if (!pathname.endsWith('/')) return res.writeHead(301, { Location: `${pathname}/${search}` }).end();
      const index = path.join(file, 'index.html');
      if (await info(index)) return send(index);
    }
    return missing();
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, () => resolve(server));
  });
}
