import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Link } from 'react-router';
import { builtinLogos } from '../../../documents/assets';
import { prepareLogo } from '../../../documents/logo';
import { drawFirstPage, latestOnly, previewInvoice, previewPdf } from '../../../documents/preview';
import { paymentMethodsOf } from '../../../domain/labels';
import { herNotes, logosInUse, presetNames, reportConcept, templatePresets, withPreset } from '../../../domain/template';
import type { InvoiceTemplate, TemplateFonts, TemplatePreset } from '../../../domain/types';
import { useData } from '../../../store';
import { Button, Field, Segmented, Switch } from '../../../ui';
import { sameValue } from '../fields';
import { Group, SaveBar, SectionCard, TextAreaField, useSettingsForm, Warn } from '../form';

// Ajustes > Plantilla de factura: her design (Su diseño) or a preset, every part of it editable, with the real PDF's
// first page beside the fields. Saved designs apply to invoices issued from then on; issued ones keep theirs.

const presets = Object.keys(templatePresets) as TemplatePreset[];

const colorFields: { key: keyof InvoiceTemplate['colors']; label: string }[] = [
  { key: 'band', label: 'Banda' },
  { key: 'accent', label: 'Factura y total' },
  { key: 'heading', label: 'Nombre y fecha' },
  { key: 'labels', label: 'Subtotal e IVA' },
];

// Her NIF and address and the patient's address are not here: every invoice prints them (RD 1619/2012 art. 6.1.d and e).
const shown: { key: keyof InvoiceTemplate['show']; label: string }[] = [
  { key: 'phone', label: 'Tu teléfono' },
  { key: 'email', label: 'Tu email' },
  { key: 'licence', label: 'Nº de colegiada' },
  { key: 'profession', label: 'Profesión' },
  { key: 'clientPhone', label: 'Teléfono del paciente' },
  { key: 'payment', label: 'Forma de pago' },
];

