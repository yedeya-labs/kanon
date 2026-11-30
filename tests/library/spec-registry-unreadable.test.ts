import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadRegistry, loadRenumbered } from '../../scripts/spec-lib.mjs';
import { check } from '../../scripts/spec-guard.mjs';
import { ROOT } from './helpers/adopter.js';

/**
 * kanon#1801 — an id registry that does not parse is NOT an empty one.
 *
 * The registry holds each area's high-water mark and the renumber trail (`K-SPEC-2`, RA-2004).
 * Read as `{}`, a merge conflict left in it made `spec-guard` report every area as missing and
 * point at `spec-ids.mjs --apply`, which then rewrote the marks from the ids still in the specs
 * (freeing every number spent on a deleted clause) and dropped the trail. A missing file is
 * still the empty registry a project starts with; anything else that is not a JSON object stops
 * the tooling by name, and nothing writes over it.
 *
 * This file imports Kanon's library, so the ids below are fixtures, not references.
 */

const SPEC = '# S\n\n**Id prefix:** `STORE`\n\n## A\n\n- `[STORE-3]` `[seed]` one\n- `[seed]` new\n';
const CONFLICTED = [
  '{',
  '<<<<<<< HEAD',
  '  "STORE": 9,',
  '=======',
  '  "STORE": 8,',
  '>>>>>>> other',
  '  "renumbered": {"STORE-2": {"to": "STORE-3", "by": 5}}',
  '}',
  '',
].join('\n');

/** A project tree in a temp dir, laid out where the CLIs look (`docs/qa/specs`). */
function tree(registry?: string) {
  const dir = mkdtempSync(join(tmpdir(), 'spec-reg-'));
  const specs = join(dir, 'docs/qa/specs');
  mkdirSync(specs, { recursive: true });
  writeFileSync(join(specs, 'storefront.md'), SPEC);
  writeFileSync(join(dir, 'docs/qa/escalation-paths.md'), '## Escalation paths\n\n## Pipeline code\n');
  const registryPath = join(specs, '_id-registry.json');
  if (registry !== undefined) writeFileSync(registryPath, registry);
  return { dir, specs, registryPath };
}

const cli = (dir: string, script: string, ...args: string[]) =>
  spawnSync(process.execPath, [join(ROOT, 'scripts', script), ...args], { cwd: dir, encoding: 'utf8' });

describe('the loaders', () => {
  it('throw on a registry that does not parse, naming the file, rather than reading it as empty', () => {
    const { registryPath } = tree(CONFLICTED);
    expect(() => loadRegistry(registryPath)).toThrow(registryPath);
    expect(() => loadRenumbered(registryPath)).toThrow(/does not parse/);
  });

  it('throw on JSON that is not an object of marks', () => {
    for (const text of ['null', '[]', '9', '"STORE"']) {
      const { registryPath } = tree(text);
      expect(() => loadRegistry(registryPath), text).toThrow(/not the id registry/);
    }
  });

  it('still read a MISSING registry as empty: a project that has none yet starts there', () => {
    const { registryPath } = tree();
    expect(loadRegistry(registryPath)).toEqual({});
    expect(loadRenumbered(registryPath)).toEqual({});
  });
});

describe('spec-guard', () => {
  it('reports the unparseable file as its one finding, not every area as missing', () => {
    const { specs, registryPath } = tree(CONFLICTED);
    const { problems } = check({ dir: specs, registryPath });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain(registryPath);
    expect(problems[0]).toMatch(/does not parse/);
    // The old advice, "re-run spec-ids.mjs --apply", is the command that wrote the loss over the file.
    expect(problems[0]).not.toMatch(/missing from the ID registry|re-run spec-ids/);
    expect(problems[0]).toMatch(/Restore it by hand/);
  });
});

describe('spec-ids.mjs --apply', () => {
  it('stops on an unparseable registry and writes nothing: not the registry, not the specs', () => {
    const { dir, specs, registryPath } = tree(CONFLICTED);
    const r = cli(dir, 'spec-ids.mjs', '--apply', '--offline');
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('docs/qa/specs/_id-registry.json');
    expect(r.stderr).not.toMatch(/\n\s+at /); // a message, not a stack trace
    expect(readFileSync(registryPath, 'utf8')).toBe(CONFLICTED);
    expect(readFileSync(join(specs, 'storefront.md'), 'utf8')).toBe(SPEC);
  });

  it('still writes the first registry when the project has none', () => {
    const { dir, registryPath } = tree();
    const r = cli(dir, 'spec-ids.mjs', '--apply', '--offline');
    expect(r.status, r.stderr).toBe(0);
    expect(JSON.parse(readFileSync(registryPath, 'utf8'))).toEqual({ STORE: 4 });
  });
});

describe('spec-id-renumbered.mjs', () => {
  it('stops on an unparseable registry by name, rather than checking an empty trail', () => {
    const { dir } = tree(CONFLICTED);
    const r = cli(dir, 'spec-id-renumbered.mjs');
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('docs/qa/specs/_id-registry.json');
    expect(r.stderr).not.toMatch(/\n\s+at /);
  });
});
