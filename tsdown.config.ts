import { defineConfig } from 'tsdown';

export default defineConfig([
  {
    entry: ['src/index.ts'],
    format: ['esm', 'cjs'],
    target: 'node22.12',
    dts: true,
    sourcemap: true,
    publint: true,
  },
  {
    entry: ['src/cli.ts'],
    format: ['esm'],
    target: 'node22.12',
    dts: false,
    sourcemap: true,
  },
]);
