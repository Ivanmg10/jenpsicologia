import { lazy, Suspense } from 'react';
import { createBrowserRouter, Navigate } from 'react-router';
import { More } from './More';
import { Acceso } from './pages/acceso/Acceso';
import { Ajustes } from './pages/ajustes/Ajustes';
import { Ayuda } from './pages/ayuda/Ayuda';
import { Bienvenida } from './pages/bienvenida/Bienvenida';
import { Calendario } from './pages/ajustes/Calendario';
import { Notion } from './pages/ajustes/Notion';
import { CerrarMes } from './pages/facturas/CerrarMes';
import { Facturas } from './pages/facturas/Facturas';
import { Rectificar } from './pages/facturas/Rectificar';
import { Hoy } from './pages/hoy/Hoy';
import { Ingresos } from './pages/ingresos/Ingresos';
import { Paciente } from './pages/pacientes/Paciente';
import { Pacientes } from './pages/pacientes/Pacientes';
import { NewSession } from './pages/sesiones/NewSession';
import { Sesiones } from './pages/sesiones/Sesiones';
import { Shell } from './Shell';

const Blog = import.meta.env.VITE_PRUEBA === '1' ? lazy(() => import('./pages/blog/Blog')) : null;

// Every screen has a fixed slot here so parallel work only edits its own page files.
export const router = createBrowserRouter(
  [
    { path: 'acceso', element: <Acceso /> },
    {
      element: <Shell />,
      children: [
        { index: true, element: <Navigate to="hoy" replace /> },
        { path: 'hoy', element: <Hoy /> },
        { path: 'sesiones', element: <Sesiones /> },
        { path: 'sesiones/nueva', element: <NewSession /> },
        { path: 'pacientes', element: <Pacientes /> },
        { path: 'pacientes/:id', element: <Paciente /> },
        { path: 'facturas', element: <Facturas /> },
        { path: 'facturas/cerrar/:month', element: <CerrarMes /> },
        { path: 'facturas/:id/rectificar', element: <Rectificar /> },
        { path: 'ayuda', element: <Ayuda /> },
        { path: 'bienvenida', element: <Bienvenida /> },
        { path: 'ingresos', element: <Ingresos /> },
        ...(Blog ? [{ path: 'blog/:id?', element: <Suspense><Blog /></Suspense> }] : []),
        { path: 'ajustes', element: <Ajustes /> },
        { path: 'ajustes/conexiones/notion', element: <Notion /> },
        { path: 'ajustes/conexiones/calendario', element: <Calendario /> },
        { path: 'ajustes/:section', element: <Ajustes /> },
        { path: 'mas', element: <More /> },
      ],
    },
    { path: '*', element: <Navigate to="/hoy" replace /> },
  ],
  // Without the trailing slash, or /panel itself would match nothing.
  { basename: import.meta.env.BASE_URL.replace(/\/$/, '') },
);
