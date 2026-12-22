import { Link } from 'react-router';
import { Icon } from '../../Icon';
import { PageTitle } from '../../PageTitle';

const howTos: { title: string; steps: string; to: string; place: string }[] = [
  { title: 'Cerrar el mes', steps: 'En Facturas, Preparar facturas. Revisa los avisos y pulsa Emitir.', to: '/facturas', place: 'Facturas' },
  { title: 'Exportar el trimestre', steps: 'En Facturas, Exportar trimestre. Es un ZIP con los PDF y un resumen para tu asesora.', to: '/facturas', place: 'Facturas' },
  { title: 'Cambiar la plantilla', steps: 'En Ajustes, Plantilla de factura. Lo que cambies sale en las facturas nuevas.', to: '/ajustes/plantilla', place: 'Plantilla' },
  { title: 'Rectificar una factura', steps: 'En Facturas, Rectificar junto a la factura. Corrige los datos y emite: la original se guarda.', to: '/facturas', place: 'Facturas' },
  { title: 'Conectar el calendario', steps: 'En Ajustes, Conexiones, Google Calendar. Tus sesiones irán solas a tu calendario.', to: '/ajustes/conexiones/calendario', place: 'Calendario' },
  { title: 'Hacer una copia', steps: 'En Ajustes, Datos y copia, Descargar todo. Guárdala fuera del móvil. El aviso sale cada mes en la pantalla Hoy.', to: '/ajustes/datos', place: 'Datos y copia' },
];

/** /ayuda: six two-line how-tos, each with a link to the place it happens. */
export function Ayuda() {
  return (
    <>
      <PageTitle title="Ayuda" />
      <ul className="grid gap-4 sm:grid-cols-2">
        {howTos.map((h) => (
          <li key={h.title} className="flex flex-col gap-2 rounded-card border border-line bg-surface px-6 py-5 shadow-card">
            <h2 className="font-serif text-[20px] leading-tight font-medium text-ink">{h.title}</h2>
            <p className="text-ink-2">{h.steps}</p>
            <Link to={h.to} className="inline-flex min-h-11 items-center gap-1 self-start font-semibold">
              Ir a {h.place}
              <Icon name="chevron" size={18} />
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
