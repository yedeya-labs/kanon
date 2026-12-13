import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { LEDGER, appliedLabels, liveCohortDrift, scanDirs, unreadFiles } from '../../scripts/label-guard.mjs';
import { LABEL } from '../../scripts/lib/capability-watch.mjs';
import { ROOT } from './helpers/adopter.js';
import { writeStub } from '../unit/helpers/stub-bin.js';

/**
 * kanon#1694: the capability ledger exists only where the adoption record turns the capability
 * watch on, which is off by default (`K-LAYOUT-17`, `K-LAYOUT-10`). The label guard's check 3, the
 * cohort's drift from the ledger's `open #N` rows, read the ledger on every run, so an adopter that
 * kept the default exited 2 every time, blamed on the token. `lane-check` and `kanon doctor` skip
 * a missing ledger where the watch isn't on, and hold it as needed where it is or the choice is
 * malformed; the guard agrees with them.
 */
const RECORD = (choices: string[]) => ['# Adoption record', '', '## Choices', '', ...choices, ''].join('\n');

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

/** A checkout with only the files given, by path. */
const checkout = (files: Record<string, string>) => {
  const dir = mkdtempSync(join(tmpdir(), 'label-guard-ledger-'));
  dirs.push(dir);
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(dir, path, '..'), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  return dir;
};

const noGh = () => {
  throw new Error('gh was called');
};

describe('check 3 without a capability ledger (kanon#1694)', () => {
  it("is skipped, saying so, where the adoption record doesn't exist", () => {
    const drift = liveCohortDrift('owner/repo', checkout({}), noGh);
    expect(drift).toEqual({ skipped: expect.stringMatching(/capability-ledger\.md doesn't exist.*capability watch isn't on/) });
  });

  it("is skipped where the record doesn't declare the watch, or declares it off", () => {
    for (const choices of [[], [`- **${LABEL}:** \`off\``]]) {
      const drift = liveCohortDrift('owner/repo', checkout({ 'docs/qa/adoption.md': RECORD(choices) }), noGh);
      expect(drift).toEqual({ skipped: expect.any(String) });
    }
  });

  it('is a missing ledger, never a token problem, where the watch is on', () => {
    const drift = liveCohortDrift('owner/repo', checkout({ 'docs/qa/adoption.md': RECORD([`- **${LABEL}:** \`on\``]) }), noGh);
    expect(drift).toEqual({ missing: expect.stringMatching(/capability-ledger\.md is missing, but docs\/qa\/adoption\.md turns the capability watch on/) });
    expect(JSON.stringify(drift)).not.toMatch(/token|issues: read/);
  });

  it('holds the ledger as needed where the choice is malformed, and names the declaration', () => {
    const drift = liveCohortDrift('owner/repo', checkout({ 'docs/qa/adoption.md': RECORD([`- **${LABEL}:** \`maybe\``]) }), noGh);
    expect(drift).toEqual({ missing: expect.stringMatching(/capability-ledger\.md is missing.*`maybe`/) });
  });

  it('still compares the rows with the label where the ledger exists, whatever the watch', () => {
    const root = checkout({ [LEDGER]: '| Capability | Disposition |\n|---|---|\n| x | open #7 |\n' });
    const run = (args: string[]) => (args[1] === 'list' ? [] : { state: 'OPEN' });
    expect(liveCohortDrift('owner/repo', root, run)).toEqual({ undercount: [7], closed: [], unrowed: [], unresolved: [] });
  });
});

describe("the guard's exit code without a capability ledger (kanon#1694)", () => {
  const script = join(ROOT, 'scripts/label-guard.mjs');

  /** Runs the guard in `root`, with a `gh` that answers every read with nothing. */
  const runGuard = (root: string) => {
    const bin = mkdtempSync(join(tmpdir(), 'label-guard-bin-'));
    dirs.push(bin);
    writeStub(join(bin, 'gh'), '#!/usr/bin/env bash\necho "[]"\n');
    const r = spawnSync(process.execPath, [script], {
      cwd: root,
      encoding: 'utf8',
      env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, GITHUB_REPOSITORY: 'owner/repo' },
    });
    return { status: r.status, out: `${r.stdout}${r.stderr}` };
  };

  it('comes from the other checks alone where the watch is off', () => {
    const r = runGuard(checkout({}));
    expect(r.out).toMatch(/capability-ledger\.md doesn't exist/);
    expect(r.out).not.toMatch(/issues: read/);
    expect(r.status, r.out).toBe(0);
  });

  it('fails, naming the missing ledger rather than the token, where the watch is on', () => {
    const r = runGuard(checkout({ 'docs/qa/adoption.md': RECORD([`- **${LABEL}:** \`on\``]) }));
    expect(r.out).toMatch(/capability-ledger\.md is missing/);
    expect(r.out).not.toMatch(/issues: read/);
    expect(r.status, r.out).toBe(1);
  });
});

/**
 * kanon#1874: `K-WORK-12` asks the guard to scan "every place the pipeline applies a label", and
 * `K-LAYOUT-8` says it reads the declared pipeline code. It missed a comma list's later names, the
 * short flag `-l`, an argument array's `'--add-label', 'x'`, and every declared file outside five
 * extensions, so a missing label applied in any of those ways passed it.
 */
