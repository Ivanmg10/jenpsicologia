import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Auth sends sign-in, recovery and email-change links only to the redirect URLs config.toml allows. A wildcard in a host
// (*-james-projects-c185f313.vercel.app) also matches other accounts' projects, so every allowed URL names its host
// exactly; a path wildcard after it stays on that host.

const config = readFileSync(new URL('./config.toml', import.meta.url), 'utf8');
const allowed = [...config.matchAll(/^(?:site_url|additional_redirect_urls)\s*=\s*(\[[^\]]*\]|"[^"]*")/gm)].flatMap((m) => [...m[1].matchAll(/"([^"]+)"/g)].map((u) => u[1]));

describe('auth redirect URLs', () => {
  it('are read from the local block and both cloud blocks', () => {
    expect(allowed).toContain('https://panel-eden.vercel.app/panel/**');
    expect(config).toMatch(/\[remotes\.staging\.auth\][\s\S]*additional_redirect_urls/);
  });

  it('each name their host exactly', () => {
    const hosts = allowed.map((url) => /^https?:\/\/([^/]+)/.exec(url)?.[1] ?? url);
    expect(hosts.filter((host) => host.includes('*'))).toEqual([]);
  });
});
