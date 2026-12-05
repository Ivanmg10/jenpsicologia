import { strToU8, unzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { registerInvoices } from '../../domain/verifactu';
import { seed } from '../../store/seed';
import { backupProblem, backupZip, documentPaths, patientsCsv, readBackup, sessionsCsv, toCsv } from './backup';

const data = seed(new Date(2026, 10, 23));

describe('backup', () => {
  it('restores exactly what it saved, from the ZIP or the JSON inside it', () => {
    const { name, bytes } = backupZip(data, '2026-11-23');
    expect(name).toBe('eden-copia-2026-11-23.zip');
    expect(readBackup(bytes)).toEqual(data);
    const files = unzipSync(bytes);
    expect(Object.keys(files).sort()).toEqual(['eden-copia-2026-11-23.json', 'pacientes.csv', 'sesiones.csv']);
    expect(readBackup(files['eden-copia-2026-11-23.json'])).toEqual(data);
  });

  it('refuses anything that is not a copy of the panel', () => {
    expect(() => readBackup(strToU8('hola'))).toThrow('No es una copia del panel');
    expect(() => readBackup(strToU8(JSON.stringify({ ...data, version: 2 })))).toThrow('No es una copia del panel');
    expect(() => readBackup(strToU8(JSON.stringify({ ...data, sessions: null })))).toThrow('No es una copia del panel');
    expect(() => readBackup(zipSync({ 'notas.txt': strToU8('x') }))).toThrow('No es una copia del panel');
  });

  it('writes CSVs a Spanish spreadsheet opens', () => {
    expect(toCsv([['a', 'b;c', 'd"e'], [1, null, 'x\ny']])).toBe('\uFEFFa;"b;c";"d""e"\r\n1;;"x\ny"\r\n');
    const patients = patientsCsv(data).split('\r\n');
    expect(patients[0]).toMatch(/^\uFEFFNúmero;Nombre;Estado;DNI/);
    expect(patients).toHaveLength(data.patients.length + 2);
    expect(patients[1]).toContain('Lucía Fernández Ortega;Activo;11111111H;Online;60,00;Transferencia');
    expect(patients.find((row) => row.includes('Elena'))).toContain(';Seguimiento;');
    expect(patients.find((row) => row.includes('Irene'))).toContain(';Fin tratamiento;');
    const sessions = sessionsCsv(data).split('\r\n');
    expect(sessions).toHaveLength(data.sessions.length + 2);
    expect(sessions.slice(1, -1).every((row) => /^\d{4}-\d{2}-\d{2};\d{2}:\d{2};[^;]+;/.test(row))).toBe(true);
    expect(sessions[0]).toMatch(/^\uFEFFFecha;Hora;Paciente;Tipo;Modalidad/);
    const withReport = sessionsCsv({ ...data, sessions: [{ ...data.sessions[0], id: 'inf', kind: 'report' as const, time: '' }] }).split('\r\n');
    expect(withReport[1].split(';')[3]).toBe('Informe');
  });
});

describe('backup documents', () => {
  const [lucia, other] = data.patients;
  const doc = (patientId: string, name: string, byte: number) => ({ patientId, name, bytes: new Uint8Array([byte, byte, byte]) });

  it('puts every document under documentos/<patient name>/, and an import reads only the data', () => {
    const documents = [doc(lucia.id, 'consentimiento.pdf', 1), doc(lucia.id, 'consentimiento.pdf', 2), doc(other.id, 'foto.jpg', 3)];
    const { bytes } = backupZip(data, '2026-11-23', documents);
    const files = unzipSync(bytes);
    expect(Object.keys(files).filter((name) => name.startsWith('documentos/')).sort()).toEqual(
      [`documentos/${lucia.name}/consentimiento (2).pdf`, `documentos/${lucia.name}/consentimiento.pdf`, `documentos/${other.name}/foto.jpg`].sort(),
    );
    expect([...files[`documentos/${lucia.name}/consentimiento (2).pdf`]]).toEqual([2, 2, 2]);
    expect(readBackup(bytes)).toEqual(data);
  });

  it('tells apart two patients with one name, and keeps a folder whose patient is gone', () => {
    const twin = { ...lucia, id: 'twin', number: 99 };
    expect(documentPaths([lucia, twin], [doc(lucia.id, 'a.pdf', 1), doc('twin', 'a.pdf', 1), doc('borrado', 'b/c.pdf', 1)])).toEqual([
      `documentos/${lucia.name} (${lucia.number})/a.pdf`,
      `documentos/${lucia.name} (99)/a.pdf`,
      'documentos/Sin ficha borrado/b-c.pdf',
    ]);
  });
});

describe('backupProblem', () => {
  it('refuses a copy whose invoices were never registered (the test version’s sample history)', async () => {
    expect(data.invoices.length).toBeGreaterThan(0);
    expect(await backupProblem(data)).toMatch(/sin registro VeriFactu/);
  });

  it('accepts a copy with its whole chain, and one with no invoices', async () => {
    const now = new Date(2026, 10, 23);
    const { invoices, state } = await registerInvoices(data.verifactu, data.invoices, data.settings, now);
    expect(await backupProblem({ ...data, invoices, verifactu: state })).toBeNull();
    expect(await backupProblem({ ...data, invoices: [] })).toBeNull();
  });

  it('refuses a copy whose chain was altered', async () => {
    const now = new Date(2026, 10, 23);
    const { invoices, state } = await registerInvoices(data.verifactu, data.invoices, data.settings, now);
    const [first, ...rest] = state.records;
    const altered = { ...first, ImporteTotal: '1.00' };
    expect(await backupProblem({ ...data, invoices, verifactu: { ...state, records: [altered, ...rest] } })).toMatch(/dañado/);
  });
});
