# Eden Psicología

Sitio web de Jennifer Márquez García (Eden Psicología), construido con React + TypeScript + Vite + Tailwind CSS, listo para desplegar en Vercel.

## Estructura

```
src/
  App.tsx       Qué página se pinta en cada dirección: /, /presentacion, /terapias, /blog, /blog/<entrada> y las legales.
  components/   Barra superior, páginas (Paginas) y secciones (Proceso, Cuotas, Reviews, Faq, Contact, Footer…)
  blog/         Lista y entradas del blog, y su modelo de datos (compartido con el panel)
  hooks/        Movimiento al hacer scroll, título y descripción de cada página, media queries
  data/         Contenido editable del sitio (src/data/site.ts) — textos, tarifas, datos de contacto.
  rediseno.css  Estilos de la web pública.
  assets/       Imágenes.
api/
  contact.ts    Función serverless de Vercel que envía el formulario de contacto por email (vía Resend).
```

Todo el contenido de texto vive en [src/data/site.ts](src/data/site.ts) para poder editarlo sin tocar los componentes.

## Panel

`panel/` es el panel privado de Jennifer en https://edenpsicologia.com/panel (pacientes, sesiones, facturas). Es un
proyecto aparte, con sus propias dependencias y tests: `npm run build` construye la web y después el panel en
`dist/panel/`. Detalles en [panel/README.md](panel/README.md).

## Blog y vista previa

El blog aún no guarda en la base de datos: en producción `/blog` sale vacío y el panel no muestra la pestaña Blog. Para
probarlo, las vistas previas de Vercel (y `PRUEBA=1 npm run build` en local) añaden `/prueba/`, una copia del panel sin
cuenta y con pacientes inventados. Lo que se publica en `/prueba/blog` sale en `/blog` del mismo navegador y en ningún
otro sitio. Si se edita en dos pestañas a la vez, queda lo último que se guarde.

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

Usa [Vitest](https://vitest.dev) + [Testing Library](https://testing-library.com). Hay tests para cada componente/sección, el blog, el punto de entrada y la función serverless de contacto (`api/contact.ts`), incluida su lógica de validación/seguridad.

## Despliegue en Vercel

El proyecto es un Vite estándar, Vercel lo detecta automáticamente:

- Framework: Vite
- Build command: `npm run build`
- Output directory: `dist`

Incluye `vercel.json` con un rewrite para que cada página (`/terapias`, `/blog/<entrada>`, etc.) se pueda abrir directamente, excluyendo explícitamente `/api/*` para no pisar la función de contacto.

### Configurar el envío de emails del formulario de contacto

El formulario usa [Resend](https://resend.com) para enviar el email. Pasos:

1. Crear una cuenta gratuita en [resend.com](https://resend.com).
2. Generar una API key en el dashboard (Menú → API Keys).
3. (Opcional) Para activar Cloudflare Turnstile, crear un widget para el dominio y agregar estas variables en Vercel **Settings → Environment Variables** (Production y Preview):
   - `RESEND_API_KEY` — la key generada en el paso 2.
   - `CONTACT_TO_EMAIL` — el email donde deben llegar los mensajes (`jenmarquezpsicologia@gmail.com`).
   - `VITE_TURNSTILE_SITE_KEY` — clave pública del widget (se incluye en el navegador).
   - `TURNSTILE_SECRET_KEY` — clave secreta para validación server-side (nunca usar el prefijo `VITE_`).
4. Volver a desplegar si se cambian las variables. Sin estas claves, el formulario conserva el envío anterior y solo cuenta con el honeypot.

Los emails se envían desde `contacto@edenpsicologia.com`, con el dominio `edenpsicologia.com` verificado en Resend (región eu-west-1, registros DNS en Cloudflare). Como el dominio está verificado, `CONTACT_TO_EMAIL` puede ser cualquier dirección.

Ver `.env.example` para la referencia de las variables necesarias.

### Seguridad

- El formulario valida y sanea los campos en el servidor, limita el cuerpo a 32 KiB, y mantiene un honeypot invisible (`company`). Si Turnstile está configurado, `/api/contact` valida el token server-side; si no, mantiene el comportamiento original.
- Las credenciales `RESEND_API_KEY` y `TURNSTILE_SECRET_KEY` viven solo en variables server-side; solo `VITE_TURNSTILE_SITE_KEY` (pública) llega al navegador. `.env` está en `.gitignore`.
- `vercel.json` agrega cabeceras de seguridad (CSP, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`) a todas las respuestas; en `/panel` la CSP la pone el propio panel, que se sirve desde su despliegue en Vercel.
- Turnstile reduce envíos automatizados, pero **no sustituye un límite de solicitudes**. En Vercel **Security → Firewall → Custom Rules**, configura una regla `Rate Limit` para `POST` y la ruta `/api/contact`, agrupada por IP (punto de partida: ventana fija de 10 solicitudes cada 10 minutos). Revísala por falsos positivos y publícala desde el panel; no usar contadores en memoria en funciones serverless.
- El aviso junto al formulario explica finalidad, campos y proveedores técnicos, y recomienda no enviar datos clínicos. Antes de publicar, completa la política de privacidad con la base jurídica, el plazo de conservación y la información de transferencias aplicable.

## Próximos pasos

- Configurar `RESEND_API_KEY` y `CONTACT_TO_EMAIL` en Vercel para que el formulario de contacto envíe emails de verdad.
- Registrar el dominio propio y conectarlo en Vercel cuando el sitio esté listo para publicarse.
