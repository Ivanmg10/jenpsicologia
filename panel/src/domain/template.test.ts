import { describe, expect, it } from 'vitest';
import { sampleSettings } from '../sample';
import { conceptOf, herNotes, logosInUse, reportConcept, templateOf, templatePresets, withPreset, withReportConcept } from './template';

describe('templateOf', () => {
  it('is her design until she saves her own', () => {
    expect(templateOf(sampleSettings)).toBe(templatePresets['su-diseno']);
    const own = { ...templatePresets.minima, headerLines: ['www.edenpsicologia.com'] };
    expect(templateOf({ template: own })).toBe(own);
  });
});

describe('withPreset', () => {
  it("takes the preset's look and keeps her own texts", () => {
    const hers = { ...templatePresets['su-diseno'], concepts: { online: 'Terapia online', inPerson: 'Terapia' }, headerLines: ['Colegiada MU05251'] };
    expect(withPreset(hers, 'clasica')).toEqual({ ...templatePresets.clasica, concepts: hers.concepts, headerLines: hers.headerLines });
  });
});

describe('conceptOf', () => {
  const hers = { ...templatePresets['su-diseno'], concepts: { online: 'Terapia online', inPerson: 'Terapia', report: 'Informe clínico' } };

  it("words a session by its modality and an informe by her informe concept, never by the informe's modality", () => {
    expect(conceptOf(hers, { modality: 'inPerson' })).toBe('Terapia');
    expect(conceptOf(hers, { kind: 'session', modality: 'online' })).toBe('Terapia online');
    expect(conceptOf(hers, { kind: 'report', modality: 'online' })).toBe('Informe clínico');
  });

  it('falls back to "Informe psicológico" on a design saved before informes', () => {
    const older = { ...hers, concepts: { online: 'Terapia online', inPerson: 'Terapia' } };
    expect(conceptOf(older, { kind: 'report', modality: 'inPerson' })).toBe(reportConcept);
    expect(withReportConcept(older).concepts.report).toBe(reportConcept);
    expect(withReportConcept(hers)).toBe(hers);
    expect(reportConcept).toBe('Informe psicológico');
  });
});

describe('logosInUse', () => {
  it('keeps her logo and every issued invoice logo, never a built-in one', () => {
    const template = { ...templatePresets['su-diseno'], logo: 'logo:A' };
    const invoices = [{ template: { ...template, logo: 'logo:B' } }, { template: templatePresets.clasica }, {}, { template: { ...template, logo: null } }];
    expect([...logosInUse(template, invoices)].sort()).toEqual(['logo:A', 'logo:B']);
    expect(logosInUse(templatePresets['su-diseno'], [])).toEqual(new Set());
  });
});

describe('templatePresets', () => {
  it('give every preset printable colours and her concepts', () => {
    for (const t of Object.values(templatePresets)) {
      for (const color of Object.values(t.colors)) expect(color).toMatch(/^#[0-9a-f]{6}$/);
      expect(t.concepts.online.trim() && t.concepts.inPerson.trim() && t.concepts.report?.trim()).toBeTruthy();
    }
  });

  it('keeps her exemption note with the asterisk her I.V.A. label points to', () => {
    expect(herNotes.startsWith('*')).toBe(true);
  });
});
