import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { beforeAll, describe, expect, it } from 'vitest';
import { invoiceTemplate } from './fixtures/invoice';

const root = fileURLToPath(new URL('..', import.meta.url));
const bundle = `${root}dist/headless.global.js`;

// Guards against Node-only code (require, process, Buffer, setTimeout, TextEncoder) entering the bundle.
describe('headless bundle in a bare V8 context', () => {
  beforeAll(() => {
    if (!existsSync(bundle)) execFileSync('corepack', ['pnpm', 'build'], { cwd: root, stdio: 'ignore' });
  });

  it('renders pdf and xlsx with no Node globals', async () => {
    const ctx = vm.createContext({});
    vm.runInContext(readFileSync(bundle, 'utf8'), ctx);
    const seen = vm.runInContext(
      "['require','process','Buffer','setTimeout','TextEncoder','TextDecoder','fetch'].filter(n => typeof globalThis[n] !== 'undefined')",
      ctx,
    ) as string[];
    // The bundle may install only the timer shim; anything else means it leaked a Node/browser global.
    expect(seen.filter((n) => n !== 'setTimeout')).toEqual([]);
    ctx.__input = { template: JSON.stringify(invoiceTemplate()), data: {}, params: {} };
    for (const [format, magic] of [['pdf', '%PDF'], ['xlsx', 'PK']] as const) {
      ctx.__format = format;
      const bytes = (await vm.runInContext(
        'ArianaHeadless.renderReport({ ...__input, format: __format }).then(b => Array.from(b.slice(0, 4)))',
        ctx,
      )) as number[];
      expect(String.fromCharCode(...bytes).slice(0, magic.length)).toBe(magic);
    }
  });
});
