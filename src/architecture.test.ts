/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Module boundaries (ADR-001, ADR-003):
 * - engine/ is framework-free: no React, three.js, R3F, postprocessing or zustand, and it
 *   never reaches up into scene/, ui/, state/ or app/.
 * - state/ holds UI state only: it never imports the engine singletons (game, input, audio).
 *   app/wiring.ts connects the two.
 * - config/ is plain data: it imports only its own files (ADR-010).
 * - Dev tools (src/debug, lil-gui) are reached only through main.tsx's dynamic import,
 *   so they never land in the entry bundle (task 1.4).
 */
const SRC = import.meta.dirname;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return sourceFiles(p);
    return /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [p] : [];
  });
}

/** Every module specifier a file imports, including `import type`, re-exports and `import()`. */
function importsOf(file: string): string[] {
  const code = readFileSync(file, 'utf8');
  const specs: string[] = [];
  const re = /(?:\bfrom\s*|\bimport\s*\(?\s*)['"]([^'"]+)['"]/g;
  for (let m = re.exec(code); m; m = re.exec(code)) specs.push(m[1]);
  return specs;
}

function violations(folder: string, banned: RegExp) {
  return sourceFiles(join(SRC, folder)).flatMap((file) =>
    importsOf(file)
      .filter((spec) => banned.test(spec))
      .map((spec) => `${relative(SRC, file)} imports '${spec}'`),
  );
}

describe('module boundaries', () => {
  it('finds the imports it checks', () => {
    expect(importsOf(join(SRC, 'engine/game.ts'))).toContain('./traffic');
  });

  it('engine/ never imports react, three, scene/, ui/, state/ or app/', () => {
    const banned =
      /^(react|react-dom|three|@react-three\/|postprocessing|zustand)(\/|$)|^\.\.\/(scene|ui|state|app)(\/|$)/;
    expect(violations('engine', banned)).toEqual([]);
  });

  it('config/ imports only other config files', () => {
    expect(violations('config', /^(?!\.\/)/)).toEqual([]);
  });

  it('only main.tsx reaches the dev tools, and only debug/ imports lil-gui', () => {
    const offenders = sourceFiles(SRC).flatMap((file) => {
      const rel = relative(SRC, file);
      if (rel === 'main.tsx' || rel.startsWith('debug/')) return [];
      return importsOf(file)
        .filter((spec) => spec === 'lil-gui' || /(^|\/)debug(\/|$)/.test(spec))
        .map((spec) => `${rel} imports '${spec}'`);
    });
    expect(offenders).toEqual([]);
  });

  it('state/ never imports the engine singletons', () => {
    expect(violations('state', /\/engine\/(game|input|audio)$/)).toEqual([]);
  });
});