export function Plantilla() {
  const f = useSettingsForm('plantilla', ['template', 'logos', 'legalText']);
  const invoices = useData((d) => d.invoices);
  const template = f.value.template ?? templatePresets['su-diseno'];
  const logos = f.value.logos ?? {};
  const [logoError, setLogoError] = useState<string | null>(null);
  const set = (patch: Partial<InvoiceTemplate>) => f.set({ template: { ...template, ...patch } });
  const hers = { template: templatePresets['su-diseno'], legalText: herNotes };
  const isHers = sameValue({ template, legalText: f.value.legalText }, hers);
  // A design saved before informes has no informe concept yet: it shows, and saves, the default.
  const report = template.concepts.report ?? reportConcept;
  const missingConcept = !template.concepts.online.trim() || !template.concepts.inPerson.trim() || !report.trim();

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setLogoError(null);
    try {
      const { key, dataUrl } = await prepareLogo(file);
      f.set({ logos: { ...logos, [key]: dataUrl }, template: { ...template, logo: key } });
    } catch (error) {
      setLogoError(error instanceof Error ? error.message : 'No se pudo leer la imagen');
    }
  }

  function save() {
    const clean: InvoiceTemplate = {
      ...template,
      concepts: { online: template.concepts.online.trim(), inPerson: template.concepts.inPerson.trim(), report: report.trim() },
      headerLines: template.headerLines.map((l) => l.trim()).filter(Boolean),
    };
    // Only logos still in use stay: hers now, and every issued invoice's, which must keep printing as issued.
    const keep = logosInUse(clean, invoices);
    f.save({ template: clean, logos: Object.fromEntries(Object.entries(logos).filter(([key]) => keep.has(key))) });
  }

  const logoSrc = template.logo ? (builtinLogos[template.logo] ?? logos[template.logo]) : null;

  return (
    <SectionCard id="plantilla" title="Plantilla de factura">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(280px,420px)]">
        <div className="flex min-w-0 flex-col gap-6">
          <div role="group" aria-label="Diseño" className="grid grid-cols-3 gap-2 sm:gap-3">
            {presets.map((preset) => {
              const look = templatePresets[preset];
              const current = template.preset === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  aria-pressed={current}
                  onClick={() => f.set({ template: withPreset(template, preset) })}
                  className={`flex min-h-16 flex-col items-start gap-2 rounded-card border-2 bg-surface p-3 text-left ${current ? 'border-accent-ink' : 'border-line hover:bg-surface-2'}`}
                >
                  <span aria-hidden="true" className="flex gap-1">
                    {[look.colors.band, look.colors.heading, look.colors.labels].map((c, i) => (
                      <span key={i} className="size-4 rounded-full border border-line" style={{ background: c }} />
                    ))}
                  </span>
                  <span className="text-sm font-semibold text-ink sm:text-base">{presetNames[preset]}</span>
                </button>
              );
            })}
          </div>
          {!isHers && (
            <Button variant="outline" className="-mt-3 self-start" onClick={() => f.set(hers)}>
              Restaurar su diseño
            </Button>
          )}

          <Group title="Logo">
            <div className="flex flex-wrap items-center gap-3">
              <span className="flex h-20 w-28 items-center justify-center overflow-hidden rounded-control border border-line bg-logo-bg">
                {logoSrc ? <img src={logoSrc} alt="Logo de la factura" className="size-full object-contain p-1" /> : <span className="text-sm text-muted">Sin logo</span>}
              </span>
              <label className="inline-flex min-h-11 cursor-pointer items-center rounded-control border border-field px-4 text-ink focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent-ink hover:bg-surface-2">
                Cambiar logo
                <input type="file" accept="image/png,image/jpeg,image/webp" onChange={upload} className="sr-only" />
              </label>
              {template.logo && (
                <Button variant="ghost" onClick={() => set({ logo: null })}>
                  Quitar
                </Button>
              )}
            </div>
            {logoError && <Warn>{logoError}</Warn>}
          </Group>

          <Group title="Colores">
            <div className="grid grid-cols-2 gap-3">
              {colorFields.map(({ key, label }) => (
                <label key={key} htmlFor={`color-${key}`} className="flex flex-col gap-1.5">
                  <span className="text-sm text-ink-2">{label}</span>
                  <input
                    id={`color-${key}`}
                    type="color"
                    value={template.colors[key]}
                    onChange={(e) => set({ colors: { ...template.colors, [key]: e.target.value } })}
                    className="h-11 w-full cursor-pointer rounded-control border border-field bg-surface p-1"
                  />
                </label>
              ))}
            </div>
            <div className="grid gap-x-6 sm:grid-cols-2">
              <Switch id="tpl-band" label="Banda arriba" checked={template.show.band} onChange={(band) => set({ show: { ...template.show, band } })} />
              <Switch id="tpl-stripes" label="Filas en gris" checked={template.show.stripes} onChange={(stripes) => set({ show: { ...template.show, stripes } })} />
            </div>
          </Group>

          <Group title="Letra y líneas">
            <div className="flex flex-wrap gap-3">
              <Segmented<TemplateFonts>
                label="Letra"
                value={template.fonts}
                options={[
                  { value: 'raleway-roboto', label: 'Raleway y Roboto' },
                  { value: 'lora-figtree', label: 'Lora y Figtree' },
                ]}
                onChange={(fonts) => set({ fonts })}
              />
              <Segmented<InvoiceTemplate['lines']>
                label="Líneas"
                value={template.lines}
                options={[
                  { value: 'modality', label: 'Por modalidad' },
                  { value: 'session', label: 'Por sesión' },
                ]}
                onChange={(lines) => set({ lines })}
              />
            </div>
          </Group>

          <Group title="Textos">
            <div className="grid gap-4">
              <Field
                id="tpl-online"
                label="Concepto online"
                value={template.concepts.online}
                onChange={(e) => set({ concepts: { ...template.concepts, online: e.target.value } })}
              />
              <Field
                id="tpl-presencial"
                label="Concepto presencial"
                value={template.concepts.inPerson}
                onChange={(e) => set({ concepts: { ...template.concepts, inPerson: e.target.value } })}
              />
              <Field id="tpl-informe" label="Concepto informe" value={report} onChange={(e) => set({ concepts: { ...template.concepts, report: e.target.value } })} />
            </div>
            {missingConcept && <Warn>Escribe los conceptos</Warn>}
            <TextAreaField id="tpl-notas" label="Notas" value={f.value.legalText} onChange={(legalText) => f.set({ legalText })} />
            <TextAreaField
              id="tpl-lineas"
              label="Líneas bajo tu nombre"
              value={template.headerLines.join('\n')}
              onChange={(text) => set({ headerLines: text === '' ? [] : text.split('\n') })}
            />
          </Group>

          <Group title="Mostrar">
            <div className="grid gap-x-6 sm:grid-cols-2">
              {shown.map(({ key, label }) => (
                <Switch key={key} id={`tpl-${key}`} label={label} checked={template.show[key]} onChange={(on) => set({ show: { ...template.show, [key]: on } })} />
              ))}
            </div>
            <Link to="/ajustes/facturacion" className="inline-flex min-h-11 items-center self-start text-sm font-semibold text-accent-ink">
              Tus datos: Facturación
            </Link>
          </Group>
        </div>

        <div className="w-full max-w-[420px] justify-self-center max-lg:order-first lg:sticky lg:top-4 lg:self-start">
          <Preview template={template} legalText={f.value.legalText} logos={logos} />
        </div>
      </div>

      <SaveBar dirty={f.dirty} blocked={missingConcept} onSave={save} />
    </SectionCard>
  );
}

/** The real PDF's first page for an invented patient, redrawn as she edits (only the newest edit is drawn). */
function Preview({ template, legalText, logos }: { template: InvoiceTemplate; legalText: string; logos: Record<string, string> }) {
  const settings = useData((d) => d.settings);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [schedule] = useState(latestOnly);
  const [state, setState] = useState<'drawing' | 'ready' | 'error'>('drawing');

  useEffect(() => {
    const preview = previewInvoice(settings, { template, legalText });
    schedule(async () => {
      try {
        const bytes = await previewPdf(preview, { logos, methods: paymentMethodsOf(settings) });
        if (canvas.current) await drawFirstPage(canvas.current, bytes);
        setState('ready');
      } catch {
        setState('error');
      }
    });
  }, [settings, template, legalText, logos, schedule]);

  return (
    <figure className="flex flex-col gap-2">
      <canvas ref={canvas} role="img" aria-label="Vista previa de la factura" className="block aspect-[210/297] w-full rounded-lg border border-line shadow-card" />
      <figcaption aria-live="polite" className="text-center text-[13px] text-muted">
        {state === 'error' ? 'No se pudo dibujar la vista previa' : state === 'drawing' ? 'Preparando vista previa…' : 'Vista previa con un paciente inventado'}
      </figcaption>
    </figure>
  );
}
