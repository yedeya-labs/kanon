// Whether a repository has each new Kanon release carried to it by the upgrade lane, and from
// which channel, as the adoption record declares it (`K-LAYOUT-10`, `[LANE-22]`; project #1718's
// brief, the Owner's decision 2 of 2026-12-22).
//
// WHY A DECLARATION. The upgrade lane has an agent edit the workflows that judge every later pull
// request, so a repository asks for it, and nothing turns it on for one that didn't. One bullet
// says both whether and which channel: `stable` takes Kanon's stable releases, `candidates` also
// takes a candidate once the end-to-end gate passed it (`[LANE-23]`,
// `scripts/lib/upgrade-target.mjs`). Nothing checks which repository it is: any repository,
// Kanon's own included, may declare it, and Kanon's own declares nothing (`[LANE-24]`).
//
// ONE OPTIONAL BULLET UNDER `## Choices`, its value one code span and nothing after it:
//
//   ## Choices
//   - **Kanon upgrades:** `stable`
//
// or `candidates`, or `off`. A record with it twice, outside `## Choices`, in another shape or
// with another value throws `DeclarationError` naming the file and the line.
//
// OMITTED, IT IS `off`: a record without the bullet, and no record at all, opt nothing in.
//
// WHERE IT IS READ FROM. The upgrade lane reads the record from the default branch
// (`readKanonUpgradesFrom`), like every declaration a lane acts on (`K-MERGE-17`), and files
// nothing on a malformed one. `lane-check` and `kanon doctor` read the checked-out tree with the
// same parser, so a pull request that breaks the bullet fails on that pull request.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { fencedLines } from '../spec-lib.mjs';
import { DeclarationError, defaultBranchFile, linesOf } from './declarations.mjs';
import { ADOPTION_RECORD, CHOICES_HEADING } from './reference-deploy.mjs';

/** The bullet's bold label. */
export const LABEL = 'Kanon upgrades';

/** The three values it takes. */
export const VALUES = /** @type {const} */ (['off', 'stable', 'candidates']);

/** What a record that doesn't say means: no upgrade lane. */
export const DEFAULT_VALUE = 'off';

/** @typedef {typeof VALUES[number]} Choice */

/** @param {string} message */
const fail = (message) => new DeclarationError(`${message} (K-LAYOUT-10)`);

/** Any line that starts, as Markdown reads it, with the label: the candidates. */
const MENTION = new RegExp(`^\\s*(?:>\\s*)*(?:(?:[-*+]|\\d+[.)])\\s+)?\\*\\*${LABEL}:\\*\\*`);

/** The one shape the bullet is written in. */
const ENTRY = new RegExp(`^[-*] \\*\\*${LABEL}:\\*\\* \`([^\`]*)\`\\s*$`);

/** How the bullet is written, for a fix. */
export const EXAMPLE = `- **${LABEL}:** \`stable\``;

/** @param {string} value @returns {value is Choice} */
const isChoice = (value) => /** @type {readonly string[]} */ (VALUES).includes(value);

/**
 * Parses the choice out of an adoption record: `off` when the record doesn't declare it, and
 * throws `DeclarationError` naming the line of a malformed one.
 * @param {string} text the adoption record's markdown
 * @returns {Choice}
 */
