import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { defineConfig, loadEnv, searchForWorkspaceRoot, type Plugin } from 'vite';
import { contentSecurityPolicy } from './scripts/csp.ts';

/** The built page's Content-Security-Policy, first in <head>, for the Supabase project this build talks to. */
function securityPolicy(supabaseUrl: string | undefined, prueba: boolean): Plugin {
  return {
    name: 'content-security-policy',
    apply: 'build',
    transformIndexHtml() {
      if (!prueba && !supabaseUrl) throw new Error('VITE_SUPABASE_URL is not set: the build needs the project it talks to (.env.example).');
      return [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: contentSecurityPolicy(supabaseUrl) }, injectTo: 'head-prepend' }];
    },
  };
}

function browserOnly(): Plugin {
  const replacements = new Map([
    [resolve('src/store/client'), resolve('src/prueba/client.ts')],
    [resolve('src/store/remote'), resolve('src/prueba/remote.ts')],
    [resolve('src/store/files'), resolve('src/prueba/files.ts')],
    [resolve('src/connectors/client'), resolve('src/prueba/connectors.ts')],
  ]);
  return {
    name: 'browser-only',
    enforce: 'pre',
    resolveId(source, importer) {
      if (importer && source.startsWith('.')) return replacements.get(resolve(dirname(importer), source.replace(/\.ts$/, '')));
    },
    transformIndexHtml: {
      order: 'pre',
      handler: (html) => html
        .replace('Panel · Eden', 'Prueba · Eden')
        .replace('href="/favicon.png"', 'href="../public/favicon.png"')
        .replace(/<link rel="manifest"[^>]*>/, ''),
    },
    generateBundle() {
      for (const fileName of ['boot.js', 'apple-touch-icon.png']) {
        this.emitFile({ type: 'asset', fileName, source: readFileSync(resolve('public', fileName)) });
      }
    },
  };
}

/**
 * The build's version, in the code (__PANEL_VERSION__) and in dist/panel/version.json, so a copy of the panel left open
 * can tell that a newer build is deployed (panel/src/version.ts). Every deploy is a build, so each gets its own.
 */
function buildVersion(): Plugin {
  const version = new Date().toISOString();
  return {
    name: 'build-version',
    config: () => ({ define: { __PANEL_VERSION__: JSON.stringify(version) } }),
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'version.json', source: `${JSON.stringify({ version })}\n` });
    },
  };
}

type Project = { url: string; publishableKey: string; panelUrl?: string };

/**
 * Points the build at its Supabase project (projects.json) unless VITE_SUPABASE_URL is already set, by the shell or by
 * .env.local (npm run local:env, the local stack): Vercel's production build gets prod and its address, every other
 * build (Vercel previews, CI, a plain local build) staging. Vite reads VITE_* from process.env after this runs.
 */
function chooseProject(mode: string): void {
  if (loadEnv(mode, '.', 'VITE_').VITE_SUPABASE_URL) return;
  const projects = JSON.parse(readFileSync(new URL('./projects.json', import.meta.url), 'utf8')) as Record<'production' | 'staging', Project>;
  const p = process.env.VERCEL_ENV === 'production' ? projects.production : projects.staging;
  process.env.VITE_SUPABASE_URL = p.url;
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY = p.publishableKey;
  if (p.panelUrl) process.env.VITE_PANEL_URL = p.panelUrl;
}

// The panel is served under /panel/ beside her public site: the repository root's npm run build builds the site into
// dist/ and then this into dist/panel/.
export default defineConfig(({ mode }) => {
  const prueba = mode === 'prueba';
  if (!prueba) chooseProject(mode);
  return {
    base: prueba ? '/prueba/' : '/panel/',
    define: { 'import.meta.env.VITE_PRUEBA': JSON.stringify(prueba ? '1' : '0') },
    plugins: [prueba && browserOnly(), react(), tailwindcss(), securityPolicy(prueba ? undefined : loadEnv(mode, '.', 'VITE_').VITE_SUPABASE_URL, prueba), buildVersion()],
    build: { outDir: prueba ? '../dist/prueba' : '../dist/panel', emptyOutDir: true, copyPublicDir: !prueba },
    // The dev server also serves her site's fonts, which styles.css takes from the repository root's public/fonts.
    server: { fs: { allow: [searchForWorkspaceRoot(process.cwd()), resolve('../public/fonts'), resolve('../src/blog'), resolve('../src/assets')] } },
  };
});
