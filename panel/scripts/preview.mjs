// Serves the repository's dist/ (her site, and the panel in dist/panel/) the way Vercel does, so a local run exercises the
// deployed routing: the root vercel.json's redirects, rewrites and headers, matched with path-to-regexp 6 as Vercel
// matches them. The panel talks to the Supabase project its build was made for (vite.config.ts).
import { createReadStream, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { pathToRegexp } from 'path-to-regexp';

const root = new URL('../../', import.meta.url).pathname;
const dist = join(root, 'dist');
const config = JSON.parse(readFileSync(join(root, 'vercel.json'), 'utf8'));
const port = Number(process.env.PORT ?? 4173);
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.txt': 'text/plain',
  '.ttf': 'font/ttf', '.webmanifest': 'application/manifest+json',
};

const compiled = new Map();
function matches(source, path) {
  if (!compiled.has(source)) compiled.set(source, pathToRegexp(source));
  return compiled.get(source).test(path);
}

function fileFor(path) {
  const candidate = join(dist, normalize(path));
  if (!candidate.startsWith(dist)) return null;
  try {
    const stat = statSync(candidate);
    if (stat.isFile()) return candidate;
    if (stat.isDirectory()) return fileFor(join(path, 'index.html'));
  } catch {
    return null; // absent: fall through to the rewrites, as Vercel does
  }
  return null;
}

createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  for (const rule of config.headers ?? []) {
    if (matches(rule.source, path)) for (const h of rule.headers) res.setHeader(h.key, h.value);
  }
  const redirect = (config.redirects ?? []).find((r) => matches(r.source, path));
  if (redirect) {
    res.writeHead(redirect.permanent ? 308 : 307, { location: redirect.destination }).end();
    return;
  }
  const rewrite = (config.rewrites ?? []).find((r) => matches(r.source, path));
  const file = fileFor(path) ?? (rewrite ? fileFor(rewrite.destination) : null);
  if (!file) {
    res.writeHead(404, { 'content-type': 'text/plain' }).end('404');
    return;
  }
  res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(res);
}).listen(port, () => console.log(`http://localhost:${port}/  (panel: http://localhost:${port}/panel/)`));
