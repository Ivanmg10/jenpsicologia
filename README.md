# Sitio web — Psicóloga

Landing page construida con React + TypeScript + Vite + Tailwind CSS, lista para desplegar en Vercel.

## Estructura

```
src/
  components/   Secciones y piezas de UI (Navbar, Hero, About, Services, Testimonials, Contact, Footer)
  pages/        Páginas (Home). Preparado con react-router-dom para agregar más páginas.
  data/         Contenido editable del sitio (src/data/site.ts) — textos, servicios, testimonios, datos de contacto.
  assets/       Imágenes y otros recursos estáticos.
```

Todo el contenido de texto (nombre, servicios, testimonios, datos de contacto) vive en [src/data/site.ts](src/data/site.ts) para poder editarlo fácilmente sin tocar los componentes.

## Desarrollo

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
npm run preview
```

## Despliegue en Vercel

El proyecto es un Vite estándar, Vercel lo detecta automáticamente:

- Framework: Vite
- Build command: `npm run build`
- Output directory: `dist`

Incluye `vercel.json` con un rewrite para que las rutas del cliente (react-router-dom) funcionen correctamente en producción.

## Próximos pasos

- Reemplazar el contenido de ejemplo en `src/data/site.ts` por la información real.
- Agregar fotos reales en `src/assets` y reemplazar los placeholders de imagen.
- Conectar el formulario de contacto a un servicio real de envío (Formspree, Resend, función serverless de Vercel, etc.).
