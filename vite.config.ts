import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { configDefaults, defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  define: {
    'import.meta.env.VITE_PRUEBA': JSON.stringify(
      process.env.PRUEBA === '1' || process.env.VERCEL_ENV === 'preview' ? '1' : '',
    ),
  },
  plugins: [react(), tailwindcss()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.ts',
    css: true,
    // panel/ is its own project, with its own dependencies and tests (npm test --prefix panel).
    exclude: [...configDefaults.exclude, 'panel/**'],
  },
})
