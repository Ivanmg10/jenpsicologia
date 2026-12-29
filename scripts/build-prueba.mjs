import { execSync } from 'node:child_process'

if (process.env.PRUEBA === '1' || process.env.VERCEL_ENV === 'preview') {
  execSync('npm run build:prueba', { stdio: 'inherit' })
}
