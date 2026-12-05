import { strToU8, zipSync } from 'fflate';
import { useEffect, useState } from 'react';
import { saveFile } from '../../documents/save';
import { exportFiles, invoiceIdOf, madridDate, verifyChain, declaracionResponsable, type ChainCheck, type VerifactuRecord, type VerifactuState } from '../../domain/verifactu';
import { dateShort } from '../../format';
import { useData } from '../../store';
import { Button, Card, Chip } from '../../ui';

// Ajustes > VeriFactu: where the tax-office records stand, their export, and the producer's declaración responsable
// (which Orden HAC/1177/2024 art. 15.3 requires to be readable inside the system).

type Check = ChainCheck | { ok: false; reason: 'unavailable' } | null;

function chainChip(check: Check, count: number) {
  if (count === 0) return <span className="text-ink-2">Vacía</span>;
  if (check === null) return <Chip>Comprobando…</Chip>;
  if (check.ok) return <Chip tone="ok">Cadena verificada</Chip>;
  const text = {
    huella: `Registro ${'index' in check ? check.index + 1 : ''} alterado`,
    link: `Cadena rota en el registro ${'index' in check ? check.index + 1 : ''}`,
    last: 'Falta el último registro',
    unavailable: 'No se puede comprobar aquí',
  }[check.reason];
  return <Chip tone="miss">{text}</Chip>;
}

/** What happens to her records now, in one line. */
function modeLine(mode: VerifactuState['mode']) {
  if (mode === 'production') return <Chip tone="ok">Enviando a Hacienda</Chip>;
  if (mode === 'test') return <Chip tone="warn">Prueba (no se envía a Hacienda)</Chip>;
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <Chip tone="ok">Registro activo</Chip>
      <span className="text-sm text-ink-2">Envío a Hacienda sin activar (obligatorio desde el 1/7/2027)</span>
    </span>
  );
}

function lastRecordText(record: VerifactuRecord | undefined): string {
  if (!record) return 'Ninguno';
  const number = invoiceIdOf(record).NumSerieFactura;
  const at = record.FechaHoraHusoGenRegistro;
  return `${number}${record.tipo === 'anulacion' ? ' (anulación)' : ''} · ${dateShort(at.slice(0, 10))} ${at.slice(11, 16)}`;
}

// fflate is in the main bundle already (the backup in Datos zips with it), so it is imported statically.
function exportRecords(records: VerifactuRecord[]): void {
  const date = madridDate(new Date());
  const files = exportFiles(records, date);
  if (files.length === 1) return saveFile(strToU8(files[0].xml) as Uint8Array<ArrayBuffer>, files[0].name, 'application/xml');
  const zip = zipSync(Object.fromEntries(files.map((f) => [f.name, strToU8(f.xml)]))) as Uint8Array<ArrayBuffer>;
  saveFile(zip, `verifactu-registros-${date}.zip`, 'application/zip');
}

export function VerifactuSection() {
  const verifactu = useData((d) => d.verifactu);
  const [check, setCheck] = useState<Check>(null);

  useEffect(() => {
    let current = true;
    setCheck(null);
    verifyChain(verifactu).then(
      (result) => current && setCheck(result),
      // Web Crypto is missing outside https: say so instead of claiming a result.
      () => current && setCheck({ ok: false, reason: 'unavailable' }),
    );
    return () => {
      current = false;
    };
  }, [verifactu]);

  const { records, mode } = verifactu;
  const declaracion = declaracionResponsable();

  return (
    <Card title="VeriFactu">
      <div className="flex flex-col gap-5 px-6 pb-6">
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-3 sm:gap-x-6">
          <dt className="text-sm font-semibold text-ink-2">Estado</dt>
          <dd>{modeLine(mode)}</dd>
          <dt className="text-sm font-semibold text-ink-2">Registros</dt>
          <dd className="tabular-nums">{records.length}</dd>
          <dt className="text-sm font-semibold text-ink-2">Último registro</dt>
          <dd className="tabular-nums">{lastRecordText(records.at(-1))}</dd>
          <dt className="text-sm font-semibold text-ink-2">Cadena</dt>
          <dd aria-live="polite">{chainChip(check, records.length)}</dd>
        </dl>

        <div>
          <Button onClick={() => exportRecords(records)} disabled={records.length === 0}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
            </svg>
            Exportar registros (XML)
          </Button>
        </div>

        <details className="group border-t border-line-soft pt-3">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-control font-semibold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-ink [&::-webkit-details-marker]:hidden">
            Declaración responsable
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="text-ink-2 group-open:rotate-180">
              <path d="M6 9l6 6 6-6" />
            </svg>
          </summary>
          <article className="mt-2 flex flex-col gap-3 rounded-control bg-surface-2 p-4 text-sm">
            <h3 className="font-semibold tracking-wide text-ink">{declaracion.titulo}</h3>
            <dl className="flex flex-col gap-3">
              {declaracion.apartados.map(([descripcion, valor]) => (
                <div key={descripcion}>
                  <dt className="text-ink-2">{descripcion}</dt>
                  <dd className="text-ink">{valor}</dd>
                </div>
              ))}
            </dl>
          </article>
        </details>
      </div>
    </Card>
  );
}
