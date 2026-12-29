import { readFileSync } from 'node:fs';
import { pathToRegexp } from 'path-to-regexp';
import { describe, expect, it } from 'vitest';
import { contentSecurityPolicy } from './csp.ts';

// The panel holds her patients' data: no other site may frame it, run code in it or receive what it reads. Her site's
// vercel.json (the repository root) routes /panel to the panel and sends the headers its responses need; the build writes
// the page's policy with the one Supabase project it talks to. Sources are matched as Vercel matches them (path-to-regexp 6).

type Rule = { source: string; destination?: string; headers?: { key: string; value: string }[] };
const vercel = JSON.parse(readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8')) as { rewrites: Rule[]; headers: Rule[] };
const hits = (rule: Rule, path: string) => pathToRegexp(rule.source).test(path);
/** Every header Vercel sends for a path: each matching rule adds its own, later rules overriding earlier ones. */
const headersFor = (path: string) => Object.fromEntries(vercel.headers.filter((r) => hits(r, path)).flatMap((r) => r.headers!.map((h) => [h.key, h.value])));
/** Every value any matching rule gives one header: two rules giving it could both reach the browser, which enforces both. */
const valuesFor = (path: string, key: string) => vercel.headers.filter((r) => hits(r, path)).flatMap((r) => r.headers!.filter((h) => h.key === key).map((h) => h.value));
/** Where a path that is no file goes: the first matching rewrite. */
const rewriteOf = (path: string) => vercel.rewrites.find((r) => hits(r, path))?.destination;

describe('routing on her site', () => {
  it('isolates the browser-only build and its deep links', () => {
    for (const path of ['/prueba', '/prueba/', '/prueba/blog', '/prueba/blog/nueva', '/prueba/blog/abc']) {
      expect(rewriteOf(path)).toBe('/prueba/index.html');
      expect(valuesFor(path, 'Content-Security-Policy')).toEqual(["frame-ancestors 'none'"]);
      expect(headersFor(path)['X-Robots-Tag']).toBe('noindex, nofollow');
    }
    expect(rewriteOf('/pruebas')).toBe('/index.html');
    expect(headersFor('/pruebas')['Content-Security-Policy']).toContain("default-src 'self'");
    expect(contentSecurityPolicy()).toBe(contentSecurityPolicy('https://abcd.supabase.co').replace(/connect-src [^;]+/, "connect-src 'self'"));
  });

  it('serves the panel for every page under /panel, before the site takes the rest', () => {
    for (const path of ['/panel', '/panel/', '/panel/sesiones', '/panel/pacientes/abc/editar']) expect(rewriteOf(path)).toBe('/panel/index.html');
    expect(rewriteOf('/privacidad/')).toBe('/index.html');
    expect(rewriteOf('/panelista')).toBe('/index.html');
    expect(rewriteOf('/api/contact')).toBeUndefined();
  });

  it('never sends the site\'s policy to the panel, which would block its Supabase project', () => {
    for (const path of ['/panel', '/panel/sesiones', '/panel/assets/index.js']) expect(valuesFor(path, 'Content-Security-Policy')).toEqual(["frame-ancestors 'none'"]);
    expect(headersFor('/')['Content-Security-Policy']).toContain("default-src 'self'");
  });

  it('keeps search engines out of the panel only, and lets an open copy see a new build at once', () => {
    expect(headersFor('/panel/')['X-Robots-Tag']).toBe('noindex, nofollow');
    expect(headersFor('/')['X-Robots-Tag']).toBeUndefined();
    expect(headersFor('/panel/version.json')['Cache-Control']).toBe('no-store');
  });
});

describe('security headers', () => {
  it('refuse framing and type sniffing on every panel response, and send other sites only the origin', () => {
    expect(headersFor('/panel/assets/index.js')).toMatchObject({
      'Content-Security-Policy': "frame-ancestors 'none'",
      'X-Frame-Options': 'DENY',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
    });
  });

  it('let the page load only its own code and talk only to its Supabase project', () => {
    const policy = Object.fromEntries(contentSecurityPolicy('https://abcd.supabase.co').split('; ').map((directive) => {
      const [name, ...values] = directive.split(' ');
      return [name, values];
    }));
    expect(policy['default-src']).toEqual(["'self'"]);
    expect(policy['script-src']).toEqual(["'self'"]);
    expect(policy['connect-src']).toEqual(["'self'", 'https://abcd.supabase.co', 'wss://abcd.supabase.co']);
    expect(policy['img-src']).toEqual(["'self'", 'data:', 'blob:']);
    expect(policy['worker-src']).toEqual(["'self'"]);
    expect(policy['object-src']).toEqual(["'none'"]);
    expect(Object.values(policy).flat().filter((value) => value.includes('unsafe') || value.includes('*'))).toEqual([]);
    expect(contentSecurityPolicy('http://127.0.0.1:54321')).toContain("connect-src 'self' http://127.0.0.1:54321 ws://127.0.0.1:54321");
  });

  it('find no inline script in the page, which that policy would refuse', () => {
    const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    expect([...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>/g)].map((m) => m[0])).toEqual([]);
  });
});
