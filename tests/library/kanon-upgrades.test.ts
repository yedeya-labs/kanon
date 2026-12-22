import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ROOT } from './helpers/adopter.js';
import {
  DEFAULT_VALUE,
  LABEL,
  VALUES,
  parseKanonUpgrades,
  readKanonUpgrades,
  readKanonUpgradesFrom,
} from '../../scripts/lib/kanon-upgrades.mjs';
import { declarationFindings } from '../../actions/lane-check/declarations.mjs';

/**
 * `[LANE-22]` (project #1718's brief, decision 2): a repository opts in to the upgrade lane with
 * one `## Choices` bullet in its adoption record, `off`, `stable` or `candidates`, read by one
 * reader that the lane (from the default branch), `lane-check` and `kanon doctor` (from the
 * checkout) share. Absent means off. `[LANE-24]`: nothing here reads the repository's name.
 */
const RECORD = (choices: string[], tail = '') =>
  ['# Adoption record', '', '## People', '', '- Owner: someone', '', '## Choices', '', ...choices, '', tail].join('\n');
const BULLET = (value: string) => `- **${LABEL}:** \`${value}\``;

describe('the declaration', () => {
  it('[LANE-22] takes three values, and defaults to off', () => {
    expect(VALUES).toEqual(['off', 'stable', 'candidates']);
    expect(DEFAULT_VALUE).toBe('off');
    expect(LABEL).toBe('Kanon upgrades');
  });

  it('[LANE-22] reads `off`, `stable` and `candidates` under `## Choices`, beside the other choices', () => {
    for (const value of VALUES) {
      expect(parseKanonUpgrades(RECORD(['- **Overseer:** `installed`', BULLET(value), '- **Capability watch:** `on`'])), value).toBe(value);
    }
    expect(parseKanonUpgrades(RECORD([`* **${LABEL}:** \`stable\`  `]))).toBe('stable');
    expect(parseKanonUpgrades(RECORD([BULLET('candidates')]).replace(/\n/g, '\r\n'))).toBe('candidates');
  });

  it('[LANE-22] a record without the bullet means off, and so does one only inside a code fence', () => {
    expect(parseKanonUpgrades(RECORD(['- **Overseer:** `installed`']))).toBe('off');
    expect(parseKanonUpgrades(RECORD(['```markdown', BULLET('stable'), '```']))).toBe('off');
    // Prose that names the choice isn't the bullet: it isn't bold.
    expect(parseKanonUpgrades(RECORD(['Kanon upgrades: we take them by hand']))).toBe('off');
  });

  it.each([
    ['twice', RECORD([BULLET('stable'), BULLET('stable')]), /adoption\.md:10 repeats `Kanon upgrades`, already declared on line 9 \(K-LAYOUT-10\)/],
    ['twice, with two values', RECORD([BULLET('stable'), BULLET('candidates')]), /adoption\.md:10 repeats `Kanon upgrades`/],
    ['outside `## Choices`', `# Adoption record\n\n${BULLET('stable')}\n\n## Choices\n`, /adoption\.md:3 declares the Kanon upgrades outside `## Choices`/],
    ['after `## Choices` has ended', RECORD([], `## Mechanisms\n\n${BULLET('stable')}\n`), /outside `## Choices`/],
    ['with no `## Choices` at all', `# Adoption record\n\n${BULLET('stable')}\n`, /outside `## Choices`/],
    ['with `## Choices` twice', `${RECORD([BULLET('stable')])}\n## Choices\n`, /has the `## Choices` heading 2 times/],
    ['in another shape', RECORD([`- **${LABEL}:** stable`]), /adoption\.md:9, under `## Choices`, isn't a declaration/],
    ['as a numbered item', RECORD([`1. **${LABEL}:** \`stable\``]), /isn't a declaration/],
    ['with something after the value', RECORD([`${BULLET('stable')} please`]), /isn't a declaration/],
    ['with another value', RECORD([BULLET('latest')]), /adoption\.md:9: `Kanon upgrades` is `latest`; write `off`, `stable` or `candidates`/],
    ['with a value in another case', RECORD([BULLET('Stable')]), /`Kanon upgrades` is `Stable`; write/],
    ['with an empty value', RECORD([BULLET('')]), /`Kanon upgrades` is ``; write/],
    ['in a fence that never closes', RECORD(['```', BULLET('stable')]), /opens a code fence that never closes/],
  ])('[LANE-22] refuses one %s, by line', (_name, text, message) => {
    expect(() => parseKanonUpgrades(text)).toThrow(message);
    expect(() => parseKanonUpgrades(text)).toThrow(/\(K-LAYOUT-10\)$/);
  });
});

describe('lane-check and doctor read it from the checkout', () => {
  let dir = '';
  afterEach(() => { if (dir) rmSync(dir, { recursive: true, force: true }); dir = ''; });
  const tree = (record: string | null) => {
    dir = mkdtempSync(join(tmpdir(), 'kanon-upgrades-'));
    if (record !== null) {
      mkdirSync(join(dir, 'docs/qa'), { recursive: true });
      writeFileSync(join(dir, 'docs/qa/adoption.md'), record);
    }
    return dir;
  };

  it('[LANE-22] reads a declared value, and off from no record or a record without it', () => {
    expect(readKanonUpgrades(tree(RECORD([BULLET('candidates')])))).toBe('candidates');
    expect(readKanonUpgrades(tree(RECORD([])))).toBe('off');
    expect(readKanonUpgrades(tree(null))).toBe('off');
  });

  it('[LANE-22] lane-check fails a malformed bullet by name, through the readers it runs', () => {
    const errors = (root: string) => declarationFindings(false, false, root).filter((l) => l.startsWith('error\tdocs/qa/adoption.md\t'));
    expect(errors(tree(RECORD(['- **Overseer:** `not installed`', BULLET('stable')])))).toEqual([]);
    expect(errors(tree(RECORD(['- **Overseer:** `not installed`', BULLET('nightly')])))).toEqual([
      'error\tdocs/qa/adoption.md\tdocs/qa/adoption.md:10: `Kanon upgrades` is `nightly`; write `off`, `stable` or `candidates` (K-LAYOUT-10)',
    ]);
    expect(errors(tree(RECORD(['- **Overseer:** `not installed`', BULLET('stable'), BULLET('off')])))).toEqual([
      'error\tdocs/qa/adoption.md\tdocs/qa/adoption.md:11 repeats `Kanon upgrades`, already declared on line 10 (K-LAYOUT-10)',
    ]);
  });

  it('reads the fixture adopter, which declares none', () => {
    expect(readKanonUpgrades(join(ROOT, 'tests/fixtures/adopter'))).toBe('off');
  });
});

describe('the lane reads it from the default branch (K-MERGE-17)', () => {
  const run = (contents: () => string, repo = 'o/r') => (args: string[]) => (args[1] === `repos/${repo}` ? 'trunk\n' : contents());
  const fail = (stderr: string) => () => {
    throw Object.assign(new Error('gh failed'), { stderr });
  };

  it("[LANE-22] uses the declared value, and off when there is none or no record", () => {
    expect(readKanonUpgradesFrom('o/r', run(() => RECORD([BULLET('stable')])))).toBe('stable');
    expect(readKanonUpgradesFrom('o/r', run(() => RECORD([BULLET('candidates')])))).toBe('candidates');
    expect(readKanonUpgradesFrom('o/r', run(() => RECORD([BULLET('off')])))).toBe('off');
    expect(readKanonUpgradesFrom('o/r', run(() => RECORD([])))).toBe('off');
    expect(readKanonUpgradesFrom('o/r', run(fail('gh: Not Found (HTTP 404)')))).toBe('off');
  });

  it("[LANE-22] reads the default branch, never the run's own ref", () => {
    const calls: string[][] = [];
    readKanonUpgradesFrom('o/r', (args: string[]) => { calls.push(args); return args[1] === 'repos/o/r' ? 'trunk\n' : RECORD([BULLET('stable')]); });
    expect(calls[1]![1]).toBe('repos/o/r/contents/docs/qa/adoption.md?ref=trunk');
  });

  it("names off when it takes it, and says nothing when the record declares a value (plan 0005 §5.2)", () => {
    const notes: string[] = [];
    readKanonUpgradesFrom('o/r', run(() => RECORD([])), (l) => notes.push(l));
    readKanonUpgradesFrom('o/r', run(fail('gh: Not Found (HTTP 404)')), (l) => notes.push(l));
    readKanonUpgradesFrom('o/r', run(() => RECORD([BULLET('stable')])), (l) => notes.push(l));
    readKanonUpgradesFrom('o/r', run(() => RECORD([BULLET('off')])), (l) => notes.push(l));
    expect(notes).toEqual([
      "docs/qa/adoption.md on `trunk` doesn't declare `Kanon upgrades`, so it is `off`: the upgrade lane files nothing (K-LAYOUT-10)",
      "docs/qa/adoption.md on `trunk` doesn't exist, so `Kanon upgrades` is `off`: the upgrade lane files nothing (K-LAYOUT-10)",
    ]);
  });

  it('[LANE-22] throws on a malformed record, an unreadable one, or no default branch: the lane files nothing and names it', () => {
    expect(() => readKanonUpgradesFrom('o/r', run(() => RECORD([BULLET('stable'), BULLET('stable')])))).toThrow(/repeats `Kanon upgrades`/);
    expect(() => readKanonUpgradesFrom('o/r', run(() => RECORD([BULLET('weekly')])))).toThrow(/`Kanon upgrades` is `weekly`/);
    expect(() => readKanonUpgradesFrom('o/r', run(fail('gh: Server Error (HTTP 502)')))).toThrow(/couldn't be read from `trunk`: gh: Server Error \(HTTP 502\)/);
    expect(() => readKanonUpgradesFrom('o/r', () => '\n')).toThrow(/no default branch to read docs\/qa\/adoption\.md from/);
  });
});

describe("the reader decides nothing by the repository's name", () => {
  it("[LANE-24] gives the same answer whatever the repository is called, Kanon's own included", () => {
    const at = (repo: string, text: string) => readKanonUpgradesFrom(repo, (args: string[]) => (args[1] === `repos/${repo}` ? 'main\n' : text));
    for (const text of [RECORD([BULLET('stable')]), RECORD([BULLET('candidates')]), RECORD([])]) {
      const answers = ['yedeya-labs/kanon', 'acme/shop', 'someone/kanon'].map((repo) => at(repo, text));
      expect(new Set(answers).size, text).toBe(1);
    }
  });

  it("[LANE-24] never reads the repository's name or owner from the environment", () => {
    const source = readFileSync(join(ROOT, 'scripts/lib/kanon-upgrades.mjs'), 'utf8');
    expect(source).not.toMatch(/GITHUB_REPOSITORY|repository_owner|process\.env/);
  });

  it("[LANE-24] Kanon's own record declares no `Kanon upgrades` bullet, so Kanon is off", () => {
    expect(readFileSync(join(ROOT, 'docs/qa/adoption.md'), 'utf8')).not.toContain(`**${LABEL}:**`);
    expect(readKanonUpgrades(ROOT)).toBe('off');
  });
});
