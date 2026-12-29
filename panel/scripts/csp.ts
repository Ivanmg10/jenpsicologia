// The panel page's Content-Security-Policy, written into dist/panel/index.html by the build (vite.config.ts) with the
// Supabase project that build talks to (VITE_SUPABASE_URL), so a production build allows only prod and a preview only
// staging. The panel calls no other service itself: Google and Notion are reached by the Edge Functions on that origin.
// frame-ancestors cannot be set from a page, so vercel.json sends it as a header with the others.

export function contentSecurityPolicy(supabaseUrl?: string): string {
  const api = supabaseUrl ? new URL(supabaseUrl).origin : '';
  // Realtime: the same host over WebSocket.
  const realtime = api.replace(/^http/, 'ws');
  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    // Her uploaded logos and the tax QR are data URLs; the template preview and downloads use blob URLs.
    "img-src 'self' data: blob:",
    "font-src 'self'",
    api ? `connect-src 'self' ${api} ${realtime}` : "connect-src 'self'",
    // The pdf.js worker of the template preview and the service worker.
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');
}
