# Edén Psicología

Sitio web de Jennifer Márquez García (Edén Psicología), construido con React + TypeScript + Vite + Tailwind CSS, listo para desplegar en Vercel.

## Estructura

```
src/
  components/   Secciones de la página (Navbar, Hero, Enfoque, Cuotas, Reviews, Contact, Footer, Reveal)
  hooks/        useTypewriter (animación del título), useInView (animación de aparición al hacer scroll)
  data/         Contenido editable del sitio (src/data/site.ts) — textos, tarifas, datos de contacto.
  assets/       Imágenes.
api/
  contact.ts    Función serverless de Vercel que envía el formulario de contacto por email (vía Resend).
```

Todo el contenido de texto vive en [src/data/site.ts](src/data/site.ts) para poder editarlo sin tocar los componentes.

## Desarrollo

```bash
npm install
npm run dev
```

> El formulario de contacto (`/api/contact`) es una función serverless de Vercel y **no funciona** con `npm run dev` (ese es solo el servidor de Vite). Para probarlo en local hace falta la [Vercel CLI](https://vercel.com/docs/cli): `npm i -g vercel` y luego `vercel dev`.

## Build

```bash
npm run build
npm run preview
```

## Tests

```bash
npm test              # corre toda la suite una vez
npm run test:watch    # modo watch
npm run test:coverage # con reporte de cobertura
```

Usa [Vitest](https://vitest.dev) + [Testing Library](https://testing-library.com). Hay tests para cada componente/sección, los hooks (`useTypewriter`, `useInView`), el punto de entrada (`main.tsx`, scroll-to-top) y la función serverless de contacto (`api/contact.ts`), incluida su lógica de validación/seguridad.

## Despliegue en Vercel

El proyecto es un Vite estándar, Vercel lo detecta automáticamente:

- Framework: Vite
- Build command: `npm run build`
- Output directory: `dist`

Incluye `vercel.json` con un rewrite para que la navegación por ancla (`#inicio`, `#cuotas`, etc.) funcione bien en producción, excluyendo explícitamente `/api/*` para no pisar la función de contacto.

### Configurar el envío de emails del formulario de contacto

El formulario usa [Resend](https://resend.com) para enviar el email. Pasos:

1. Crear una cuenta gratuita en [resend.com](https://resend.com).
2. Generar una API key en el dashboard (Menú → API Keys).
3. En el proyecto de Vercel: **Settings → Environment Variables**, agregar:
   - `RESEND_API_KEY` — la key generada en el paso 2.
   - `CONTACT_TO_EMAIL` — el email donde deben llegar los mensajes (`jenmarquezpsicologia@gmail.com`).
4. Volver a desplegar (o el próximo deploy ya las toma).

Mientras no se verifique un dominio propio en Resend, los emails se envían desde `onboarding@resend.dev` (dirección de pruebas que da Resend, funciona sin configuración adicional). Cuando quieran usar un remitente con el dominio propio, hay que verificar el dominio en Resend y cambiar el `from` en `api/contact.ts`.

Ver `.env.example` para la referencia de las variables necesarias.

### Seguridad

- El formulario de contacto valida y sanea los campos en el servidor (largo máximo, formato de email, se quitan saltos de línea para evitar inyección de cabeceras), y tiene un honeypot invisible (`company`) para descartar envíos de bots sin que sepan que fueron bloqueados.
- Nada de las credenciales (`RESEND_API_KEY`) llega nunca al navegador — vive solo como variable de entorno server-side, y `.env` está en `.gitignore`.
- `vercel.json` agrega cabeceras de seguridad (CSP, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`) a todas las respuestas.
- No hay rate-limiting real en `/api/contact` (los serverless functions de Vercel son stateless, así que un contador en memoria no sirve entre invocaciones). Si el formulario empieza a recibir spam, lo más simple es sumar [Cloudflare Turnstile](https://developers.cloudflare.com/turnstile/) (gratis) al formulario, o usar Vercel Firewall / Attack Challenge Mode.

## Próximos pasos

- Reemplazar la foto del Hero (`src/assets/jennifer-hero.jpg`) si se consigue una definitiva.
- Configurar `RESEND_API_KEY` y `CONTACT_TO_EMAIL` en Vercel para que el formulario de contacto envíe emails de verdad.
- Registrar el dominio propio y conectarlo en Vercel cuando el sitio esté listo para publicarse.
