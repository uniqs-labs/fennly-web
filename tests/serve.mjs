// Minimal static server for the built site (dist/), close to Vercel's static serving:
// /path/ -> path/index.html, no cookies, no extra headers beyond vercel.json's (it has none).
// The redirects of vercel.json (exact paths only) answer 308/307 with the query kept, as on Vercel.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist');
const port = Number(process.env.PORT || 4173);
const redirects = JSON.parse(fs.readFileSync(path.resolve(root, '../vercel.json'), 'utf8')).redirects || [];
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml', '.json': 'application/json', '.svg': 'image/svg+xml' };

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const r = redirects.find((x) => x.source === url.pathname);
  if (r) {
    res.writeHead(r.permanent ? 308 : 307, { location: r.destination + url.search });
    return res.end();
  }
  let p = decodeURIComponent(url.pathname);
  if (p.endsWith('/')) p += 'index.html';
  const file = path.join(root, p);
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404, { 'content-type': 'text/plain' });
    return res.end('not found');
  }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
}).listen(port, () => console.log(`dist on http://localhost:${port}`));
