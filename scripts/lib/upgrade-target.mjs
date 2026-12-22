// The Kanon release the upgrade lane carries a repository to (`[LANE-23]`, `[LANE-24]`; project
// #1718's brief, the Owner's decision 2 of 2026-12-22).
//
// THE TARGET. Under `stable`, it is Kanon's latest stable release, as GitHub's latest release of
// Kanon's repository names it. Under `candidates`, it is the later of that release and the newest
// `candidate-vX.Y.Z` whose commit carries a completed, successful `kanon-e2e` check run created by
// the Reporter App. A target is always later than the one release the callers pin, and a
// candidate is never one once its own `vX.Y.Z` exists. With no exact pin, or more than one, there
// is no target, and `why` says so.
//
// THE GATE IS THE PROMOTION'S. A candidate a person hasn't promoted reaches an adopter here only
// once the end-to-end gate passed it, and only the Reporter App's check run counts: one of the
// same name from any other App, or from a token, is ignored, because this decides which code
// rewrites an adopter's judging workflows. The check's name and the App's id are `promote.mjs`'s
// own bindings, never a second copy (the App register records the id, which a test holds
// `promote.mjs` to). As in the promotion's gate, the Reporter's latest such run on the commit
// decides, so a re-run that failed withdraws a candidate.
//
// THE ORDER. `candidate-vX.Y.Z` orders before `vX.Y.Z` and after every earlier release, so a
// repository pinned to `candidate-v0.45.0` is offered `v0.45.0`.
//
// NOTHING HERE READS THE REPOSITORY IT RESOLVES FOR (`[LANE-24]`). It reads Kanon's public
// repository, `KANON_REPO`, through an injected `gh api` runner, and the pins it is handed: the
// same inputs give the same target in any repository, Kanon's own included.
//
// It only reads. A read that fails throws, except a repository with no latest release yet, which
// has no stable release to offer: the lane must never file an upgrade on a guess.

import { E2E_CHECK, REPORTER_APP_ID, ghApi } from '../promote.mjs';

export { E2E_CHECK, REPORTER_APP_ID };

/** Kanon's public repository, the one place a target is read from. */
export const KANON_REPO = 'yedeya-labs/kanon';

const STABLE = /^v(\d+)\.(\d+)\.(\d+)$/;
const CANDIDATE = /^candidate-v(\d+)\.(\d+)\.(\d+)$/;

/** @typedef {(path: string, opts?: { method?: string }) => any} Api a `gh api` runner: JSON out */
/** @typedef {'off' | 'stable' | 'candidates'} Choice */
/** @typedef {{ target: string | null, pin: string | null, why: string }} Resolution */

/**
 * A release tag's place in Kanon's order: `[major, minor, patch, 0]` for a candidate and
 * `[major, minor, patch, 1]` for its release. Null for anything that isn't an exact release.
 * @param {string} ref
 * @returns {number[] | null}
 */
export function releaseRank(ref) {
  const stable = STABLE.exec(ref);
  if (stable) return [Number(stable[1]), Number(stable[2]), Number(stable[3]), 1];
  const candidate = CANDIDATE.exec(ref);
  if (candidate) return [Number(candidate[1]), Number(candidate[2]), Number(candidate[3]), 0];
  return null;
}

/** @param {number[]} a @param {number[]} b */
const compare = (a, b) => [0, 1, 2, 3].map((i) => Number(a[i]) - Number(b[i])).find((d) => d !== 0) ?? 0;

/** @param {unknown} e */
const notFound = (e) => Number(/** @type {{ status?: unknown }} */ (e)?.status) === 404;

/**
 * GitHub's latest release of Kanon's repository, when it is a `vX.Y.Z`.
 * @param {Api} api
 * @returns {{ tag: string | null, why: string }}
 */
function latestRelease(api) {
  let release;
  try {
    release = api(`repos/${KANON_REPO}/releases/latest`);
  } catch (e) {
    if (notFound(e)) return { tag: null, why: `${KANON_REPO} has no latest release` };
    throw e;
  }
  const tag = String(release?.tag_name ?? '');
  if (!STABLE.test(tag)) return { tag: null, why: `${KANON_REPO}'s latest release is \`${tag}\`, not a \`vX.Y.Z\`` };
  return { tag, why: `Kanon's latest release, \`${tag}\`` };
}

/**
 * The repository's tags of one form, with the commit each names (an annotated tag is peeled).
 * @param {Api} api @param {string} prefix @param {RegExp} form
 * @returns {Array<{ name: string, sha: string }>}
 */