export function parseKanonUpgrades(text) {
  const lines = linesOf(text);
  const fenced = fencedLines(lines);
  if (fenced.unclosed !== -1) throw fail(`${ADOPTION_RECORD}:${fenced.unclosed + 1} opens a code fence that never closes`);

  const mentions = lines.flatMap((l, i) => (!fenced.has(i) && MENTION.test(l) ? [i] : []));
  if (mentions.length === 0) return DEFAULT_VALUE;
  if (mentions.length > 1) {
    throw fail(`${ADOPTION_RECORD}:${/** @type {number} */ (mentions[1]) + 1} repeats \`${LABEL}\`, already declared on line ${/** @type {number} */ (mentions[0]) + 1}`);
  }
  const at = /** @type {number} */ (mentions[0]);

  // The bullet must sit inside `## Choices`, which ends at the next `#` or `##` heading.
  const heads = lines.flatMap((l, i) => (!fenced.has(i) && l.trimEnd() === CHOICES_HEADING ? [i] : []));
  if (heads.length > 1) {
    throw fail(`${ADOPTION_RECORD} has the \`${CHOICES_HEADING}\` heading ${heads.length} times, on lines ${heads.map((i) => i + 1).join(', ')}`);
  }
  const start = heads[0] ?? -1;
  let end = lines.length;
  if (start !== -1) {
    for (let i = start + 1; i < lines.length; i += 1) {
      if (!fenced.has(i) && /^#{1,2}\s/.test(/** @type {string} */ (lines[i]))) { end = i; break; }
    }
  }
  const line = at + 1;
  if (start === -1 || at < start || at >= end) {
    throw fail(`${ADOPTION_RECORD}:${line} declares the Kanon upgrades outside \`${CHOICES_HEADING}\`: write the bullet under that heading`);
  }
  const entry = ENTRY.exec(/** @type {string} */ (lines[at]));
  if (!entry) {
    throw fail(`${ADOPTION_RECORD}:${line}, under \`${CHOICES_HEADING}\`, isn't a declaration: write a \`- \` bullet at the start of the line, the bold label, then the value as one code span and nothing after it, as in: ${EXAMPLE}`);
  }
  const value = /** @type {string} */ (entry[1]);
  if (!isChoice(value)) {
    throw fail(`${ADOPTION_RECORD}:${line}: \`${LABEL}\` is \`${value}\`; write \`off\`, \`stable\` or \`candidates\``);
  }
  return value;
}

/**
 * Reads the choice from a checked-out tree, for `lane-check` and `kanon doctor`. A missing record
 * means `off`; a malformed one throws.
 * @param {string} [root] the repository root
 * @returns {Choice}
 */
export function readKanonUpgrades(root = process.cwd()) {
  let text;
  try {
    text = readFileSync(join(root, ADOPTION_RECORD), 'utf8');
  } catch (e) {
    if (/** @type {NodeJS.ErrnoException} */ (e).code === 'ENOENT') return DEFAULT_VALUE;
    throw fail(`${ADOPTION_RECORD} couldn't be read: ${/** @type {Error} */ (e).message}`);
  }
  return parseKanonUpgrades(text);
}

/**
 * The choice the upgrade lane acts on: what the record on the default branch declares, or `off`
 * when the record is missing there or doesn't declare it. Throws `DeclarationError` when the
 * record is malformed or can't be read: the lane files nothing on a guess. `note` is given one
 * line when the lane takes `off` because the record doesn't say (plan 0005 §5.2).
 *
 * `repo` is only where the record is read from: nothing here decides by its name (`[LANE-24]`).
 * @param {string} repo `owner/name`
 * @param {(args: string[], opts?: object) => string} [run] `gh`, injected for tests
 * @param {(line: string) => void} [note]
 * @returns {Choice}
 */
export function readKanonUpgradesFrom(repo, run, note = () => {}) {
  const { branch, read } = defaultBranchFile(repo, run);
  if (!branch) throw fail(`no default branch to read ${ADOPTION_RECORD} from`);
  let text;
  try {
    text = read(ADOPTION_RECORD);
  } catch (e) {
    throw fail(`${ADOPTION_RECORD} couldn't be read from \`${branch}\`: ${/** @type {Error} */ (e).message}`);
  }
  if (text === null) {
    note(`${ADOPTION_RECORD} on \`${branch}\` doesn't exist, so \`${LABEL}\` is \`${DEFAULT_VALUE}\`: the upgrade lane files nothing (K-LAYOUT-10)`);
    return DEFAULT_VALUE;
  }
  const lines = linesOf(text);
  const fenced = fencedLines(lines);
  const declared = lines.some((l, i) => !fenced.has(i) && MENTION.test(l));
  const choice = parseKanonUpgrades(text);
  if (!declared) note(`${ADOPTION_RECORD} on \`${branch}\` doesn't declare \`${LABEL}\`, so it is \`${DEFAULT_VALUE}\`: the upgrade lane files nothing (K-LAYOUT-10)`);
  return choice;
}
