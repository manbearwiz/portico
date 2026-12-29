import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from 'vitest';
import { getPort } from './index.js';

/** Runs the CLI in-process so that it counts towards coverage. */
async function run(...args: string[]) {
  const out: string[] = [];
  const err: string[] = [];
  vi.spyOn(console, 'log').mockImplementation((line = '') => {
    out.push(String(line));
  });
  vi.spyOn(console, 'error').mockImplementation((line) => {
    err.push(String(line));
  });
  vi.spyOn(console, 'table').mockImplementation(() => {});
  vi.spyOn(process.stderr, 'write').mockImplementation((chunk) => {
    err.push(String(chunk));
    return true;
  });
  vi.spyOn(process, 'exit').mockImplementation((code) => {
    throw new Error(`exit ${code}`);
  });
  process.argv = ['node', 'portico', ...args];

  let exitCode = 0;
  try {
    vi.resetModules();
    await import('./cli.js');
  } catch (error) {
    const match = /^exit (\d+)$/.exec((error as Error).message);
    if (!match) throw error;
    exitCode = Number(match[1]);
  }
  return { stdout: out.join('\n'), stderr: err.join('\n'), exitCode };
}

describe('cli', () => {
  const names = Array.from({ length: 40 }, (_, i) => `@company/app-${i * 13}`);
  const argv = process.argv;
  let dir: string;
  let importMap: string;

  beforeAll(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'portico-'));
    importMap = path.join(dir, 'imports.json');
    await fs.writeFile(
      importMap,
      JSON.stringify({
        imports: Object.fromEntries(names.map((n) => [n, `${n}.js`])),
      }),
    );
  });

  afterAll(() => fs.rm(dir, { recursive: true }));

  beforeEach(() => {
    for (const name of ['BASE_PORT', 'RANGE', 'HASH', 'REDUCER']) {
      vi.stubEnv(`PORTICO_${name}`, undefined);
    }
  });

  afterEach(() => {
    process.argv = argv;
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  describe('generate', () => {
    test('prints only the port for the current package', async () => {
      const { stdout } = await run();
      expect(stdout).toBe(String(getPort('portico')));
    });

    // Changing any of these moves existing users' dev servers.
    test.for([
      ['my-app', '4593'],
      ['my-awesome-app', '4214'],
      ['@company/auth', '4089'],
    ] as const)('prints the released port for %s', async ([name, port]) => {
      expect((await run('-n', name)).stdout).toBe(port);
    });

    test('accepts a name, base, range and strategy', async () => {
      const { stdout } = await run(
        ...['-n', 'my-app', '-b', '5000', '-r', '100'],
        ...['--hash', 'double', '--reducer', 'lcg'],
      );
      expect(stdout).toBe(
        String(getPort('my-app', 5000, 100, 'double', 'lcg')),
      );
    });

    test('reads defaults from the environment', async () => {
      vi.stubEnv('PORTICO_BASE_PORT', '5000');
      vi.stubEnv('PORTICO_RANGE', '100');
      const { stdout } = await run('-n', 'my-app');
      expect(stdout).toBe(String(getPort('my-app', 5000, 100)));
    });

    test.for([
      [['-b', 'abc'], 'Base port must be a number between 1 and 65535'],
      [['-b', '80'], 'Base port must be between 1024 and 65535'],
      [['-r', '10001'], 'Port range must be between 1 and 10000'],
      [['-b', '65000'], 'exceeds maximum port number'],
      [['--hash', 'safe'], 'Allowed choices are sdbm, twin, double'],
    ] as const)('rejects %s', async ([args, message]) => {
      const { stderr, exitCode } = await run('-n', 'my-app', ...args);
      expect(exitCode).toBe(1);
      expect(stderr).toContain(message);
    });
  });

  describe('analyze', () => {
    const args = ['analyze', '-r', '50', '-i'];

    test('reports collisions', async () => {
      const { stdout } = await run(...args, importMap);
      expect(stdout).toMatch(
        /Collisions: \d+ packages in \d+ collision groups/,
      );
    });

    test('writes json', async () => {
      const { stdout } = await run(...args, importMap, '-o', 'json');
      const { entries } = JSON.parse(stdout);
      expect(entries[names[0] as string]).toBe(
        getPort(names[0] as string, 3001, 50),
      );
    });

    test('writes csv', async () => {
      const { stdout } = await run(...args, importMap, '-o', 'csv');
      const lines = stdout.split('\n');
      expect(lines[0]).toBe('Package Name,Port,Collision Count');
      expect(lines).toHaveLength(names.length + 1);
      expect(lines[1]).toMatch(/^"@company\/app-0",\d+,\d+$/);
    });
  });

  describe('benchmark', () => {
    test('compares every combination', async () => {
      const { stdout } = await run('benchmark', '-i', importMap, '-o', 'json');
      const { results } = JSON.parse(stdout);
      expect(results).toHaveLength(9);
      expect(results[0].collisions).toBeLessThanOrEqual(results[8].collisions);
    });

    test('prints a table by default', async () => {
      const { stdout } = await run('benchmark', '-i', importMap);
      expect(stdout).toContain('Collision Probability: 33.');
      expect(console.table).toHaveBeenCalledOnce();
    });
  });
});