function tagsOf(api, prefix, form) {
  /** @type {any[]} */
  const refs = api(`repos/${KANON_REPO}/git/matching-refs/tags/${prefix}`) ?? [];
  return refs.flatMap((r) => {
    const name = String(r?.ref ?? '').replace(/^refs\/tags\//, '');
    if (!form.test(name)) return [];
    let sha = String(r?.object?.sha ?? '');
    if (r?.object?.type === 'tag') sha = String(api(`repos/${KANON_REPO}/git/tags/${sha}`)?.object?.sha ?? '');
    return [{ name, sha }];
  });
}

/**
 * Whether the Reporter App's latest `kanon-e2e` check run on the commit completed with success.
 * The listing is asked for the Reporter's alone, and each run it returns is held to the name, the
 * commit and the App id again, as the promotion's gate does.
 * @param {Api} api @param {string} sha
 * @returns {boolean}
 */
function reporterPassed(api, sha) {
  if (!sha) return false;
  /** @type {any[]} */
  const listed = [];
  for (let page = 1; page <= 20; page += 1) {
    const got = api(`repos/${KANON_REPO}/commits/${sha}/check-runs?check_name=${E2E_CHECK}&app_id=${REPORTER_APP_ID}&filter=all&per_page=100&page=${page}`)?.check_runs ?? [];
    listed.push(...got);
    if (got.length < 100) break;
  }
  const mine = listed.filter((c) => c?.name === E2E_CHECK && c?.head_sha === sha && Number(c?.app?.id) === REPORTER_APP_ID);
  const latest = [...mine].sort((a, b) => Number(b.id) - Number(a.id))[0];
  return latest?.status === 'completed' && latest?.conclusion === 'success';
}

/**
 * The target the upgrade lane carries a repository to.
 * @param {{ choice: Choice, pins: Map<string, string[]>, api?: Api }} input
 *   `pins`: each Kanon ref the callers pin, with the files that pin it (doctor's `kanonPins`)
 * @returns {Resolution}
 */
export function resolveUpgradeTarget({ choice, pins, api = ghApi }) {
  const refs = [...pins.keys()];
  const pin = refs.length === 1 ? /** @type {string} */ (refs[0]) : null;
  if (choice === 'off') return { target: null, pin, why: '`Kanon upgrades` is `off`, so there is no upgrade to file' };
  if (refs.length === 0) return { target: null, pin, why: 'no workflow pins Kanon, so there is no release to upgrade from' };
  if (refs.length > 1) {
    const named = [...pins].map(([ref, files]) => `\`${ref}\` (${files.join(', ')})`).join('; ');
    return { target: null, pin, why: `the callers pin ${refs.length} Kanon refs, ${named}, so there is no one release to upgrade from: pin one` };
  }
  const at = releaseRank(/** @type {string} */ (pin));
  if (!at) return { target: null, pin, why: `the callers pin \`${pin}\`, not an exact release (\`vX.Y.Z\` or \`candidate-vX.Y.Z\`), so there is no release to upgrade from: pin one` };

  const stable = latestRelease(api);
  const stableRank = stable.tag ? releaseRank(stable.tag) : null;
  const stableLater = stableRank !== null && compare(stableRank, at) > 0;

  if (choice === 'stable') {
    if (stableLater) return { target: stable.tag, pin, why: `\`stable\`: ${stable.why} is later than the pin, \`${pin}\`` };
    return { target: null, pin, why: `\`stable\`: ${stable.why}, so there is no later release than the pin, \`${pin}\`` };
  }

  // `candidates`: walk from the newest candidate down, and stop at the later of the pin and the
  // stable release. A candidate whose own release is tagged is past.
  const floor = stableRank && compare(stableRank, at) > 0 ? stableRank : at;
  const released = new Set(tagsOf(api, 'v', STABLE).map((t) => t.name));
  const above = tagsOf(api, 'candidate-v', CANDIDATE)
    .map((t) => ({ ...t, rank: /** @type {number[]} */ (releaseRank(t.name)) }))
    .filter((t) => compare(t.rank, floor) > 0 && !released.has(t.name.replace(/^candidate-/, '')))
    .sort((a, b) => compare(b.rank, a.rank));
  /** @type {string[]} */
  const unpassed = [];
  for (const candidate of above) {
    if (reporterPassed(api, candidate.sha)) {
      return { target: candidate.name, pin, why: `\`candidates\`: \`${candidate.name}\` is later than the pin, \`${pin}\`, and than ${stable.tag ? `\`${stable.tag}\`` : 'any stable release'}, and the Reporter App (id ${REPORTER_APP_ID})'s latest \`${E2E_CHECK}\` check run on its commit ${candidate.sha} concluded success${unpassed.length ? `; ${unpassed.join(', ')}, newer, ${unpassed.length > 1 ? 'have' : 'has'} no such run` : ''}` };
    }
    unpassed.push(`\`${candidate.name}\``);
  }
  const held = unpassed.length ? `; ${unpassed.join(', ')} ${unpassed.length > 1 ? 'have' : 'has'} no completed, successful \`${E2E_CHECK}\` check run by the Reporter App (id ${REPORTER_APP_ID})` : '';
  if (stableLater) return { target: stable.tag, pin, why: `\`candidates\`: ${stable.why} is later than the pin, \`${pin}\`, and no later candidate passed the end-to-end gate${held}` };
  return { target: null, pin, why: `\`candidates\`: ${stable.why}, and no candidate later than it passed the end-to-end gate, so there is no later release than the pin, \`${pin}\`${held}` };
}
