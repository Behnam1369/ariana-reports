import { createRequire } from 'node:module';
import { decodePDFRawStream, PDFDocument, PDFRawStream } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { fromBase64, installTimerShim, renderReport, toBase64 } from '../src/headless';
import { invoiceTemplate } from './fixtures/invoice';
import { drawnTexts, vazirmatnBytes } from './export/helpers';
import { band, text, tpl } from './layout/helpers';
// jszip is exceljs's own dependency, so resolve it from there instead of adding one.
const requireFromExcelJs = createRequire(createRequire(import.meta.url).resolve('exceljs'));
const JSZip = requireFromExcelJs('jszip') as { loadAsync(b: Uint8Array): Promise<{ file(n: string): { async(t: 'string'): Promise<string> } }> };
const one = (...t: ReturnType<typeof text>[]) => tpl({ body: [{ kind: 'band', ...band(100, t) }] });

describe('headless', () => {
  it('installs the timer shim only when setTimeout is missing', async () => {
    const g: Record<string, unknown> = {};
    installTimerShim(g);
    const ran: string[] = [];
    (g.setTimeout as (f: () => void, ms: number) => number)(() => ran.push('a'), 1000);
    const id = (g.setTimeout as (f: () => void) => number)(() => ran.push('b'));
    (g.clearTimeout as (i: number) => void)(id);
    await Promise.resolve();
    await Promise.resolve();
    expect(ran).toEqual(['a']);

    const own = () => 1;
    const h: Record<string, unknown> = { setTimeout: own };
    installTimerShim(h);
    expect(h.setTimeout).toBe(own);
  });

  it('round-trips base64 for every remainder length', () => {
    for (let n = 0; n < 8; n++) {
      const bytes = Uint8Array.from({ length: n }, (_, i) => (i * 97 + 200) & 255);
      expect(fromBase64(toBase64(bytes))).toEqual(bytes);
      expect(toBase64(bytes)).toBe(Buffer.from(bytes).toString('base64'));
    }
    expect(() => fromBase64('a$b=')).toThrow();
  });

  it('renders pdf and xlsx bytes', async () => {
    const base = { template: invoiceTemplate(), data: {}, params: {} };
    const pdf = await renderReport({ ...base, format: 'pdf' });
    expect(new TextDecoder().decode(pdf.slice(0, 4))).toBe('%PDF');
    const xlsx = await renderReport({ ...base, format: 'xlsx' });
    expect(new TextDecoder().decode(xlsx.slice(0, 2))).toBe('PK');
  });
});
describe('headless content', () => {
  it('writes the template text into the pdf', async () => {
    const pdf = await renderReport({ template: one(text('Hello {{ params.who }}')), data: {}, params: { who: 'World' }, format: 'pdf' });
    expect(new TextDecoder().decode(pdf.slice(0, 4))).toBe('%PDF');
    const doc = await PDFDocument.load(pdf, { updateMetadata: false });
    expect(drawnTexts(doc.getPage(0)).map((t) => t.text)).toEqual(['Hello World']);
  });
  it('writes the cell values into the xlsx sheet xml', async () => {
    const xlsx = await renderReport({ template: one(text('Hello {{ params.who }}')), data: {}, params: { who: 'World' }, format: 'xlsx' });
    const zip = await JSZip.loadAsync(xlsx);
    const sheet = await zip.file('xl/worksheets/sheet1.xml').async('string');
    // exceljs stores strings in sharedStrings.xml and references them from the sheet.
    const strings = await zip.file('xl/sharedStrings.xml').async('string');
    expect(sheet).toContain('<c ');
    expect(strings).toContain('Hello World');
  });
  it('embeds a TTF font for Persian text in the pdf and keeps it in the xlsx', async () => {
    const template = one(text('سلام {{ params.n }}', { style: { fontFamily: 'Vazirmatn' } }));
    const base = { template, data: {}, params: { n: 'دنیا' }, fonts: [{ family: 'Vazirmatn', data: vazirmatnBytes() }] };
    const pdf = await renderReport({ ...base, format: 'pdf' });
    const doc = await PDFDocument.load(pdf, { updateMetadata: false });
    // The font program and its ToUnicode map are decoded streams; the map lists U+0633 (س).
    const streams = doc.context.enumerateIndirectObjects().flatMap(([, o]) =>
      o instanceof PDFRawStream ? [new TextDecoder('latin1').decode(decodePDFRawStream(o).decode())] : [],
    );
    expect(streams.some((s) => s.includes('beginbfchar') && /<0633>/i.test(s))).toBe(true);
    const zip = await JSZip.loadAsync(await renderReport({ ...base, format: 'xlsx' }));
    expect(await zip.file('xl/sharedStrings.xml').async('string')).toContain('سلام دنیا');
  });
});
describe('main entry', () => {
  it('exports renderReport and the base64 helpers', async () => {
    const m = await import('../src/index');
    expect(m.renderReport).toBe(renderReport);
    expect(m.toBase64).toBe(toBase64);
    expect(m.fromBase64).toBe(fromBase64);
  });
});
