// Vite's types (asset imports, import.meta.env) for the panel only: api/ and middleware.ts share tsconfig.json, and
// Vercel compiles them with its compilerOptions, where a "types": ["vite/client"] entry failed with TS2688.
/// <reference types="vite/client" />

/** The build's version (vite.config.ts), which /panel/version.json repeats for the deployed build (src/version.ts). */
declare const __PANEL_VERSION__: string;
