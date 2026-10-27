// Статический сервер демо «Металлический забор с решёткой».
// Запуск: node server.mjs        -> http://localhost:8083
//         node server.mjs 9000   -> другой порт
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.argv[2]) || 8083;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json',
  '.obj': 'text/plain; charset=utf-8', '.mtl': 'text/plain; charset=utf-8',
  '.zip': 'application/zip',
  '.wasm': 'application/wasm',
};

const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent(req.url.split('?')[0]);
  const file = path.normalize(path.join(root, urlPath === '/' ? 'index.html' : urlPath));
  if (!file.startsWith(root)) { res.writeHead(403); res.end('forbidden'); return; }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404); res.end('not found'); return; }
    // текстуры и three.js меняются только вместе с кодом — кэшируем смело;
    // исходники отдаём с revalidation: ETag + 304 вместо повторной закачки
    const cacheable = urlPath.startsWith('/assets/') || urlPath.startsWith('/vendor/');
    const etag = `"${st.size}-${st.mtimeMs}"`;
    const cacheControl = cacheable ? 'public, max-age=86400' : 'no-cache';
    if (req.headers['if-none-match'] === etag) {
      res.writeHead(304, { ETag: etag, 'Cache-Control': cacheControl });
      res.end();
      return;
    }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
      ETag: etag,
      'Cache-Control': cacheControl,
    });
    fs.createReadStream(file).pipe(res);
  });
});

// только localhost: демо не должно быть видно из локальной сети
server.listen(PORT, '127.0.0.1', () => {
  console.log('Забор с решёткой -> http://localhost:' + PORT + '  (Ctrl+C — выход)');
});
