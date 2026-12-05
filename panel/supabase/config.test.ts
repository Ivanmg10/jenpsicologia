import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Auth sends sign-in, recovery and email-change links only to the redirect URLs config.toml allows. A wildcard in a host
// (*-james-projects-c185f313.vercel.app) also matches other accounts' projects, so every allowed URL names its host
// exactly; a path wildcard after it stays on that host.

const config = readFileSync(new URL('./config.toml', import.meta.url), 'utf8');
const allowed = [...config.matchAll(/^(?:site_url|additional_redirect_urls)\s*=\s*(\[[^\]]*\]|"[^"]*")/gm)].flatMap((m) => [...m[1].matchAll(/"([^"]+)"/g)].map((u) => u[1]));

describe('the Data API', () => {
  // pg_net's net schema is granted to anon and authenticated by Supabase itself; it stays out of reach because the API
  // never serves it (supabase/tests/database/pg_net.test.sql).
  it('serves only public and graphql_public, never net', () => {
    expect(config).toMatch(/^\[api\]\n[\s\S]*?^schemas = \["public", "graphql_public"\]$/m);
    expect(config).not.toMatch(/^\[remotes\.[a-z]+\.api\]/m);
  });
});

describe('auth redirect URLs', () => {
  it('are read from the local block and both cloud blocks', () => {
    expect(allowed).toContain('http://localhost:5173/panel/**');
    expect(config).toMatch(/\[remotes\.production\.auth\]\nsite_url = "https:\/\/edenpsicologia\.com\/panel\/"\nadditional_redirect_urls = \["https:\/\/edenpsicologia\.com\/panel\/\*\*"\]/);
    expect(config).toMatch(/\[remotes\.staging\.auth\][\s\S]*additional_redirect_urls/);
  });

  it('send no link to panel-eden.vercel.app, where the panel no longer lives', () => {
    expect(allowed.filter((url) => url.includes('panel-eden.vercel.app'))).toEqual([]);
  });

  it('each name their host exactly', () => {
    const hosts = allowed.map((url) => /^https?:\/\/([^/]+)/.exec(url)?.[1] ?? url);
    expect(hosts.filter((host) => host.includes('*'))).toEqual([]);
  });
});
