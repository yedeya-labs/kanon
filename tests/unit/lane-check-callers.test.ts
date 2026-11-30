import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { stringify } from 'yaml';
import { ROOT, TRIAGE, adopter, check, red, job, laneCheck } from './helpers/lane-check.js';

/**
 * `actions/lane-check` (plan 0001 §6): which files are callers.
 *
 * One of the lane-check files split by area (kanon#381); `tests/unit/helpers/lane-check.ts`
 * says how every case runs and holds the helpers they share.
 */
laneCheck(() => {
  describe('which files are callers', () => {
    it('refuses a call to a lane this Kanon version does not ship', () =>
      red((t) => t.write(TRIAGE, t.read(TRIAGE).replace('workflows/agent-triage.yml@', 'workflows/agent-nope.yml@')), "calls Kanon lane 'agent-nope', which this Kanon version does not ship"));
    it('holds a call to the spine to no caller rule: it is not a lane', () => {
      const t = adopter();
      t.write('.github/workflows/agent-implement.yml', stringify({
        on: { issues: { types: ['labeled'] } },
        concurrency: { group: 'x' },
        jobs: { implement: { if: 'true', uses: 'yedeya-labs/kanon/.github/workflows/agent-lane.yml@v1.2.3', with: { agent: 'implementer' } } },
      }));
      const r = check(t);
      expect(r.status, r.out).toBe(0);
      expect(r.out).toContain('3 lane caller(s) pass');
    });
    // Not a lane, but still Kanon's code, so a call to the spine is held to the secrets rule for
    // any other Kanon workflow: by name, or none, never `secrets: inherit` (K-AGENT-47, kanon#500).
    const spineCaller = (secrets: unknown) => stringify({
      on: { workflow_dispatch: null },
      jobs: { spine: { uses: 'yedeya-labs/kanon/.github/workflows/agent-lane.yml@v1.2.3', with: { agent: 'implementer' }, secrets } },
    });
    it('refuses `secrets: inherit` on a call to the spine, by name (kanon#500)', () =>
      red((t) => t.write('.github/workflows/spine.yml', spineCaller('inherit')), /spine\.yml,title=lane-check::the job `spine` calls Kanon's agent-lane workflow with `secrets: inherit`/));
    // GitHub resolves the owner and repository without case, so a call written in another case is
    // still a call to Kanon's code, held to the same rules (kanon#1599).
    it('refuses `secrets: inherit` on a call to the spine whose owner and repository are in another case', () =>
      red((t) => t.write('.github/workflows/spine.yml', spineCaller('inherit').replace('yedeya-labs/kanon/', 'Yedeya-Labs/Kanon/')), /spine\.yml,title=lane-check::the job `spine` calls Kanon's agent-lane workflow with `secrets: inherit`/));
    it('holds a lane caller whose owner and repository are in another case to the lane caller rules', () =>
      red((t) => t.edit(TRIAGE, (d) => { job(d).uses = (job(d).uses as string).replace('yedeya-labs/kanon/', 'Yedeya-Labs/Kanon/'); job(d).secrets = 'inherit'; }), 'agent-triage.yml,title=lane-check::maps no secrets explicitly'));
    it('passes a call to the spine that maps its secrets by name', () => {
      const t = adopter();
      t.write('.github/workflows/spine.yml', spineCaller({
        'app-id': '${{ secrets.AUTHOR_APP_ID }}',
        'app-private-key': '${{ secrets.AUTHOR_APP_PRIVATE_KEY }}',
        'claude-token': '${{ secrets.CLAUDE_CODE_OAUTH_TOKEN }}',
      }));
      const r = check(t);
      expect(r.status, r.out).toBe(0);
      expect(r.out).toContain('4 lane caller(s) pass');
    });
    // A mapping is not enough: each value is one repository secret, by name, as a lane caller's
    // is. `toJSON(secrets)` under any name hands the called workflow every secret, which is
    // `secrets: inherit` under another name (K-AGENT-47, kanon#1799).
    it.each([
      ['every secret, as JSON', '${{ toJSON(secrets) }}'],
      ['two secrets joined', '${{ secrets.AUTHOR_APP_ID }}${{ secrets.AUTHOR_APP_PRIVATE_KEY }}'],
      ['a secret read by a computed name', "${{ secrets[format('{0}_APP_ID', 'AUTHOR')] }}"],
      ['no secret at all', '${{ github.token }}'],
    ])('refuses a call to the spine that maps a secret to %s (kanon#1799)', (_, value) => {
      const r = red((t) => t.write('.github/workflows/spine.yml', spineCaller({ 'app-id': value })),
        /spine\.yml,title=lane-check::the job `spine` calls Kanon's agent-lane workflow and maps `app-id` to `.*`; map each secret it takes to a single repository secret, by name/);
      expect(r.out.match(/::error/g)).toHaveLength(1);
    });
    it('refuses a call to the deploy workflow that maps `toJSON(secrets)` under a name (kanon#1799)', () =>
      red((t) => t.write('.github/workflows/deploy.yml', stringify({
        on: { workflow_dispatch: null },
        jobs: { deploy: { uses: 'yedeya-labs/kanon/.github/workflows/deploy.yml@v1.2.3', with: { environment: 'staging' }, secrets: { KANON_DEPLOY_SECRET: '${{ toJSON(secrets) }}' } } },
      })), /deploy\.yml,title=lane-check::the job `deploy` calls Kanon's deploy workflow and maps `KANON_DEPLOY_SECRET` to `\$\{\{ toJSON\(secrets\) \}\}`/));
    it('still holds a lane caller\'s `secrets: inherit` to the lane caller rule alone, reported once', () => {
      const r = red((t) => t.edit(TRIAGE, (d) => { job(d).secrets = 'inherit'; }), 'agent-triage.yml,title=lane-check::maps no secrets explicitly');
      expect(r.out).not.toContain("calls Kanon's agent-triage workflow");
      expect(r.out).toContain('1 problem(s) in 4 lane caller(s)');
    });
    // A caller of one of Kanon's other reusable workflows exactly as its doc gives it,
    // retagged to the fixture's pin, so the doc and this check can't drift apart (kanon#152).
    const docCaller = (doc: string, workflow: string) => {
      const marker = `yedeya-labs/kanon/.github/workflows/${workflow}.yml@`;
      const block = [...readFileSync(join(ROOT, doc), 'utf8').matchAll(/```yaml\n([\s\S]*?)```/g)].map((m) => m[1]!).find((b) => b.includes(marker));
      if (!block) throw new Error(`${doc} gives no caller of ${workflow}.yml; update this test`);
      return block.replace(/@v\d+\.\d+\.\d+/g, '@v1.2.3');
    };
    const releaseCaller = () => docCaller('docs/release.md', 'release');
    it('holds the release caller docs/release.md gives to no caller rule: it is not a lane', () => {
      const t = adopter();
      t.write('.github/workflows/release.yml', releaseCaller());
      const r = check(t);
      expect(r.status, r.out).toBe(0);
      expect(r.out).toContain('4 lane caller(s) pass');
    });
    it('holds the apps-check caller docs/apps.md gives to no caller rule either (kanon#154)', () => {
      const t = adopter();
      t.write('.github/workflows/apps-check.yml', docCaller('docs/apps.md', 'apps-check'));
      const r = check(t);
      expect(r.status, r.out).toBe(0);
      expect(r.out).toContain('4 lane caller(s) pass');
    });
    it.each([
      ['docs/release.md', 'release'],
      ['docs/apps.md', 'apps-check'],
    ])('still refuses `secrets: inherit` on the %s caller of Kanon\'s %s workflow (decision 7)', (doc, wf) => {
      red((t) => {
        const f = `.github/workflows/${wf}.yml`;
        t.write(f, docCaller(doc, wf));
        t.edit(f, (d) => { job(d).secrets = 'inherit'; });
      }, new RegExp(`${wf}\\.yml,title=lane-check::the job \`[a-z]+\` calls Kanon's ${wf} workflow with \`secrets: inherit\``));
    });
    it.each([
      ['docs/release.md', 'release'],
      ['docs/apps.md', 'apps-check'],
    ])('refuses the %s caller of Kanon\'s %s workflow with a secret mapped to `toJSON(secrets)` (kanon#1799)', (doc, wf) => {
      red((t) => {
        const f = `.github/workflows/${wf}.yml`;
        t.write(f, docCaller(doc, wf));
        // The release caller maps no secret until a Releaser is added; then it maps its two.
        t.edit(f, (d) => {
          const s = (job(d).secrets ??= { RELEASER_APP_ID: '${{ secrets.RELEASER_APP_ID }}' }) as Record<string, string>;
          s[Object.keys(s)[0]!] = '${{ toJSON(secrets) }}';
        });
      }, new RegExp(`${wf}\\.yml,title=lane-check::the job \`[a-z]+\` calls Kanon's ${wf} workflow and maps \`[A-Za-z0-9_-]+\` to \`\\$\\{\\{ toJSON\\(secrets\\) \\}\\}\``));
    });
    it('still pins the release caller to the one version', () =>
      red((t) => t.write('.github/workflows/release.yml', releaseCaller().replace('@v1.2.3', '@v1.2.4')), 'pin v1.2.3,v1.2.4'));
    it('still refuses a lane caller beside it that maps no secrets', () =>
      red((t) => { t.write('.github/workflows/release.yml', releaseCaller()); t.edit(TRIAGE, (d) => { delete job(d).secrets; }); }, 'agent-triage.yml,title=lane-check::maps no secrets explicitly'));
    it('refuses a repository with no lane caller at all', () =>
      red((t) => { for (const f of ['agent-triage', 'agent-implement', 'agent-implement-revise', 'agent-lead-revise']) t.rm(`.github/workflows/${f}.yml`); }, 'no workflow calls a Kanon lane'));
  });
});