describe('the forms a label is applied in, and the files it is applied from (kanon#1874)', () => {
  const PIPELINE = '# Escalation paths\n\n## Escalation paths\n\n## Pipeline code\n\n- `scripts/qa/` — the pipeline\n- `bin/file-bug.sh` — files a bug\n';
  const WORKFLOW = [
    'on: push',
    'jobs:',
    '  a:',
    '    runs-on: ubuntu-latest',
    '    steps:',
    '      - run: |',
    '          gh issue edit "$N" --add-label bug,zz-comma-second',
    '          gh issue edit "$N" --add-label "zz-quoted-first,zz-quoted-second"',
    '          gh issue create -l zz-short-flag --title t',
    '          gh pr create --title t \\',
    '            -l zz-continued-short',
    '          gh issue edit "$N" --label zz-control',
    '          gh issue edit "$N" --add-label zz-kept,sev:${SEV}',
    '          grep -l zz-grep-pattern file.txt',
    '          wc -l zz-wc-file',
    '      - uses: x/y@v1',
    '        with:',
    '          args: ["issue", "edit", "1", "--label", "zz-yaml-array"]',
    '',
  ].join('\n');

  const fixture = () =>
    checkout({
      '.github/workflows/x.yml': WORKFLOW,
      'docs/qa/escalation-paths.md': PIPELINE,
      'scripts/qa/f.mjs': "execFileSync('gh', ['issue', 'edit', n, '--add-label', 'zz-array-form']);\nrun(['pr', 'create', '-l', 'zz-array-short']);\n",
      'scripts/qa/g.ts': "gh(['issue', 'create', '--label', 'zz-from-ts']);\n",
      'scripts/qa/h.py': "subprocess.run(['gh', 'issue', 'edit', n, '--add-label', 'zz-from-py'])\n",
      'scripts/qa/i.cjs': "gh(['issue', 'edit', n, '--add-label=zz-from-cjs']);\n",
      'bin/file-bug.sh': 'gh issue edit "$N" --add-label zz-from-shell\n',
    });

  it('records each name of a comma list, quoted or bare, and still skips an interpolated one', () => {
    const labels = appliedLabels(undefined, fixture());
    for (const l of ['bug', 'zz-comma-second', 'zz-quoted-first', 'zz-quoted-second', 'zz-kept']) expect(labels.has(l), l).toBe(true);
    expect([...labels.keys()].filter((l) => /[${}]|^sev:$/.test(l))).toEqual([]);
  });

  it('reads `-l` like `--label` on a gh issue or pull-request command, and not on any other', () => {
    const labels = appliedLabels(undefined, fixture());
    for (const l of ['zz-short-flag', 'zz-continued-short', 'zz-array-short']) expect(labels.has(l), l).toBe(true);
    expect(labels.has('zz-grep-pattern')).toBe(false);
    expect(labels.has('zz-wc-file')).toBe(false);
  });

  it("reads an argument array's `'--add-label', 'x'` and `\"--label\", \"x\"`, in JS and YAML", () => {
    const labels = appliedLabels(undefined, fixture());
    expect(labels.get('zz-array-form')).toEqual(new Set(['scripts/qa/f.mjs']));
    expect(labels.get('zz-yaml-array')).toEqual(new Set(['.github/workflows/x.yml']));
  });

  it('reads no variable as a label: in an argument array the value must be quoted', () => {
    const root = fixture();
    writeFileSync(
      join(root, 'scripts/qa/vars.mjs'),
      "run(['issue', 'edit', n, '--add-label', label]);\nrun(['issue', 'edit', n, '--label', lane.label]);\nrun(['pr', 'create', '-l', name]);\nrun([\"issue\", \"edit\", n, \"--add-label\", plan.label]);\n",
    );
    const labels = appliedLabels(undefined, root);
    expect([...labels].filter(([, files]) => files.has('scripts/qa/vars.mjs')).map(([l]) => l)).toEqual([]);
  });

  it('reads every declared file and every file under a declared directory, whatever its extension', () => {
    const root = fixture();
    expect(scanDirs(root)).toEqual(expect.arrayContaining(['scripts/qa', 'bin/file-bug.sh']));
    const labels = appliedLabels(undefined, root);
    expect(labels.get('zz-from-shell')).toEqual(new Set(['bin/file-bug.sh']));
    expect(labels.get('zz-from-ts')).toEqual(new Set(['scripts/qa/g.ts']));
    expect(labels.get('zz-from-py')).toEqual(new Set(['scripts/qa/h.py']));
    expect(labels.get('zz-from-cjs')).toEqual(new Set(['scripts/qa/i.cjs']));
  });

  it("names a file it can't read for labels, never skipping it without a word", () => {
    const root = fixture();
    writeFileSync(join(root, 'scripts/qa/logo.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0x01]));
    expect(unreadFiles(undefined, root)).toEqual(['scripts/qa/logo.png']);
  });

  it('prints the unread file and fails on a label the repository lacks, run as the guard', () => {
    const root = fixture();
    writeFileSync(join(root, 'scripts/qa/logo.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0x01]));
    const bin = mkdtempSync(join(tmpdir(), 'label-guard-bin-'));
    dirs.push(bin);
    writeStub(join(bin, 'gh'), '#!/usr/bin/env bash\nif [ "$1" = label ]; then echo \'[{"name":"bug"},{"name":"zz-control"}]\'; else echo "[]"; fi\n');
    const r = spawnSync(process.execPath, [join(ROOT, 'scripts/label-guard.mjs')], {
      cwd: root,
      encoding: 'utf8',
      env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, GITHUB_REPOSITORY: 'owner/repo' },
    });
    const out = `${r.stdout}${r.stderr}`;
    expect(out).toMatch(/scripts\/qa\/logo\.png/);
    for (const l of ['zz-comma-second', 'zz-short-flag', 'zz-array-form', 'zz-from-shell']) expect(out).toContain(`\`${l}\``);
    expect(out).not.toContain('`zz-control`');
    expect(r.status, out).toBe(1);
  });
});
