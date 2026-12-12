import { createFontMeasurer, decodeDataUri, exportExcel, exportPdf, type FontRegistration } from './export';
import { generateReport } from './layout';
import type { ReportTemplate } from './model/types';

/** Installs setTimeout/clearTimeout on `g` only when missing (exceljs needs them in bare JS engines). */
// shortcut: delays are ignored, enough for one-shot rendering; upgrade if a feature needs real timing
export function installTimerShim(g: Record<string, unknown> = globalThis as unknown as Record<string, unknown>): void {
  if (typeof g.setTimeout === 'function') return;
  const cancelled = new Set<number>();
  let next = 1;
  g.setTimeout = (fn: (...a: unknown[]) => void, _ms?: number, ...args: unknown[]): number => {
    const id = next++;
    void Promise.resolve().then(() => {
      if (!cancelled.delete(id)) fn(...args);
    });
    return id;
  };
  g.clearTimeout = (id: number): void => {
    if (id < next) cancelled.add(id);
  };
}
installTimerShim();

export interface RenderReportOptions {
  template: ReportTemplate | string;
  data: unknown;
  params?: Record<string, unknown>;
  /** Font bytes, embedded in the PDF and used to measure text. */
  fonts?: FontRegistration[];
  /** Image bytes keyed by the `src` a template uses. Data URIs work without an entry. No network access. */
  images?: Record<string, Uint8Array | ArrayBuffer>;
  format: 'pdf' | 'xlsx';
  locale?: string;
}

/** Renders a report to PDF or XLSX bytes without `fetch`, for server and sandbox use. */
export async function renderReport(o: RenderReportOptions): Promise<Uint8Array> {
  const measurer = o.fonts?.length ? await createFontMeasurer(o.fonts) : undefined;
  const doc = generateReport(o.template, o.data, { params: o.params, locale: o.locale, measurer });
  const images = o.images ?? {};
  // Unknown sources resolve to null (skipped with a warning), never to a network call.
  const loadImage = async (src: string) => images[src] ?? (src.startsWith('data:') ? decodeDataUri(src) : null);
  if (o.format === 'pdf') return exportPdf(doc, { fonts: o.fonts, loadImage });
  if (o.format === 'xlsx') return exportExcel(doc, { loadImage });
  throw new Error(`Unsupported format: ${String(o.format)}`);
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Base64 without `btoa`/`Buffer`, so it works in any JS engine. */
export function toBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = ((bytes[i] ?? 0) << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out += B64.charAt((n >> 18) & 63) + B64.charAt((n >> 12) & 63);
    out += i + 1 < bytes.length ? B64.charAt((n >> 6) & 63) : '=';
    out += i + 2 < bytes.length ? B64.charAt(n & 63) : '=';
  }
  return out;
}

export function fromBase64(text: string): Uint8Array {
  const s = text.replace(/\s+/g, '').replace(/=+$/, '');
  if (/[^A-Za-z0-9+/]/.test(s) || s.length % 4 === 1) throw new Error('Invalid base64');
  const out = new Uint8Array(Math.floor((s.length * 3) / 4));
  let o = 0;
  for (let i = 0; i < s.length; i += 4) {
    let n = 0;
    for (let j = 0; j < 4; j++) n = (n << 6) | (i + j < s.length ? B64.indexOf(s.charAt(i + j)) : 0);
    if (o < out.length) out[o++] = (n >> 16) & 255;
    if (o < out.length) out[o++] = (n >> 8) & 255;
    if (o < out.length) out[o++] = n & 255;
  }
  return out;
}
