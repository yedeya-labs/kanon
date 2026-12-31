# Changelog

## [0.47.0](https://github.com/yedeya-labs/kanon/compare/candidate-v0.46.0...candidate-v0.47.0) (2026-12-31)


### ⚠ BREAKING CHANGES

* **lanes:** a caller of the Overseer lane must grant `pull-requests: read`; without it the caller fails to start on every trigger.

### Features

* **lanes:** add the upgrade lane, which files the upgrade issue for the Implementer ([#1936](https://github.com/yedeya-labs/kanon/issues/1936)) ([9b894b3](https://github.com/yedeya-labs/kanon/commit/9b894b3465791281ce2fe11b945772d045a45230))
* **lanes:** read the Kanon upgrades choice and resolve the upgrade's target ([#1923](https://github.com/yedeya-labs/kanon/issues/1923)) ([a9bc7d3](https://github.com/yedeya-labs/kanon/commit/a9bc7d345ba18e4ad0d99346a13af99f2458da70))


### Bug Fixes

* **deploy:** count an environment's issue as the lane's only when the workflow token filed it with `bug` ([#1946](https://github.com/yedeya-labs/kanon/issues/1946)) ([6fd10c3](https://github.com/yedeya-labs/kanon/commit/6fd10c3e37fc8f41a6b514571b7e832a3ebe1c94))
* **dispatch-sweep:** only a member's comment answers or holds an issue ([#1931](https://github.com/yedeya-labs/kanon/issues/1931)) ([4165eb5](https://github.com/yedeya-labs/kanon/commit/4165eb56b0c696bd2e647a01e13cd7fe200d3455))
* **lanes:** hold an upgrade candidate to the promotion's whole end-to-end gate ([#1935](https://github.com/yedeya-labs/kanon/issues/1935)) ([755c834](https://github.com/yedeya-labs/kanon/commit/755c834d0cb191b2088b5c3dd58391756cc83d16))
* **lanes:** probe reads that carry shell syntax, and send `$` patterns to Grep ([#1929](https://github.com/yedeya-labs/kanon/issues/1929)) ([de97d94](https://github.com/yedeya-labs/kanon/commit/de97d94d48558c3c84c6d0a1a0e40b7fce7635f1))
* **lanes:** start the rebase lane and the Overseer after a merge without pull_request_target ([#1934](https://github.com/yedeya-labs/kanon/issues/1934)) ([3992992](https://github.com/yedeya-labs/kanon/commit/3992992ab690735381d605220ed470628e023860))
* **release:** only the release-PR guard's own comment stops it refusing a stale head again ([#1928](https://github.com/yedeya-labs/kanon/issues/1928)) ([804a266](https://github.com/yedeya-labs/kanon/commit/804a2662bc2e658a1fc4cc5be10f5e94514df772))
* **rulebook:** state K-MERGE-14's one retry of a re-requested review ([#1901](https://github.com/yedeya-labs/kanon/issues/1901)) ([50deabb](https://github.com/yedeya-labs/kanon/commit/50deabb072266b8e839be5fb26f1aa49d94ebb0e))


### Documentation

* **metrics:** refresh the public metrics page ([#1750](https://github.com/yedeya-labs/kanon/issues/1750)) ([cbe4ed7](https://github.com/yedeya-labs/kanon/commit/cbe4ed7ea1e3af9f8c2de22c6b2dfc9274948d72))
* point the docs at v0.45.0 ([#1749](https://github.com/yedeya-labs/kanon/issues/1749)) ([f05c396](https://github.com/yedeya-labs/kanon/commit/f05c39603c2ef57211580e7eac03123c343e985e))
* **projects:** brief for [#1718](https://github.com/yedeya-labs/kanon/issues/1718), an opt-in upgrade lane that carries a repository to each new Kanon release ([#1719](https://github.com/yedeya-labs/kanon/issues/1719)) ([e381afb](https://github.com/yedeya-labs/kanon/commit/e381afbe32e37502164fe0863ab8fc4c9d5f16c0))


### CI

* **deps:** Bump the github-actions group across 2 directories with 2 updates ([#1926](https://github.com/yedeya-labs/kanon/issues/1926)) ([f447d9d](https://github.com/yedeya-labs/kanon/commit/f447d9dcd4d9aa08f48a0e1bd9b019a270a57e93))
* **deps:** run Kanon on candidate v0.46.0 ([#1925](https://github.com/yedeya-labs/kanon/issues/1925)) ([0e301ab](https://github.com/yedeya-labs/kanon/commit/0e301abab9cd2ab467f0e4a44c2844d1fa8d8ce7))

## [0.46.0](https://github.com/yedeya-labs/kanon/compare/candidate-v0.45.0...candidate-v0.46.0) (2026-12-22)


### Features

* **overseer:** run the Overseer on Claude Fable 5.2 ([#1910](https://github.com/yedeya-labs/kanon/issues/1910)) ([c6aa0f9](https://github.com/yedeya-labs/kanon/commit/c6aa0f9488e7e859a25acdf3169bf4db82139c0d))


### Bug Fixes

* **adoption:** say the pinned red-test check reads the default branch's code areas ([#1768](https://github.com/yedeya-labs/kanon/issues/1768)) ([dd281b5](https://github.com/yedeya-labs/kanon/commit/dd281b5f8f333421f3bedec10b5720e282ac5cae))
* **agent-classify:** encode the agent's text in the classifier's annotation ([#1842](https://github.com/yedeya-labs/kanon/issues/1842)) ([2eb7f3f](https://github.com/yedeya-labs/kanon/commit/2eb7f3f1eb053b10a0231bff2cbc28f56c98ef90))
* **agent-review:** print the filter's file lists on one line ([#1863](https://github.com/yedeya-labs/kanon/issues/1863)) ([a0cafbf](https://github.com/yedeya-labs/kanon/commit/a0cafbf58c88d9b1da0e21b84d3ca9a58efdf41d))
* **agent-setup:** require the role for a run that mints an App ([#1735](https://github.com/yedeya-labs/kanon/issues/1735)) ([24956f9](https://github.com/yedeya-labs/kanon/commit/24956f93998e3a6571d7282612472660cebec473))
* **backstop:** never re-add gate-candidate to a declined follow-up ([#1758](https://github.com/yedeya-labs/kanon/issues/1758)) ([2220554](https://github.com/yedeya-labs/kanon/commit/22205549c74f28ff173de642674a6a618a309fb9))
* **brief-guard:** fail a decomposition item that carries no kind label ([#1880](https://github.com/yedeya-labs/kanon/issues/1880)) ([c5a8b04](https://github.com/yedeya-labs/kanon/commit/c5a8b04c676c5ac7d95d20bc6b62fde854699bcd))
* **citation-guard:** count a file's lines without its trailing newline ([#1732](https://github.com/yedeya-labs/kanon/issues/1732)) ([43661e9](https://github.com/yedeya-labs/kanon/commit/43661e9d6248a094bd7c63a9392b93a2f5db57e5))
* **cli:** refuse an inline value on kanon status's --json and --help ([#1860](https://github.com/yedeya-labs/kanon/issues/1860)) ([43e5074](https://github.com/yedeya-labs/kanon/commit/43e50749a98e461a4cdcf905788477e10696c0e7))
* **code-audit:** count lines_cited from the report's citations only ([#1759](https://github.com/yedeya-labs/kanon/issues/1759)) ([c6749d0](https://github.com/yedeya-labs/kanon/commit/c6749d09d6fef10eeafa79f074225d0964356892))
* **deploy:** read a superseded deployment GitHub marked inactive as the previous success ([#1757](https://github.com/yedeya-labs/kanon/issues/1757)) ([31711e6](https://github.com/yedeya-labs/kanon/commit/31711e62925cf4b97d60684cf04003acffdbfff1))
* **deploy:** read every page of a CI run's jobs and of an environment's deployments ([#1883](https://github.com/yedeya-labs/kanon/issues/1883)) ([4e3e5c8](https://github.com/yedeya-labs/kanon/commit/4e3e5c8af33f2e0058b9112914bbe067c944df6a))
* **deploy:** say the supersede check can't refuse under the no-environments fallback ([#1886](https://github.com/yedeya-labs/kanon/issues/1886)) ([345b366](https://github.com/yedeya-labs/kanon/commit/345b366bbd8e15c741d55194920e4857ad52353d))
* **digest:** name the Stakeholder as the gate candidates' decider ([#1736](https://github.com/yedeya-labs/kanon/issues/1736)) ([52bd723](https://github.com/yedeya-labs/kanon/commit/52bd7233babbe6781ffba8ccad537186e1f36fc7))
* **digests:** drop the digests' fallback to a dearer model ([#1844](https://github.com/yedeya-labs/kanon/issues/1844)) ([f03a7d5](https://github.com/yedeya-labs/kanon/commit/f03a7d5522ac3f01d9f1936c4a09cf386b7aa737))
* **dispatch-sweep:** hold an issue a person reserved with qa:human-action ([#1908](https://github.com/yedeya-labs/kanon/issues/1908)) ([82fd8f8](https://github.com/yedeya-labs/kanon/commit/82fd8f867314beb11322c9ace67552b23f5e5f25))
* **dispatch-sweep:** read every open PR and issue, not the newest 100 or 500 ([#1810](https://github.com/yedeya-labs/kanon/issues/1810)) ([25eb352](https://github.com/yedeya-labs/kanon/commit/25eb35206c892dd418bc75baa5bbf1de0310d010))
* **doctor:** ask nothing about a stub hook against a release with no setupHook ([#1875](https://github.com/yedeya-labs/kanon/issues/1875)) ([3030eec](https://github.com/yedeya-labs/kanon/commit/3030eec09104819169d50fbc6a802c4ac4ccf84e))
* **doctor:** give exit code 2 the status error in the doctor tables ([#1760](https://github.com/yedeya-labs/kanon/issues/1760)) ([5e76ad5](https://github.com/yedeya-labs/kanon/commit/5e76ad5a0476176b6d032df26d193d232c05013a))
* **doctor:** report two Other App rows that name one App ([#1795](https://github.com/yedeya-labs/kanon/issues/1795)) ([26f67eb](https://github.com/yedeya-labs/kanon/commit/26f67eb403a77e6bdd6f88888f1bfac0bd77298c))
* **init:** document a removed file's null content and the stale-holder error in kanon-init/v1 ([#1884](https://github.com/yedeya-labs/kanon/issues/1884)) ([8fd329f](https://github.com/yedeya-labs/kanon/commit/8fd329f2788fa1d21c329a5d074d6881f77a763c))
* **label-guard:** read comma lists, -l, argument arrays and every declared file ([#1881](https://github.com/yedeya-labs/kanon/issues/1881)) ([72176b5](https://github.com/yedeya-labs/kanon/commit/72176b51c5cceddb5994f9fa128e3d208db7571c))
* **labels:** create the labels a spread or REST filing applies before applying them ([#1846](https://github.com/yedeya-labs/kanon/issues/1846)) ([ee8e23b](https://github.com/yedeya-labs/kanon/commit/ee8e23bc95383df493767b81e3ec8328cb5717a0))
* **lane-check:** hold each secret a non-lane Kanon call maps to one repository secret ([#1807](https://github.com/yedeya-labs/kanon/issues/1807)) ([7fce04e](https://github.com/yedeya-labs/kanon/commit/7fce04ee4a34ba26a4d6e17631f130ddfaa189b5))
* **lanes:** drop the fallback model from the verify-acs and runtime-sweep arms ([#1774](https://github.com/yedeya-labs/kanon/issues/1774)) ([d1e62db](https://github.com/yedeya-labs/kanon/commit/d1e62dbd416f102f89e3c41385d2e5ddace63f43))
* **lead-revise:** require the Lead's role marker beside the Author App's login ([#1862](https://github.com/yedeya-labs/kanon/issues/1862)) ([edb5bef](https://github.com/yedeya-labs/kanon/commit/edb5befb4d607ac2ff9edb590fa1b9948379125b))
* **merge-gate:** read every page of a PR's reviews and its head's statuses ([#1899](https://github.com/yedeya-labs/kanon/issues/1899)) ([1b82460](https://github.com/yedeya-labs/kanon/commit/1b82460f7cb744e8e6c5590619c081cc178de3d6))
* **merge-gate:** refuse a review recover on a conflicting PR the rebase lane tried ([#1906](https://github.com/yedeya-labs/kanon/issues/1906)) ([ae2169f](https://github.com/yedeya-labs/kanon/commit/ae2169f848f91c24635b7c1820de1622ee0de354))
* **metrics:** leave a run with no cost out of the cache-savings share ([#1825](https://github.com/yedeya-labs/kanon/issues/1825)) ([61c70b4](https://github.com/yedeya-labs/kanon/commit/61c70b4b9fffdedee90e8be52b853e8eebb3bdae))
* **metrics:** retry the REST read of a PR's renamed files ([#1812](https://github.com/yedeya-labs/kanon/issues/1812)) ([e97b06a](https://github.com/yedeya-labs/kanon/commit/e97b06aaa109353b12fbb0bbdd6b2bbcf474e8f1))
* **metrics:** write ac_count on work-item rows, and name the fields not collected ([#1841](https://github.com/yedeya-labs/kanon/issues/1841)) ([673d22d](https://github.com/yedeya-labs/kanon/commit/673d22d66ebfa2294b39e244e70c93aab5b6d568))
* **overseer:** file an audit over GitHub's size limit, and fold the ledger deltas in ([#1909](https://github.com/yedeya-labs/kanon/issues/1909)) ([4d6b245](https://github.com/yedeya-labs/kanon/commit/4d6b2451259015929adb617fa0cae6573938f204))
* **pr-title:** drop the type table's Deploys column, which no code delivers ([#1775](https://github.com/yedeya-labs/kanon/issues/1775)) ([4e694bf](https://github.com/yedeya-labs/kanon/commit/4e694bf9f70fcb7501e7e194ee6f251a17548e2f))
* **review:** describe the review lane as it is in K-AGENT-22 and its annotations ([#1864](https://github.com/yedeya-labs/kanon/issues/1864)) ([6514a92](https://github.com/yedeya-labs/kanon/commit/6514a9214395f88f80fb65800437b442bb4a89b0))
* **rulebook:** give K-LAYOUT-10's doctor waiver its `for` items ([#1797](https://github.com/yedeya-labs/kanon/issues/1797)) ([3c5bd4f](https://github.com/yedeya-labs/kanon/commit/3c5bd4ff56c707b8ff6fd1d2691af4293395a8d2))
* **rulebook:** K-LAYOUT-6 no longer says an agent's commits are authored under its persona ([#1733](https://github.com/yedeya-labs/kanon/issues/1733)) ([31beb4f](https://github.com/yedeya-labs/kanon/commit/31beb4f996ff268dcc5818d24cf06cda1de69466))
* **rulebook:** name KANON_CHAT_DEPLOY in K-AGENT-47's Enforced-by ([#1796](https://github.com/yedeya-labs/kanon/issues/1796)) ([c36c537](https://github.com/yedeya-labs/kanon/commit/c36c5370d4c45a142a3d0cd5a50f949ab0514b65))
* **search-scope:** read GraphQL issue searches in every SearchType spelling ([#1843](https://github.com/yedeya-labs/kanon/issues/1843)) ([5de6535](https://github.com/yedeya-labs/kanon/commit/5de6535638d6bbf057077aea4260d7eeec207f2a))
* **spec-ids:** read every open PR's claims, not the newest 200 ([#1791](https://github.com/yedeya-labs/kanon/issues/1791)) ([7460877](https://github.com/yedeya-labs/kanon/commit/7460877b0b43e0e45d527c1d98daa709827a8f3a))
* **spec-ids:** read every test-convention language in the reference corpus ([#1811](https://github.com/yedeya-labs/kanon/issues/1811)) ([ebf3fdc](https://github.com/yedeya-labs/kanon/commit/ebf3fdc6f1e64ed8710f82c87a89d9e2521d7758))
* **spec-ids:** stop on an unparseable id registry instead of reading it as empty ([#1808](https://github.com/yedeya-labs/kanon/issues/1808)) ([eafc54e](https://github.com/yedeya-labs/kanon/commit/eafc54ea09f779eca4d3e93026f9f175c1fc1bd9))
* **spec-lib:** end a spec's preamble at its first ## heading outside a fence ([#1809](https://github.com/yedeya-labs/kanon/issues/1809)) ([6e3e5bf](https://github.com/yedeya-labs/kanon/commit/6e3e5bf3c864049a6a8c9d3f1597c8340ab1fa27))
* **spec:** read .jsx, .cjs, .mts and .cts suffixed files as tests ([#1734](https://github.com/yedeya-labs/kanon/issues/1734)) ([cb77bde](https://github.com/yedeya-labs/kanon/commit/cb77bde54ec8115bd223e74d17a0a64c654cfc5d))
* **status:** ghReader refuses a GraphQL mutation or subscription before it runs gh ([#1895](https://github.com/yedeya-labs/kanon/issues/1895)) ([165f1d9](https://github.com/yedeya-labs/kanon/commit/165f1d9bb191baa5b6de931940ee3f2637f88106))
* **status:** lift the gate's brief pattern in the readiness re-ask ([#1859](https://github.com/yedeya-labs/kanon/issues/1859)) ([73e0ad0](https://github.com/yedeya-labs/kanon/commit/73e0ad03644d20627afd4c34dffc30021ee855c6))
* **status:** list a bail the implement lane asked about as a scope-first-bail stop ([#1840](https://github.com/yedeya-labs/kanon/issues/1840)) ([4715e54](https://github.com/yedeya-labs/kanon/commit/4715e547306d86c74805070c696a940650a38306))
* **status:** read a person's draft or closed pull request for the person's conditions ([#1826](https://github.com/yedeya-labs/kanon/issues/1826)) ([92ecf25](https://github.com/yedeya-labs/kanon/commit/92ecf259ba9f4846a4774489da55f8ddc65ab4b5))
* **sweep:** hold an issue when the run list or its label events can't be read ([#1907](https://github.com/yedeya-labs/kanon/issues/1907)) ([5ac305e](https://github.com/yedeya-labs/kanon/commit/5ac305eb1bf4f95933b85f3782188a96bf431d12))
* **sweep:** hold an issue whose run a reply to a bail restarted ([#1731](https://github.com/yedeya-labs/kanon/issues/1731)) ([656833b](https://github.com/yedeya-labs/kanon/commit/656833bbe2741113b0a0c944e441f65c732cd4dd))
* **telemetry:** jev splits a finding's rules and kanon_paths as the schema stores them ([#1861](https://github.com/yedeya-labs/kanon/issues/1861)) ([90f2831](https://github.com/yedeya-labs/kanon/commit/90f2831153a7f2aedf292c08e0bfeb62c71246db))
* **telemetry:** record a candidate tag's release in kanon_version ([#1833](https://github.com/yedeya-labs/kanon/issues/1833)) ([b332435](https://github.com/yedeya-labs/kanon/commit/b332435bbebaac6c5b8087322b05d510efa0e562))
* **tests:** hold every script a no-install job runs to Node's built-ins ([#1777](https://github.com/yedeya-labs/kanon/issues/1777)) ([e0de74b](https://github.com/yedeya-labs/kanon/commit/e0de74b2594ffc8a2d34835266adb4fb6cfc15b8))


### Documentation

* **metrics:** refresh the public metrics page ([#1712](https://github.com/yedeya-labs/kanon/issues/1712)) ([2597f8d](https://github.com/yedeya-labs/kanon/commit/2597f8dc94694856a7089beb255f5b5c4c242167))
* **qa-store:** name the deploy lane's id-token holders ([#1776](https://github.com/yedeya-labs/kanon/issues/1776)) ([1794ed6](https://github.com/yedeya-labs/kanon/commit/1794ed698666954d9ef2f816dd55f3cbbb1b9181))


### Tests

* hold K-WORK-10 and K-WORK-8 tests to the files their rules name ([#1845](https://github.com/yedeya-labs/kanon/issues/1845)) ([4e4e9c5](https://github.com/yedeya-labs/kanon/commit/4e4e9c5c68427b66d4722e19f6cb726554ee9394))


### CI

* **deps:** Bump anthropics/claude-code-action from 1.0.267 to 1.0.269 in /actions/agent-run in the github-actions group across 1 directory ([#1711](https://github.com/yedeya-labs/kanon/issues/1711)) ([3e3dc82](https://github.com/yedeya-labs/kanon/commit/3e3dc8238c6292bf2bb5b32e478677571a1716fd))
* **deps:** Bump anthropics/claude-code-action from 1.0.269 to 1.0.296 in /actions/agent-run in the github-actions group across 1 directory ([#1747](https://github.com/yedeya-labs/kanon/issues/1747)) ([488a542](https://github.com/yedeya-labs/kanon/commit/488a542eb60d0c71a08be381f7d29f184de826ec))
* **deps:** run Kanon on candidate v0.45.0 ([#1739](https://github.com/yedeya-labs/kanon/issues/1739)) ([2a87d89](https://github.com/yedeya-labs/kanon/commit/2a87d89f5170467df13cc3ab5ab2e45b94f85ad2))

## [0.45.0](https://github.com/yedeya-labs/kanon/compare/candidate-v0.44.0...candidate-v0.45.0) (2026-11-09)


### Features

* **apps:** reuse Apps by slug alone, the key found in Downloads, and record each App's ID ([#1625](https://github.com/yedeya-labs/kanon/issues/1625)) ([e67cf07](https://github.com/yedeya-labs/kanon/commit/e67cf079d6d4cff04bcad8b2700c02654081e2a8))
* **implement:** a scope-first bail waits in the inbox, and a member's reply restarts it ([#1672](https://github.com/yedeya-labs/kanon/issues/1672)) ([9728d3a](https://github.com/yedeya-labs/kanon/commit/9728d3a62d3732d48579667976f1bb044b694e6a))
* **init:** CI runs the brief guard with a Lead lane, and the gates after the hook ([#1619](https://github.com/yedeya-labs/kanon/issues/1619)) ([9202230](https://github.com/yedeya-labs/kanon/commit/92022300a872a02d456d5eb2ae85fcb0c51ee1dd))
* **review:** review a labelled draft once it is marked ready for review ([#1664](https://github.com/yedeya-labs/kanon/issues/1664)) ([14ddf76](https://github.com/yedeya-labs/kanon/commit/14ddf768d0ee115f80679a1fcfb41d5d460e485e))
* **skills:** adopt and upgrade keep a friction log, and file it only on a yes ([#1628](https://github.com/yedeya-labs/kanon/issues/1628)) ([58b4913](https://github.com/yedeya-labs/kanon/commit/58b491387e5a2350461f5a41971ce6b7c4731179))
* **sweep:** file one issue for a red default branch, and have the Reviewer check the base first ([#1659](https://github.com/yedeya-labs/kanon/issues/1659)) ([d665202](https://github.com/yedeya-labs/kanon/commit/d665202b1d42991dc94b145665fc652a6adb9cb2))


### Bug Fixes

* **actions:** run the composite actions' scripts on Kanon's Node, from a node input post-hook lanes pass ([#1680](https://github.com/yedeya-labs/kanon/issues/1680)) ([3e3cef6](https://github.com/yedeya-labs/kanon/commit/3e3cef6ea219d3c1b6338608c46bccc981800580))
* **adopt:** a write step that quotes GitHub's refusal never sends the person for another token ([#1648](https://github.com/yedeya-labs/kanon/issues/1648)) ([4affbeb](https://github.com/yedeya-labs/kanon/commit/4affbeb120b9c683194e11a658a20825eaba2270))
* **adopt:** take the install path's settings file, stop on another ref, relay the token's needs ([#1615](https://github.com/yedeya-labs/kanon/issues/1615)) ([a3b2161](https://github.com/yedeya-labs/kanon/commit/a3b21613d64f94a3e9472e3d48ba43bc0ae986c0))
* **agent-run:** an agent that stops on a precondition it finds mid-run warns, and its row is failed ([#1635](https://github.com/yedeya-labs/kanon/issues/1635)) ([f9972ca](https://github.com/yedeya-labs/kanon/commit/f9972ca44561c7c1a98311f5a7c0b1c98ab383eb))
* **brief-guard:** check the cost and observability sections for what K-LAYOUT-13 asks, and nothing more ([#1707](https://github.com/yedeya-labs/kanon/issues/1707)) ([d95fe5c](https://github.com/yedeya-labs/kanon/commit/d95fe5c844e1445c03fce56f8b0973d1024baf42))
* **brief-guard:** read awaiting the Owner, the Maintainer or the Stakeholder as an open mark ([#1699](https://github.com/yedeya-labs/kanon/issues/1699)) ([f6c3d7f](https://github.com/yedeya-labs/kanon/commit/f6c3d7f863454df77faf02078b4864d0cadd9067))
* **citation-guard:** fail a range that drifted off the text its sentence quotes ([#1709](https://github.com/yedeya-labs/kanon/issues/1709)) ([2041633](https://github.com/yedeya-labs/kanon/commit/2041633e5a53e3f96346c0f848f9cbab653fd5a6))
* **cli:** name gh api user, not gh auth status, in the refused-token fix ([#1636](https://github.com/yedeya-labs/kanon/issues/1636)) ([068f764](https://github.com/yedeya-labs/kanon/commit/068f764bcd6de53143cb095f0642a5b6e72dcb80))
* **doctor-skill:** offer no apps-check dispatch before apps-check.yml is on the default branch ([#1642](https://github.com/yedeya-labs/kanon/issues/1642)) ([24b10d2](https://github.com/yedeya-labs/kanon/commit/24b10d239297a18a6f34e3b74bc1ba430246652c))
* **doctor:** a waiver is not called stale while a workflow can't be read ([#1703](https://github.com/yedeya-labs/kanon/issues/1703)) ([ec0a33d](https://github.com/yedeya-labs/kanon/commit/ec0a33dd5faf4ee12fe582c6d11b5430c3e86811))
* **doctor:** name a user-level or managed kanon marketplace that overrides the repository's pin ([#1627](https://github.com/yedeya-labs/kanon/issues/1627)) ([b29229f](https://github.com/yedeya-labs/kanon/commit/b29229fc36e07751086034b009396452c05a012e))
* **doctor:** name an unlisted apps-check's real cause, and note two checks a fresh install can't pass yet ([#1612](https://github.com/yedeya-labs/kanon/issues/1612)) ([16963dc](https://github.com/yedeya-labs/kanon/commit/16963dc49389754a6c8792225ad99340c570fe5c))
* **doctor:** read Kanon's public repository without a token GitHub refuses there ([#1640](https://github.com/yedeya-labs/kanon/issues/1640)) ([d559c76](https://github.com/yedeya-labs/kanon/commit/d559c76af803859a38a5454f4f94e00cfd2e86f3))
* **doctor:** read the kanon marketplace entry from the managed drop-ins and the local settings too ([#1634](https://github.com/yedeya-labs/kanon/issues/1634)) ([70a3ccc](https://github.com/yedeya-labs/kanon/commit/70a3ccc087110e3380e16035127413a22b836f4f))
* **doctor:** say a waiver bullet's items after `for` need backticks, with the bullet to write ([#1621](https://github.com/yedeya-labs/kanon/issues/1621)) ([bbf8316](https://github.com/yedeya-labs/kanon/commit/bbf831610341ec7ce51b2ca38b7db4c88d6747b9))
* **implement:** one restart per bail, an ask that matches the caller, and a question waits again ([#1682](https://github.com/yedeya-labs/kanon/issues/1682)) ([363d2dd](https://github.com/yedeya-labs/kanon/commit/363d2ddd3f6f56309be429a497a978bbc347bb69))
* **implement:** post the closing comment from the push job, and send undelivered work to a person ([#1654](https://github.com/yedeya-labs/kanon/issues/1654)) ([60b4bb1](https://github.com/yedeya-labs/kanon/commit/60b4bb1386d2b7e56284d165980844bc555a9e07))
* **implement:** refuse an issue that waits on a person's decision, and never label one for the Implementer ([#1653](https://github.com/yedeya-labs/kanon/issues/1653)) ([7016165](https://github.com/yedeya-labs/kanon/commit/701616520af297293d9f577e2ec113b5c1276247))
* **implement:** state no suite total in a pull request body, and let revise fix a description finding ([#1688](https://github.com/yedeya-labs/kanon/issues/1688)) ([28f7cc3](https://github.com/yedeya-labs/kanon/commit/28f7cc3933065c18a5d1eaad3d6d750262378010))
* **implement:** the bail ask reads issue_comment from the caller's parsed on: alone ([#1686](https://github.com/yedeya-labs/kanon/issues/1686)) ([fabc189](https://github.com/yedeya-labs/kanon/commit/fabc189340afcfeedbfc46d04bc8f0a63ba38a12))
* **init:** --help gives the current defaults of --claude-auth and --test-database ([#1700](https://github.com/yedeya-labs/kanon/issues/1700)) ([c1c2eb2](https://github.com/yedeya-labs/kanon/commit/c1c2eb26fa35b4c32889acf47c60a33ce3eed679))
* **init:** --replace-uncommitted never replaces the project's own release workflow ([#1641](https://github.com/yedeya-labs/kanon/issues/1641)) ([e6064f1](https://github.com/yedeya-labs/kanon/commit/e6064f100cbc2c84626e1dcbd9d6b75847034668))
* **init:** --upstream-findings alone no longer removes the telemetry caller ([#1702](https://github.com/yedeya-labs/kanon/issues/1702)) ([64eafc3](https://github.com/yedeya-labs/kanon/commit/64eafc359e5eb27dc33a67b3be88dcaa4c8f60f3))
* **init:** remove a file a changed answer turns off, and waive the notes of install choices ([#1624](https://github.com/yedeya-labs/kanon/issues/1624)) ([3f14fce](https://github.com/yedeya-labs/kanon/commit/3f14fcef12b73a6e0b8fa2c470f98b3d4269591f))
* **init:** retry gh on a rate limit or 5xx, and never report one as a missing permission ([#1620](https://github.com/yedeya-labs/kanon/issues/1620)) ([3877745](https://github.com/yedeya-labs/kanon/commit/38777459702a4a4af51bfbeb8405a3c9b6f7882c))
* **init:** the write loop removes what removedFiles lists, the set the summary counts ([#1647](https://github.com/yedeya-labs/kanon/issues/1647)) ([7ebe9b9](https://github.com/yedeya-labs/kanon/commit/7ebe9b9c466ee1932ee5076726bbed9a963f11b8))
* **label-guard:** skip the cohort check where there is no capability ledger and the watch is off ([#1701](https://github.com/yedeya-labs/kanon/issues/1701)) ([69188b9](https://github.com/yedeya-labs/kanon/commit/69188b9034ac03f90659579074dd5b4f599b7778))
* **lanes:** run Kanon's scripts after the project-setup hook on Kanon's Node, from the kanon step's outputs ([#1675](https://github.com/yedeya-labs/kanon/issues/1675)) ([ea79033](https://github.com/yedeya-labs/kanon/commit/ea79033391c5abc4145addcf6338feea06ee7136))
* **lead:** keep every pending brief dispatch, so several mandates all run ([#1611](https://github.com/yedeya-labs/kanon/issues/1611)) ([4bd3363](https://github.com/yedeya-labs/kanon/commit/4bd3363ccc44ed57769a08af1e3299fd3b4c2d4e))
* **merge-gate:** count a once-per-head marker only from the Merger, on every page ([#1704](https://github.com/yedeya-labs/kanon/issues/1704)) ([8b83718](https://github.com/yedeya-labs/kanon/commit/8b83718637b7b2a7c89bcf3b9518697354d21bc4))
* **project-digest:** the narrative prompt names a decision hold as the third cause ([#1674](https://github.com/yedeya-labs/kanon/issues/1674)) ([28aa89a](https://github.com/yedeya-labs/kanon/commit/28aa89a28d27818dc46b681a558855d118641d05))
* **review:** count a red check as the base's only when the same tests fail there ([#1690](https://github.com/yedeya-labs/kanon/issues/1690)) ([45976fc](https://github.com/yedeya-labs/kanon/commit/45976fc516c25d7d1230f75dbed33ee688ed3655))
* **review:** skip drafts, and find a force-pushed head's PR in CI's own payload ([#1650](https://github.com/yedeya-labs/kanon/issues/1650)) ([2a02955](https://github.com/yedeya-labs/kanon/commit/2a02955a5bc5b1741ce7d16eb4eb4d77008ac329))
* **review:** the Reviewer files every defect or gap it names and doesn't fold in ([#1656](https://github.com/yedeya-labs/kanon/issues/1656)) ([1a83ead](https://github.com/yedeya-labs/kanon/commit/1a83ead90ec8240f85406edb2d9b924d1eb04bb5))
* **spec-coverage:** stop with a plain message on a missing or malformed locked set, and init writes the empty one ([#1645](https://github.com/yedeya-labs/kanon/issues/1645)) ([8d0c2dc](https://github.com/yedeya-labs/kanon/commit/8d0c2dcb113a1d4eb22cc6faac06be13dd4e2bb7))
* **spine:** run the run summary with Kanon's path and Node from the kanon step's outputs ([#1666](https://github.com/yedeya-labs/kanon/issues/1666)) ([aa74b09](https://github.com/yedeya-labs/kanon/commit/aa74b0916dc51765d66b2c19c549c056110eba46))
* **upgrade:** target the candidate's tag until Kanon promotes it, then its stable release ([#1637](https://github.com/yedeya-labs/kanon/issues/1637)) ([8553de9](https://github.com/yedeya-labs/kanon/commit/8553de9393827276e3cc3971517298a4e71e14e8))


### Documentation

* **lanes:** the feeder's slot bullet names decision:needed, and the decision gate follows the membership gate's table ([#1689](https://github.com/yedeya-labs/kanon/issues/1689)) ([794aaac](https://github.com/yedeya-labs/kanon/commit/794aaac021a6ba885d6ef2638f18836df4cd56d3))
* **rulebook:** a brief's bail list binds whoever implements an item, and a reserved item's PR opens with its plan ([#1658](https://github.com/yedeya-labs/kanon/issues/1658)) ([128cea0](https://github.com/yedeya-labs/kanon/commit/128cea052fde77dd576af236b63793a187018194))
* **rulebook:** K-LAYOUT-6's Why says why a row records its App's ID ([#1646](https://github.com/yedeya-labs/kanon/issues/1646)) ([34ecee0](https://github.com/yedeya-labs/kanon/commit/34ecee06d6f78617061e879ca9b98cf73b4e00a9))
* the brief lane's comments name the tracking-issue refusal, and the friction log says how it is filed ([#1643](https://github.com/yedeya-labs/kanon/issues/1643)) ([5311d58](https://github.com/yedeya-labs/kanon/commit/5311d58d878e38318e841d9e09af0f614dce97cb))
* **triage-fix:** Revise mode says a description finding is the agent's to fix; plan 0013's init ranges follow the code ([#1706](https://github.com/yedeya-labs/kanon/issues/1706)) ([338f197](https://github.com/yedeya-labs/kanon/commit/338f197d52307ec428521dc852d4eba748229e6b))


### Tests

* **guard:** hold an action that starts Node in any way after the hook to the node input ([#1687](https://github.com/yedeya-labs/kanon/issues/1687)) ([671fe11](https://github.com/yedeya-labs/kanon/commit/671fe113557d50d85a25aaa34311ac2c195baa45))
* **lane-gate:** every trigger a caller template subscribes a lane to passes the membership gate ([#1673](https://github.com/yedeya-labs/kanon/issues/1673)) ([485309f](https://github.com/yedeya-labs/kanon/commit/485309f155526d316a85f6184f3f236c33b2292e))


### CI

* **deps:** Bump anthropics/claude-code-action from 1.0.266 to 1.0.267 in /actions/agent-run in the github-actions group across 1 directory ([#1684](https://github.com/yedeya-labs/kanon/issues/1684)) ([6bf8c1a](https://github.com/yedeya-labs/kanon/commit/6bf8c1aa8bfcc356d731607085582736e1b8d5cf))

## [0.44.0](https://github.com/yedeya-labs/kanon/compare/candidate-v0.43.0...candidate-v0.44.0) (2026-11-04)


### Features

* **deploy:** hand each environment's role to the hook from KANON_DEPLOY_TARGETS, and init writes the release workflow ([#1575](https://github.com/yedeya-labs/kanon/issues/1575)) ([c4647e4](https://github.com/yedeya-labs/kanon/commit/c4647e4e88fd81a190c083af1fe8c185759bd430))
* **doctor:** the plugin a person runs follows the pin, and says when it doesn't ([#1576](https://github.com/yedeya-labs/kanon/issues/1576)) ([8c0d381](https://github.com/yedeya-labs/kanon/commit/8c0d381b2fb6ac3c188e6d6f3accfb16330302c9))
* **init:** write "autoUpdate": true on the Kanon marketplace entry, so the plugin follows the pin ([#1590](https://github.com/yedeya-labs/kanon/issues/1590)) ([eec3b24](https://github.com/yedeya-labs/kanon/commit/eec3b2460e0c74bad5a42f0a323649ad85f5f107))
* **lane-check:** warn when the plugin's ref differs from the callers' pin, and plugin.behind can't be waived ([#1579](https://github.com/yedeya-labs/kanon/issues/1579)) ([d3481e5](https://github.com/yedeya-labs/kanon/commit/d3481e5927384c2a9b11a68a6d5257432bd7352d))
* **promote:** hold a candidate whose telemetry rows the deployed intake would refuse ([#1504](https://github.com/yedeya-labs/kanon/issues/1504)) ([51266dd](https://github.com/yedeya-labs/kanon/commit/51266dd1a944aae8a83b04537429fa5df9c0fcad))
* **status:** serve MCP 2026-07-28 beside a deprecated 2025-11-25 ([#1509](https://github.com/yedeya-labs/kanon/issues/1509)) ([abed009](https://github.com/yedeya-labs/kanon/commit/abed009059a9f6c6cc3dfeddaddb5c30ca29e0df))


### Bug Fixes

* **agent-classify:** bind the install marker to the job's check run, so a sibling matrix entry can't read it ([#1521](https://github.com/yedeya-labs/kanon/issues/1521)) ([9d36aad](https://github.com/yedeya-labs/kanon/commit/9d36aad5590ba03817fedb71573f1a540b4a7fa9))
* **deploy:** file the deploy lane's and the held promotion's issues on plan()'s bucket ([#1603](https://github.com/yedeya-labs/kanon/issues/1603)) ([78f3efa](https://github.com/yedeya-labs/kanon/commit/78f3efa947160606617b26f6a27daf84996931f7))
* **digest:** decide the Overseer heartbeat by what a workflow calls ([#1550](https://github.com/yedeya-labs/kanon/issues/1550)) ([693d3b2](https://github.com/yedeya-labs/kanon/commit/693d3b2e71ec8c7ee1fc64067cc88a2aaeffbd07))
* **docs:** state the Overseer's capability bound as one per scan, as K-SELF-17 does ([#1535](https://github.com/yedeya-labs/kanon/issues/1535)) ([ba1ec2b](https://github.com/yedeya-labs/kanon/commit/ba1ec2be263d26299322ceb576284f40b23f7093))
* **doctor:** pin.dependabot-unreached can't be waived, since lane-check fails it anyway ([#1513](https://github.com/yedeya-labs/kanon/issues/1513)) ([96194f6](https://github.com/yedeya-labs/kanon/commit/96194f612e7a9463ff391649ca643523b2ffc2d7))
* **implementer-status:** bind the first status to the branch the push job moved, without a branch list ([#1517](https://github.com/yedeya-labs/kanon/issues/1517)) ([c69b684](https://github.com/yedeya-labs/kanon/commit/c69b684e3522a38a4469722509e94826296d75f8))
* **init:** keep baseline playbooks out of the catalogue requirements, and two adopt-skill fixes ([#1572](https://github.com/yedeya-labs/kanon/issues/1572)) ([0649c27](https://github.com/yedeya-labs/kanon/commit/0649c27a6d5f55931ba4dc0d109590f13b009ee2))
* **init:** say when the token doesn't cover the repository, read the tag without it, stop on an all-repositories App, replace uncommitted older files ([#1571](https://github.com/yedeya-labs/kanon/issues/1571)) ([24c1fcd](https://github.com/yedeya-labs/kanon/commit/24c1fcd0ff46b4c421e7523df35f308573a54122))
* **lane-check:** match Kanon's owner and repository without case, as GitHub resolves them ([#1602](https://github.com/yedeya-labs/kanon/issues/1602)) ([99ddc55](https://github.com/yedeya-labs/kanon/commit/99ddc55639293acc33770b75b0d24de076047a4e))
* **lanes:** keep the starting map and the playbook excerpt out of an agent's commits ([#1540](https://github.com/yedeya-labs/kanon/issues/1540)) ([5daa6a3](https://github.com/yedeya-labs/kanon/commit/5daa6a337007ca65cb643156b78a797aaeef84ec))
* **lanes:** re-run the push jobs on their own, and check branches at push time ([#1506](https://github.com/yedeya-labs/kanon/issues/1506)) ([aacf47c](https://github.com/yedeya-labs/kanon/commit/aacf47c145aa922c5727f893893fe6ca1e323e47))
* **lanes:** run without a Releaser, and refuse a brief with no tracking issue ([#1562](https://github.com/yedeya-labs/kanon/issues/1562)) ([f33ad07](https://github.com/yedeya-labs/kanon/commit/f33ad07491c547d06c44a3498327f7db808bb101))
* **lanes:** the split lane's push and the revise lane's fix-push can be re-run on their own ([#1518](https://github.com/yedeya-labs/kanon/issues/1518)) ([5071c00](https://github.com/yedeya-labs/kanon/commit/5071c006a6181225b6dc6a5527dc9a3ca27281ef))
* **lead:** hold a project whose repository declares no reference environment ([#1606](https://github.com/yedeya-labs/kanon/issues/1606)) ([c63945e](https://github.com/yedeya-labs/kanon/commit/c63945eae7e667cecfb52f4f67a976d54bd19211))
* **release:** a candidate's skills and hooks run the CLI at the candidate's own tag ([#1561](https://github.com/yedeya-labs/kanon/issues/1561)) ([26bec92](https://github.com/yedeya-labs/kanon/commit/26bec92142128dab6957b8dd1e1dcbe63786f88c))
* **release:** the pin pull request's body names the plugin's ref only when it moved it ([#1546](https://github.com/yedeya-labs/kanon/issues/1546)) ([e7d9b19](https://github.com/yedeya-labs/kanon/commit/e7d9b19f945741a4d14b15a188186dd5a9ba3f0a))
* **review-reask:** count only a Reviewer verdict as reviewing the head ([#1536](https://github.com/yedeya-labs/kanon/issues/1536)) ([a16b2ac](https://github.com/yedeya-labs/kanon/commit/a16b2ac4894a877b6bd24579d2828c57ce1e30d0))
* **review:** name Kanon at the pinned tag as the incremental scope's origin ([#1537](https://github.com/yedeya-labs/kanon/issues/1537)) ([61ba72f](https://github.com/yedeya-labs/kanon/commit/61ba72fcb7129235eaee818254d27c3c761c4ad7))
* **skills:** explain the findings that don't block when doctor exits 0 ([#1539](https://github.com/yedeya-labs/kanon/issues/1539)) ([58a04b2](https://github.com/yedeya-labs/kanon/commit/58a04b215db3c850e14c42e457fe8dbf3c209152))
* **telemetry:** ask the store again on its 503 jwks-unavailable, and delay the rows it still refuses ([#1498](https://github.com/yedeya-labs/kanon/issues/1498)) ([90c37fe](https://github.com/yedeya-labs/kanon/commit/90c37fe5e082cd9c6fa8af640a7703b42a9655da))


### Documentation

* **deploy:** give the OIDC subject a role must trust, immutable for repositories created since 2026-07-15 ([#1560](https://github.com/yedeya-labs/kanon/issues/1560)) ([e07d259](https://github.com/yedeya-labs/kanon/commit/e07d259c9e8f578f3e5f8d8adc25c01c73e4c862))
* **metrics:** refresh the public metrics page ([#1580](https://github.com/yedeya-labs/kanon/issues/1580)) ([4b10a6a](https://github.com/yedeya-labs/kanon/commit/4b10a6a79c2e6e9ba7a759f0b10aa0a90e5806e0))
* name every kind of unwaivable finding, verifiedAs in the escalation file, and K-AGENT-50's guard ([#1519](https://github.com/yedeya-labs/kanon/issues/1519)) ([bfe06f9](https://github.com/yedeya-labs/kanon/commit/bfe06f98bd8834494c557cb6fcdcac349774c535))
* **rulebook:** K-LAYOUT-18 names the agent lanes' callers only ([#1514](https://github.com/yedeya-labs/kanon/issues/1514)) ([fb7ef51](https://github.com/yedeya-labs/kanon/commit/fb7ef517c67ca934f76342238e865a076a2f827a))
* **rulebook:** name fix-push's Actions read under [LANE-12], and keep K-AGENT-50's exceptions in one piece ([#1526](https://github.com/yedeya-labs/kanon/issues/1526)) ([431d84e](https://github.com/yedeya-labs/kanon/commit/431d84e338668a0a1db27f7582c4652cca35015c))
* **skills:** the doctor and adopt skills follow the Releaser fix and deploy targets ([#1589](https://github.com/yedeya-labs/kanon/issues/1589)) ([5353117](https://github.com/yedeya-labs/kanon/commit/53531176aaaf7bc6fc08e86e468bf47e062403c4))
* **status:** say the seal and KMS headers' calls happen at the startup key proof ([#1522](https://github.com/yedeya-labs/kanon/issues/1522)) ([ed255e5](https://github.com/yedeya-labs/kanon/commit/ed255e55214e45b00c8200450ef03bd195112140))
* **status:** the person's-PR readiness line names the decision hold, and the closure paragraph moves back ([#1523](https://github.com/yedeya-labs/kanon/issues/1523)) ([adfdfd1](https://github.com/yedeya-labs/kanon/commit/adfdfd1af41cde628169416a45541605375dba0e))


### Tests

* **adoption:** date the CLI rows by the plugin's ref and the skill's npx tag ([#1547](https://github.com/yedeya-labs/kanon/issues/1547)) ([572a34e](https://github.com/yedeya-labs/kanon/commit/572a34e36fb903d4b84e21ad6c59cadf519dfc0e))
* **merge-gate:** record that GitHub names the Merger App as mergedBy for its queued merges ([#1516](https://github.com/yedeya-labs/kanon/issues/1516)) ([448d027](https://github.com/yedeya-labs/kanon/commit/448d027b6d0df69224a519fe96315740fb9bb058))
* read .yaml workflows in the workflow-security and self-pinning guards ([#1601](https://github.com/yedeya-labs/kanon/issues/1601)) ([c72a81e](https://github.com/yedeya-labs/kanon/commit/c72a81ed2ff24858915be3d5f749763e0968957c))


### CI

* **deps:** Bump anthropics/claude-code-action from 1.0.262 to 1.0.263 in /actions/agent-run in the github-actions group across 1 directory ([#1520](https://github.com/yedeya-labs/kanon/issues/1520)) ([e500bb9](https://github.com/yedeya-labs/kanon/commit/e500bb95ae9f7c4e558b6ffc49e0ea41b6e383ad))
* **deps:** Bump anthropics/claude-code-action from 1.0.263 to 1.0.266 in /actions/agent-run in the github-actions group across 1 directory ([#1585](https://github.com/yedeya-labs/kanon/issues/1585)) ([1a301c8](https://github.com/yedeya-labs/kanon/commit/1a301c8f199a3f41915831a17eed7823081cd000))
* **deps:** run Kanon on candidate v0.43.0 ([#1527](https://github.com/yedeya-labs/kanon/issues/1527)) ([30706ab](https://github.com/yedeya-labs/kanon/commit/30706abffa5d2b35d2e7e37b263bf31e8b247217))
* **rebase:** start Kanon's rebase lane on implement and triage runs too ([#1543](https://github.com/yedeya-labs/kanon/issues/1543)) ([9b4fcc9](https://github.com/yedeya-labs/kanon/commit/9b4fcc9bc2befad0f4b12ecfa4b6fb2e96589f76))

## [0.43.0](https://github.com/yedeya-labs/kanon/compare/candidate-v0.42.0...candidate-v0.43.0) (2026-10-28)


### ⚠ BREAKING CHANGES

* **lanes:** An Author lane's agent no longer pushes, and a `push` job after it does. The agent commits on its runner, and a lane that opens a pull request has its agent write the request to `docs/.kanon-pull-request.json`. The `push` job re-creates each commit through GitHub's API with the Author App's token, so GitHub verifies it as the App's, then moves the branch and opens the pull request. Commits are now authored by the App's bot account (`<slug>[bot]`), not the persona, which stays in every post's header and role marker. A commit a person pushes under the App's email is unverified, so it now ends the implementer status: the revise and rebase lanes refuse that pull request, and the Merger leaves it to a person. If you have your own playbooks, prompts or skills that tell an Author lane's agent to `git push` or `gh pr create`, change them to tell it to commit and write its request: its token can no longer push. Upgrade steps: docs/lanes.md, "Upgrading to the release that brings verified commits".

### Features

* **brief-guard:** warn on a person's decision the Lead answered, and on an answer that still waits (K-PROJ-18) ([#1444](https://github.com/yedeya-labs/kanon/issues/1444)) ([98d9b8a](https://github.com/yedeya-labs/kanon/commit/98d9b8a0e7f57c05460ae605b79e39713204e85c))
* build the verified-commit helper, and move fix-push onto it ([#1390](https://github.com/yedeya-labs/kanon/issues/1390)) ([13f38ee](https://github.com/yedeya-labs/kanon/commit/13f38ee2943c1564738945cdefec6660a45fc128))
* **cli:** add kanon status, its kanon-status/v1 document and docs/status.md ([#1391](https://github.com/yedeya-labs/kanon/issues/1391)) ([cf587eb](https://github.com/yedeya-labs/kanon/commit/cf587eb02fa9a591362f9297edf72a0dc0e3c83c))
* **code-audit:** file through the filing skill and restate no routing ([#1164](https://github.com/yedeya-labs/kanon/issues/1164)) ([a8a0d0a](https://github.com/yedeya-labs/kanon/commit/a8a0d0a921456f277fb17b9db9314ffb5b976b7a))
* **deploy:** announce a live release whose smoke check failed as live, and run a reset hook first ([#1198](https://github.com/yedeya-labs/kanon/issues/1198)) ([0461d32](https://github.com/yedeya-labs/kanon/commit/0461d32e9a02d5260e80095c19327838916c1274))
* **doctor:** note a lane caller whose workflow_run misses a name the template now writes ([#1495](https://github.com/yedeya-labs/kanon/issues/1495)) ([f307a59](https://github.com/yedeya-labs/kanon/commit/f307a599ea079692ee10332189d4adfd0eea0ce5))
* **escalation:** escalate the hosted status server's import closure; move doctor's waiver reader to a library ([#1425](https://github.com/yedeya-labs/kanon/issues/1425)) ([12de621](https://github.com/yedeya-labs/kanon/commit/12de6217e7a58db65aba761dbb3ed004dcfb95ef))
* **file-issue:** plan checks the body's form (K-WORK-14); K-SHIP-7 suggests a cadence ([#1349](https://github.com/yedeya-labs/kanon/issues/1349)) ([e1157ee](https://github.com/yedeya-labs/kanon/commit/e1157ee16d7a7cb7070fa80ef808586154526749))
* **force-push-notice:** name the reviews a force-push over a pull request detached ([#1257](https://github.com/yedeya-labs/kanon/issues/1257)) ([a1711bb](https://github.com/yedeya-labs/kanon/commit/a1711bbcf0a30e8136d8c0580325939b7068b063))
* **guards:** strip a PR's milestone, check a brief's tracking issue, and report GitHub's default labels ([#1259](https://github.com/yedeya-labs/kanon/issues/1259)) ([f0f442f](https://github.com/yedeya-labs/kanon/commit/f0f442f0684636fdb8f36eb842d6d7a315f86da3))
* **implementer-status:** carry and stamp only across commits GitHub verified as the App's ([#1481](https://github.com/yedeya-labs/kanon/issues/1481)) ([168fd97](https://github.com/yedeya-labs/kanon/commit/168fd977473249ba7f506e2df09bbc11c02410cc))
* **lane-check:** fail a broadened App permission with no register footnote ([#1272](https://github.com/yedeya-labs/kanon/issues/1272)) ([db8854d](https://github.com/yedeya-labs/kanon/commit/db8854db50c105478e8de6bed9253daf06fb7271))
* **lanes:** create the rebase lane's merge commit through the API from a push job ([#1463](https://github.com/yedeya-labs/kanon/issues/1463)) ([da0d71e](https://github.com/yedeya-labs/kanon/commit/da0d71ed7a53745978ffecc1cded7fbb7da86784))
* **lanes:** document verified commits and drop the accepted re-fetch exposure ([#1485](https://github.com/yedeya-labs/kanon/issues/1485)) ([956c16c](https://github.com/yedeya-labs/kanon/commit/956c16cc442d883cdd30556b2a1ae0f39d4be76a))
* **lanes:** give Kanon's dispatch sweep and reconciler callers the event re-ask ([#1199](https://github.com/yedeya-labs/kanon/issues/1199)) ([16470f2](https://github.com/yedeya-labs/kanon/commit/16470f25c613abc0b59c75f47c0d280ce263cb81))
* **lanes:** move the Lead's split lane and the metrics page onto the verified-commit helper ([#1475](https://github.com/yedeya-labs/kanon/issues/1475)) ([496a6e2](https://github.com/yedeya-labs/kanon/commit/496a6e267bd1e0d5cbbc6b6b4dde2b57b743e176))
* **lanes:** push the spine lanes' commits from a push job, and stop the agent pushing ([#1437](https://github.com/yedeya-labs/kanon/issues/1437)) ([8866980](https://github.com/yedeya-labs/kanon/commit/8866980bbfd7b57bf84f02ea05c2343790f64282))
* **lanes:** the dispatch sweep re-asks the review of a labelled pull request with none on its head ([#1212](https://github.com/yedeya-labs/kanon/issues/1212)) ([5f8282b](https://github.com/yedeya-labs/kanon/commit/5f8282b08fa7036de5ef867dff1fb8b0508de312))
* **lead-reconcile:** file a brief's issues through plan() and guard every lane prompt ([#1193](https://github.com/yedeya-labs/kanon/issues/1193)) ([cdbf762](https://github.com/yedeya-labs/kanon/commit/cdbf762cbe66dfa7f7ccead5125d1f7701f2a74e))
* **lead:** a lead:file-only switch that files a project's issues and dispatches none ([#1177](https://github.com/yedeya-labs/kanon/issues/1177)) ([2a9d64e](https://github.com/yedeya-labs/kanon/commit/2a9d64e442a0f33eadd516900063a736169d6565))
* **merge-reconcile:** file through the filing skill and restate no routing ([#1180](https://github.com/yedeya-labs/kanon/issues/1180)) ([6915d9f](https://github.com/yedeya-labs/kanon/commit/6915d9f23302b31bf23ade788b04276961772523))
* **metrics:** compare each Kanon release with the one before at equal size, quality held ([#1454](https://github.com/yedeya-labs/kanon/issues/1454)) ([71ee251](https://github.com/yedeya-labs/kanon/commit/71ee2514857d079461f9e98298738676b6f6b20c))
* **metrics:** publish the release comparison on the public page through the aggregate ([#1456](https://github.com/yedeya-labs/kanon/issues/1456)) ([089e1e7](https://github.com/yedeya-labs/kanon/commit/089e1e79b1b90fbca7c288022b795b4375d7aa34))
* **notify:** announce each published release in chat, through a release kind and lane ([#1195](https://github.com/yedeya-labs/kanon/issues/1195)) ([48ca711](https://github.com/yedeya-labs/kanon/commit/48ca71102348366901eb2049af15ac0d0ba862da))
* **qa-store:** key the store's rows and raw reports by repository ([#1372](https://github.com/yedeya-labs/kanon/issues/1372)) ([ba6ee8f](https://github.com/yedeya-labs/kanon/commit/ba6ee8f916aab40c52db82e47ddd8bf602ba0867))
* **qa-store:** let one store trust several repositories, and record plan 0012's decisions ([#1337](https://github.com/yedeya-labs/kanon/issues/1337)) ([9b62fc8](https://github.com/yedeya-labs/kanon/commit/9b62fc89779ac0690cba33175a212e3f99c4e8d9))
* **qa-store:** the migration marks the unkeyed rows and reports it copies, and the fallback skips them ([#1388](https://github.com/yedeya-labs/kanon/issues/1388)) ([8a7e5a6](https://github.com/yedeya-labs/kanon/commit/8a7e5a6eecd3f917fcb4135f5ee55b766321cc56))
* **reviewer:** file through the filing skill and restate no routing ([#1192](https://github.com/yedeya-labs/kanon/issues/1192)) ([2d700e4](https://github.com/yedeya-labs/kanon/commit/2d700e499fc06ee89a799462b1ae183f6c4a3516))
* **revise:** run a red check's own fix command before a model run, on a hand-back ([#1184](https://github.com/yedeya-labs/kanon/issues/1184)) ([7abdd28](https://github.com/yedeya-labs/kanon/commit/7abdd288828d49d58baca0c9e2b6fc5b6d881e46))
* **rulebook:** the smoke rules and the Smoke schedule declaration ([#1168](https://github.com/yedeya-labs/kanon/issues/1168)) ([9034ef2](https://github.com/yedeya-labs/kanon/commit/9034ef2d51bbdb21a0062f9b30a8cde7fb21cd30))
* **skills:** a mandate skill that starts a project and carries its brief to the merge ([#1234](https://github.com/yedeya-labs/kanon/issues/1234)) ([9290ecd](https://github.com/yedeya-labs/kanon/commit/9290ecdc8b96cdaf8fa1f67bfad48b50ebff4ac6))
* **skills:** file the Explorer's sweep bugs through a filing skill that runs plan ([#1156](https://github.com/yedeya-labs/kanon/issues/1156)) ([6160415](https://github.com/yedeya-labs/kanon/commit/61604155bee1218a3db8e2c0874d4e4aaac73432))
* **status:** add kanon inbox and the decision:needed record ([#1497](https://github.com/yedeya-labs/kanon/issues/1497)) ([5bf82f5](https://github.com/yedeya-labs/kanon/commit/5bf82f5f9dcd6fa49340140b704436f3f71fabdb))
* **status:** add the hosted server's template and deploy hooks ([#1449](https://github.com/yedeya-labs/kanon/issues/1449)) ([0a36998](https://github.com/yedeya-labs/kanon/commit/0a3699829c4a3439846749090428ce0254beb6a7))
* **status:** add the lane-health view and kanon status --lanes ([#1393](https://github.com/yedeya-labs/kanon/issues/1393)) ([3fb20c9](https://github.com/yedeya-labs/kanon/commit/3fb20c979c1503181af2c54d67b6a41e46338752))
* **status:** add the needs-the-Owner view to kanon status ([#1419](https://github.com/yedeya-labs/kanon/issues/1419)) ([b81f3d7](https://github.com/yedeya-labs/kanon/commit/b81f3d767f22a9896d60280fd022017304446b06))
* **status:** add the pull-request readiness view ([#1395](https://github.com/yedeya-labs/kanon/issues/1395)) ([aa132f6](https://github.com/yedeya-labs/kanon/commit/aa132f6f4f72683f070201c525a754985d131483))
* **status:** add the release view to kanon status ([#1394](https://github.com/yedeya-labs/kanon/issues/1394)) ([fae4ff2](https://github.com/yedeya-labs/kanon/commit/fae4ff26dbd47becaf831452886883579b111313))
* **status:** prove the KMS key at a container's startup, so the deploy smoke sees it ([#1489](https://github.com/yedeya-labs/kanon/issues/1489)) ([f7cd856](https://github.com/yedeya-labs/kanon/commit/f7cd856d19a008dd31dfc3018196e66e82f45f45))
* **status:** serve the five views as a read-only MCP server ([#1421](https://github.com/yedeya-labs/kanon/issues/1421)) ([84a89f8](https://github.com/yedeya-labs/kanon/commit/84a89f83ef098dc58546707f83b4a9a413b1a7d1))
* **status:** sign the hosted server in as the person, through Kanon's status App ([#1446](https://github.com/yedeya-labs/kanon/issues/1446)) ([42ea307](https://github.com/yedeya-labs/kanon/commit/42ea307e8d60b51363b1aec8b8ca92604865297b))
* **telemetry-store:** store the smoke-check row under &lt;key&gt;#smoke_check, collect it, and erase it (plan 0013 S3) ([#1172](https://github.com/yedeya-labs/kanon/issues/1172)) ([c52e764](https://github.com/yedeya-labs/kanon/commit/c52e764186e3d15a23af014ba15eda001108ab22))
* **telemetry:** record which Claude credential each run ran on (plan 0009 A6) ([#1155](https://github.com/yedeya-labs/kanon/issues/1155)) ([71f0f5d](https://github.com/yedeya-labs/kanon/commit/71f0f5d10fa6c3fc1d20b0fd751fcb9a745cf125))
* **telemetry:** remove the SigV4 path (plan 0008 J9, vM+1) ([#1080](https://github.com/yedeya-labs/kanon/issues/1080)) ([e137567](https://github.com/yedeya-labs/kanon/commit/e137567eca0791ea3ac8f060e2b9ade51d24f448))
* **telemetry:** the smoke-check row and the deploy row's reset stage (plan 0013 S2) ([#1170](https://github.com/yedeya-labs/kanon/issues/1170)) ([eae6052](https://github.com/yedeya-labs/kanon/commit/eae60522065bdb9bd407b38d41adbf910b071394))
* **verify-acs:** file through the filing skill and restate no routing ([#1174](https://github.com/yedeya-labs/kanon/issues/1174)) ([1669bc4](https://github.com/yedeya-labs/kanon/commit/1669bc41c7ed72bd96d87a5b7a1dbea7599b48fc))


### Bug Fixes

* **actions-minutes:** sample a lane's long runs and the rest on their own, so its model runs are read ([#1217](https://github.com/yedeya-labs/kanon/issues/1217)) ([3dee462](https://github.com/yedeya-labs/kanon/commit/3dee462eb8ce4f0d8c02bbd14e24b9cc6c27802b))
* **adoption:** say truthfully what runs on Kanon, and hold the record to its workflows ([#1240](https://github.com/yedeya-labs/kanon/issues/1240)) ([087ef60](https://github.com/yedeya-labs/kanon/commit/087ef6054182561cbbaeabf31d2d5c2e4edb469c))
* **agent-classify:** a failed runtime install reads as unavailable; workflow_run actor and tag-ruleset docs ([#1491](https://github.com/yedeya-labs/kanon/issues/1491)) ([53b9065](https://github.com/yedeya-labs/kanon/commit/53b90657d21065cc3679fefc2c7079f6cc9b5f77))
* **announce:** keep every section of categorized and hand-written release notes ([#1227](https://github.com/yedeya-labs/kanon/issues/1227)) ([b2294ef](https://github.com/yedeya-labs/kanon/commit/b2294ef419fb9fd1d545cc9bab10c26c5c0821e9))
* **apps:** hold an unknown App permission in Other; ask GitHub which rulesets cover the branch ([#1359](https://github.com/yedeya-labs/kanon/issues/1359)) ([d59b671](https://github.com/yedeya-labs/kanon/commit/d59b67107824ddfb7b42cd6740894e7eccb2e5f9))
* **apps:** read every page of the installation's repositories ([#1267](https://github.com/yedeya-labs/kanon/issues/1267)) ([4b8ab65](https://github.com/yedeya-labs/kanon/commit/4b8ab65318d4ad12a6bf2b08986a8bf5673d4618))
* **code-audit:** mark a finished audit complete without its final write, and name the cap it ran under ([#1154](https://github.com/yedeya-labs/kanon/issues/1154)) ([6d9edec](https://github.com/yedeya-labs/kanon/commit/6d9edec43fc78fbfcf73b004665c2fdb09882f66))
* **code-audit:** store a finished audit with no final write apart from one cut short ([#1141](https://github.com/yedeya-labs/kanon/issues/1141)) ([7011917](https://github.com/yedeya-labs/kanon/commit/70119175ac13eda380b8fba65efab04c1cede043))
* **dependabot:** change an existing kanon group in the ungrouped fix, never add a second ([#1229](https://github.com/yedeya-labs/kanon/issues/1229)) ([8d7e07a](https://github.com/yedeya-labs/kanon/commit/8d7e07a95de915b9fce84dd0ff03fbd678d7fcd7))
* **deploy:** a failed announcement never blocks the next environment's deploy ([#1215](https://github.com/yedeya-labs/kanon/issues/1215)) ([1977c81](https://github.com/yedeya-labs/kanon/commit/1977c815bc02fffddcb87631d2c57b9581f92963))
* **digest:** cite the weekly digest lane's rule, not a missing file, in the rejection warning ([#1406](https://github.com/yedeya-labs/kanon/issues/1406)) ([cfa1663](https://github.com/yedeya-labs/kanon/commit/cfa166395e7bb000e8988793de8e90b09629b8a3))
* **doc-path-guard:** read no link inside an inline code span ([#1241](https://github.com/yedeya-labs/kanon/issues/1241)) ([cf305d4](https://github.com/yedeya-labs/kanon/commit/cf305d4e71fbec8e6f8f0b18d71ae09b20ae3b96))
* **filers:** the telemetry Explorer's filer asks plan() for its routing ([#1221](https://github.com/yedeya-labs/kanon/issues/1221)) ([3842113](https://github.com/yedeya-labs/kanon/commit/38421130f794ff1823e2ee432aa64a1157a6e070))
* **filing:** refuse pipeline work on the product bucket, so plan() and the backstop agree ([#1222](https://github.com/yedeya-labs/kanon/issues/1222)) ([5feb499](https://github.com/yedeya-labs/kanon/commit/5feb499666718eca66fe9f7945e08f3fbd54b346))
* **finding-counts:** end a listing at its Link header, and re-read an empty page ([#1289](https://github.com/yedeya-labs/kanon/issues/1289)) ([fefb143](https://github.com/yedeya-labs/kanon/commit/fefb143cc56b68449422888e0cf7217177257bfa))
* **follow-ups:** route the Overseer and workflow-health through plan(), and correct four Reviewer follow-ups ([#1201](https://github.com/yedeya-labs/kanon/issues/1201)) ([29efc15](https://github.com/yedeya-labs/kanon/commit/29efc15da5307e529821aa1cb6c9dad7e04151f0))
* **implementer-status:** carry only what this run checked out and pushed ([#1357](https://github.com/yedeya-labs/kanon/issues/1357)) ([2a292f0](https://github.com/yedeya-labs/kanon/commit/2a292f0975b47f2485c3566054e76541b55a40b6))
* **init:** add the Overseer bullet to a kept adoption record ([#1338](https://github.com/yedeya-labs/kanon/issues/1338)) ([7277374](https://github.com/yedeya-labs/kanon/commit/7277374707fad84a1d90d29492d684894fa409b1))
* **lane-check:** require every Dependabot entry that proposes Kanon to group it, in doctor too ([#1157](https://github.com/yedeya-labs/kanon/issues/1157)) ([eb7e83b](https://github.com/yedeya-labs/kanon/commit/eb7e83be7b43eba56d1f9e11f66c165caef0b6ac))
* **lane-gate:** name a fork's head on the review lane's CI path, and record how the lanes treat a fork's PR ([#1330](https://github.com/yedeya-labs/kanon/issues/1330)) ([7e3c8e4](https://github.com/yedeya-labs/kanon/commit/7e3c8e44b540fdeb661c1e52899f99eb3ad580e2))
* **lane-gate:** retry a transient GitHub read before failing closed ([#1202](https://github.com/yedeya-labs/kanon/issues/1202)) ([f1323b9](https://github.com/yedeya-labs/kanon/commit/f1323b9f4245b3e9b1f463744659a7bb75df3e2f))
* **lane-gate:** retry an empty body on the register and caller-pin reads ([#1254](https://github.com/yedeya-labs/kanon/issues/1254)) ([f8c7e71](https://github.com/yedeya-labs/kanon/commit/f8c7e71680a5badcb5163dcd12a6e41df8256fa8))
* **lane-push:** verified-commits follow-ups: empty --merged, committer read-back, gate tests, escalation entries ([#1490](https://github.com/yedeya-labs/kanon/issues/1490)) ([e05c3f7](https://github.com/yedeya-labs/kanon/commit/e05c3f7c25e319cbd76806b8399d220079bcf898))
* **lanes:** classify the Overseer's and telemetry Explorer's own agent failure ([#1270](https://github.com/yedeya-labs/kanon/issues/1270)) ([86b0d89](https://github.com/yedeya-labs/kanon/commit/86b0d89ef5e32b96f0a138dce456019405f1c4f8))
* **lead-reconcile:** count the retro and hold markers only on the Lead's own comments ([#1413](https://github.com/yedeya-labs/kanon/issues/1413)) ([25674d1](https://github.com/yedeya-labs/kanon/commit/25674d1803aeeecc4ae7d38105d592d24f21998c))
* **lead-reconcile:** honour a held project in review recovery; never read another repository's closing PR here ([#1430](https://github.com/yedeya-labs/kanon/issues/1430)) ([255081e](https://github.com/yedeya-labs/kanon/commit/255081e81a500f702cef838521b61c960757cb9d))
* **lead-reconcile:** read briefs from the default branch, not a closed pull request's test merge ([#1409](https://github.com/yedeya-labs/kanon/issues/1409)) ([48d436e](https://github.com/yedeya-labs/kanon/commit/48d436ec0cdbd47c62e4c60629f71e6eb9374cfc))
* **lead:** a held project gets no review or revise re-delivery ([#1405](https://github.com/yedeya-labs/kanon/issues/1405)) ([5b500af](https://github.com/yedeya-labs/kanon/commit/5b500af88e48c1e1333afd578e83a030a74ed35f))
* **lead:** fail the tick on an unreadable closing-PR read, never read it as no merge ([#1408](https://github.com/yedeya-labs/kanon/issues/1408)) ([2b4f46b](https://github.com/yedeya-labs/kanon/commit/2b4f46bebf8d3beb4aaca24ca96fae6eb6bc4d52))
* **lead:** hold a cross-repository merge only after this repository's own merges deploy ([#1494](https://github.com/yedeya-labs/kanon/issues/1494)) ([efa092b](https://github.com/yedeya-labs/kanon/commit/efa092bc53e78c94f206bc898486c5f944e0fd91))
* **merge:** hand a red approved agent PR back to the revise lane once ([#1171](https://github.com/yedeya-labs/kanon/issues/1171)) ([94899ab](https://github.com/yedeya-labs/kanon/commit/94899aba6b3662ef76c36c54dfea91b9f8ebdfc5))
* **metrics:** narrow an existing details file to its owner before writing it ([#1268](https://github.com/yedeya-labs/kanon/issues/1268)) ([adff931](https://github.com/yedeya-labs/kanon/commit/adff93102da16cf6a458454790409aadeca64516))
* **notify:** read release notes not in release-please's format in the release announcement ([#1205](https://github.com/yedeya-labs/kanon/issues/1205)) ([67a126c](https://github.com/yedeya-labs/kanon/commit/67a126cef32e2f1efe9ad7e7cea7b5d783f07ed2))
* **overseer:** sign filed posts with the persona the gate job reads from the default branch ([#1416](https://github.com/yedeya-labs/kanon/issues/1416)) ([91fe53b](https://github.com/yedeya-labs/kanon/commit/91fe53bf8f4a1b1a03e06bcdb196fb5108dbdc21))
* **project-digest:** run on a partial App register and with no docs/projects/ folder ([#1320](https://github.com/yedeya-labs/kanon/issues/1320)) ([0422152](https://github.com/yedeya-labs/kanon/commit/04221523dce9f0b2818089166fca198aa0098886))
* **project-digest:** run with no App register; say "No projects yet" with no briefs ([#1336](https://github.com/yedeya-labs/kanon/issues/1336)) ([b041dbd](https://github.com/yedeya-labs/kanon/commit/b041dbdab4ab5a6aa78579a6d95fe30027e57c65))
* **promote:** explain a red the candidate didn't cause, and tell the Owner of a held promotion ([#1471](https://github.com/yedeya-labs/kanon/issues/1471)) ([e3a82dc](https://github.com/yedeya-labs/kanon/commit/e3a82dcd86afb0bbee0fc047c92f4a5707767b64))
* **promote:** the Releaser's promotion token asks for Workflows write ([#1472](https://github.com/yedeya-labs/kanon/issues/1472)) ([51a1bea](https://github.com/yedeya-labs/kanon/commit/51a1bea93b8643793e5d8ca2a00df1f833092b92))
* **protocol-census:** read everything the old spellings' readers read ([#1232](https://github.com/yedeya-labs/kanon/issues/1232)) ([8a80c7c](https://github.com/yedeya-labs/kanon/commit/8a80c7cacd90ac42c01c8aa35fa325884136fab0))
* **rebase-lane:** count an attempt marker only from the Implementer App ([#1487](https://github.com/yedeya-labs/kanon/issues/1487)) ([311af53](https://github.com/yedeya-labs/kanon/commit/311af53525cdfafdb15338dad2eb339627a88be1))
* **rebase:** start the rebase lane when an implement or triage run ends, so a PR born conflicting isn't left for the cron ([#1457](https://github.com/yedeya-labs/kanon/issues/1457)) ([e04edd8](https://github.com/yedeya-labs/kanon/commit/e04edd873aea00b48db74af5b0780efeaac7c6cb))
* **reconcile:** skip a fork's pull-request event before minting an App token ([#1334](https://github.com/yedeya-labs/kanon/issues/1334)) ([a1193d3](https://github.com/yedeya-labs/kanon/commit/a1193d34566f90de78ac521ca9ad635c322e075c))
* **red-test:** a scope failure fails the verification check, never skips it ([#1189](https://github.com/yedeya-labs/kanon/issues/1189)) ([c459248](https://github.com/yedeya-labs/kanon/commit/c4592480dea8698a5b9f6216c65567d8784aadce))
* **red-test:** judge with the default branch's code areas, never the pull request's ([#1183](https://github.com/yedeya-labs/kanon/issues/1183)) ([0c431ce](https://github.com/yedeya-labs/kanon/commit/0c431ce602bdeee42ac07926c5fee0f4d7061c32))
* **release:** the docs name the latest stable release, never an untagged candidate ([#1469](https://github.com/yedeya-labs/kanon/issues/1469)) ([4520f46](https://github.com/yedeya-labs/kanon/commit/4520f46970f8a808c67bf6762476bdddc3ad4923))
* **release:** the release-PR guard clears its own stale verdict when a refresh passes ([#1496](https://github.com/yedeya-labs/kanon/issues/1496)) ([306b625](https://github.com/yedeya-labs/kanon/commit/306b625bfef521cc876d34fee280c6bdec23d116))
* **review-reask:** don't re-ask a review on a held project's pull request ([#1445](https://github.com/yedeya-labs/kanon/issues/1445)) ([4599d58](https://github.com/yedeya-labs/kanon/commit/4599d584bb649ac35c3c86b3647608662cc844bf))
* **review-reask:** hold a head the review lane declines by design ([#1231](https://github.com/yedeya-labs/kanon/issues/1231)) ([349dbb5](https://github.com/yedeya-labs/kanon/commit/349dbb5952f946a622bcc2582c16b8e8ecd21906))
* **revise:** encode the base branch in the revise lanes' compare path ([#1447](https://github.com/yedeya-labs/kanon/issues/1447)) ([5b931aa](https://github.com/yedeya-labs/kanon/commit/5b931aac83b328aa1da35b54bb4020e79f093289))
* **revise:** re-deliver a changes-request that landed before the stamp; re-review an answer without a push ([#1448](https://github.com/yedeya-labs/kanon/issues/1448)) ([f8ce06d](https://github.com/yedeya-labs/kanon/commit/f8ce06d347b61bc937c888244a53de4551a09ea3))
* **search:** never trust a search zero that decides an action; weekly digest narrates only its own data ([#1340](https://github.com/yedeya-labs/kanon/issues/1340)) ([fd4653d](https://github.com/yedeya-labs/kanon/commit/fd4653d93c1ab4b31118e654727cdb22b1c343d2))
* settle the project digest's member search and list its open PRs ([#1369](https://github.com/yedeya-labs/kanon/issues/1369)) ([007b760](https://github.com/yedeya-labs/kanon/commit/007b76008ddc9efe57f21ebdee9a6cb4d1819c56))
* **spec:** record the ETE invariants tests cite; scope two lanes.md statements to non-fork PRs ([#1348](https://github.com/yedeya-labs/kanon/issues/1348)) ([5d78bb0](https://github.com/yedeya-labs/kanon/commit/5d78bb0003452d0233acf8bf611022f97ab3a118))
* **status:** judge readiness by the default branch's register, loadable with none in the working directory ([#1424](https://github.com/yedeya-labs/kanon/issues/1424)) ([f796d3f](https://github.com/yedeya-labs/kanon/commit/f796d3f0a87391d29f9a228c86a0e7bdb55da614))
* **status:** take the hold marker only from the Lead's comment; correct two status doc claims ([#1434](https://github.com/yedeya-labs/kanon/issues/1434)) ([46796bb](https://github.com/yedeya-labs/kanon/commit/46796bb568a86641bc131e10fda26a2941fc8f76))
* **sweep:** hold an issue whose lane run is still queued or in progress ([#1417](https://github.com/yedeya-labs/kanon/issues/1417)) ([90c5d7a](https://github.com/yedeya-labs/kanon/commit/90c5d7a129a869b699cb2571576462743f04a9b2))
* **verified-commits:** encode the branch name in every ref path, and refuse an invalid one ([#1429](https://github.com/yedeya-labs/kanon/issues/1429)) ([5cd800f](https://github.com/yedeya-labs/kanon/commit/5cd800f76ec12db93a7cf0ac6af29c8c006329cb))
* **verify-acs:** run the criteria step on Kanon's own Node, not the PATH's ([#1188](https://github.com/yedeya-labs/kanon/issues/1188)) ([20bf919](https://github.com/yedeya-labs/kanon/commit/20bf9192c4748e566d172b429ef7babf7459642a))
* **weekly-digest:** count merged PRs from the pulls list, and post a release-only week ([#1319](https://github.com/yedeya-labs/kanon/issues/1319)) ([0bfabf3](https://github.com/yedeya-labs/kanon/commit/0bfabf3f2615f3087c6bda01bf0425891aa80f21))
* **weekly-digest:** pace every search request, a zero's re-reads included ([#1368](https://github.com/yedeya-labs/kanon/issues/1368)) ([9643149](https://github.com/yedeya-labs/kanon/commit/9643149bd77d5f935348a97663025848c0a40159))
* **workflow-security:** follow called workflows in the K-AGENT-48 guard and name the same-repository head checkouts ([#1149](https://github.com/yedeya-labs/kanon/issues/1149)) ([72559b4](https://github.com/yedeya-labs/kanon/commit/72559b4922ba5d0a46408326fa85d9cf3543c734))


### Documentation

* **adoption:** mark the job-made user scope, the watermark reader and K-PRIN-13 installed ([#1140](https://github.com/yedeya-labs/kanon/issues/1140)) ([6a95f41](https://github.com/yedeya-labs/kanon/commit/6a95f419afcee0a66f1308f631e227e7647ecc6f))
* **cost:** state each lane's cost under both credentials, and refresh the Actions minutes ([#1210](https://github.com/yedeya-labs/kanon/issues/1210)) ([742badd](https://github.com/yedeya-labs/kanon/commit/742badd1edaf34c7c9cb9f56968e64ca9cdb854e))
* draft the cost post; open the README with cost and safety ([#1459](https://github.com/yedeya-labs/kanon/issues/1459)) ([1760fd4](https://github.com/yedeya-labs/kanon/commit/1760fd40897724bb7cc8f9e38912442413585e92))
* fold in four Reviewer follow-ups on plans 0009 and 0012, telemetry and release notes ([#1167](https://github.com/yedeya-labs/kanon/issues/1167)) ([7ced2da](https://github.com/yedeya-labs/kanon/commit/7ced2da99f1126748a8269ca5b9640a8bbfb1f98))
* four Reviewer follow-ups (minutes count, plan 0011 pointers, plan 0013 S5 consent texts) ([#1226](https://github.com/yedeya-labs/kanon/issues/1226)) ([354057a](https://github.com/yedeya-labs/kanon/commit/354057a840fac3f892d385158fbee7ba1928787b))
* **lanes:** fold in [#1330](https://github.com/yedeya-labs/kanon/issues/1330)'s review notes on the fork refusal ([#1332](https://github.com/yedeya-labs/kanon/issues/1332)) ([f3d69b6](https://github.com/yedeya-labs/kanon/commit/f3d69b6de510315f42ba969be01c5f585eb05a40))
* **lanes:** name the weekly digest's Gate candidates exception ([#1407](https://github.com/yedeya-labs/kanon/issues/1407)) ([d437361](https://github.com/yedeya-labs/kanon/commit/d437361c931ffab32cbce57f109058e9c9a0235b))
* **metrics:** refresh the public metrics page ([#1439](https://github.com/yedeya-labs/kanon/issues/1439)) ([8cacc0d](https://github.com/yedeya-labs/kanon/commit/8cacc0d6f387e41448eea478727696496761ad44))
* name the dispatch sweep among the lanes that need ci.yml, and state the fixed stall window ([#1230](https://github.com/yedeya-labs/kanon/issues/1230)) ([0bbf39c](https://github.com/yedeya-labs/kanon/commit/0bbf39c61a3a41b090f50b3405a3331ac7a47da1))
* **notifications:** drop the claim that kanon init doesn't map KANON_CHAT_DEPLOY ([#1269](https://github.com/yedeya-labs/kanon/issues/1269)) ([8158891](https://github.com/yedeya-labs/kanon/commit/815889104d166e24009253953f8f420135f032ac))
* **overseer-playbook:** read the dispatch sweep's and reconciler's workflow_run re-ask ([#1233](https://github.com/yedeya-labs/kanon/issues/1233)) ([c697dd8](https://github.com/yedeya-labs/kanon/commit/c697dd8cf42e18575058eb110991ee0aadfbbb37))
* **plans:** plan 0012 decision 9 changed: the deploy rehearsal cancels at the wait on a candidate's run too ([#1151](https://github.com/yedeya-labs/kanon/issues/1151)) ([8bccf57](https://github.com/yedeya-labs/kanon/commit/8bccf5774352306f636e2702b9e501b7451eb223))
* **plans:** plan 0013, the smoke-test lifecycle outside a deploy ([#1158](https://github.com/yedeya-labs/kanon/issues/1158)) ([a41d648](https://github.com/yedeya-labs/kanon/commit/a41d6489c89cf208e182a2ef810f04da54cfe3da))
* **plans:** settle plan 0013's no-caller outcome and via path, and carry the collector caller's row list into S5 ([#1224](https://github.com/yedeya-labs/kanon/issues/1224)) ([465ec86](https://github.com/yedeya-labs/kanon/commit/465ec863dec7ddc4f196260f86b7a9ef5b7f7f2d))
* point the docs at v0.42.0 ([#1477](https://github.com/yedeya-labs/kanon/issues/1477)) ([0e3238f](https://github.com/yedeya-labs/kanon/commit/0e3238fc151134f47b3ce05511988332404bd060))
* **project-digest:** say what the lane's pull-requests: read grant is for ([#1371](https://github.com/yedeya-labs/kanon/issues/1371)) ([bbacb8c](https://github.com/yedeya-labs/kanon/commit/bbacb8cc93ea02770930b68ce49b23dd9b3aad70))
* **projects:** brief for [#1327](https://github.com/yedeya-labs/kanon/issues/1327), Kanon status as a hosted MCP server and a status API ([#1328](https://github.com/yedeya-labs/kanon/issues/1328)) ([ba20b71](https://github.com/yedeya-labs/kanon/commit/ba20b71cb83c07c4032e98b99702697cfd157487))
* **projects:** brief for [#1373](https://github.com/yedeya-labs/kanon/issues/1373), Author lanes commit through GitHub's API ([#1378](https://github.com/yedeya-labs/kanon/issues/1378)) ([8fefce8](https://github.com/yedeya-labs/kanon/commit/8fefce82e6a0dabeb0dc9b4b3ee0e4419079082e))
* **qa-store:** say that repositories on one store share its rows ([#1350](https://github.com/yedeya-labs/kanon/issues/1350)) ([4ca4db2](https://github.com/yedeya-labs/kanon/commit/4ca4db24f93d7514349bc4b78dc7c4e3fec4274b))
* **qa-store:** the id-token holder check is due in each repository a store serves ([#1381](https://github.com/yedeya-labs/kanon/issues/1381)) ([846fa27](https://github.com/yedeya-labs/kanon/commit/846fa27d99aa0cb0328fec1dd41d7846cd53d0e7))
* **red-test:** state what the check guards against, and how a new tests tree lands ([#1187](https://github.com/yedeya-labs/kanon/issues/1187)) ([197e6ca](https://github.com/yedeya-labs/kanon/commit/197e6ca35051e1ab222c39fef1e98d26c190f65b))
* **reviewer:** request changes on a PR body that would make a wrong squash message ([#1142](https://github.com/yedeya-labs/kanon/issues/1142)) ([bf92368](https://github.com/yedeya-labs/kanon/commit/bf923688a84c70e9db72f1578ef4166b008957b2))
* **rulebook:** K-AGENT-44 exempts every commit GitHub signs for the Releaser ([#1492](https://github.com/yedeya-labs/kanon/issues/1492)) ([1e9ae68](https://github.com/yedeya-labs/kanon/commit/1e9ae68b7ce8b0635c1a43557d6c7672d9e9b40b))
* **rulebook:** make K-WS-8 branch naming a convention, and fail a rule sentence copied outside the rulebook ([#1271](https://github.com/yedeya-labs/kanon/issues/1271)) ([0d77239](https://github.com/yedeya-labs/kanon/commit/0d772393b0f837a5fcdd7d454c12675481cd9293))
* **rulebook:** the Releaser promotes a candidate and opens the docs pull request ([#1479](https://github.com/yedeya-labs/kanon/issues/1479)) ([15e0caf](https://github.com/yedeya-labs/kanon/commit/15e0cafcd1b57b43bc15898f9b89b3d8db687930))
* **security:** accept the implementer status's mid-run re-fetch gap until verified commits ([#1375](https://github.com/yedeya-labs/kanon/issues/1375)) ([eefac44](https://github.com/yedeya-labs/kanon/commit/eefac4406df63aac50c426f760b46ba4b6bbc882))
* **skills:** offer the stable release to a candidate pin, and write the urgent path (plan 0009 S6) ([#1153](https://github.com/yedeya-labs/kanon/issues/1153)) ([9efc1bd](https://github.com/yedeya-labs/kanon/commit/9efc1bd5a8fdddf8095ff4fb371240525340525b))
* the issue backstop's pull-request path; the adopt skill's rewritten record state ([#1365](https://github.com/yedeya-labs/kanon/issues/1365)) ([d68bc2d](https://github.com/yedeya-labs/kanon/commit/d68bc2deee099c86f986b99be871c600f2842c53))


### Tests

* **escalation:** say why the closure test's dynamic import() case is synthetic ([#1428](https://github.com/yedeya-labs/kanon/issues/1428)) ([a4a33ce](https://github.com/yedeya-labs/kanon/commit/a4a33ce72449b64eaa1e779d79631f5680ef2f8c))
* **qa-store:** widen the cost read's guard; scope the tag guard to the Upgrade section ([#1433](https://github.com/yedeya-labs/kanon/issues/1433)) ([2b9f2e5](https://github.com/yedeya-labs/kanon/commit/2b9f2e520ed605ae20395f701454e5acc0611bd4))
* split the four slowest test files, and fix the cases that time out under load ([#1216](https://github.com/yedeya-labs/kanon/issues/1216)) ([e275c11](https://github.com/yedeya-labs/kanon/commit/e275c11de4b73ba8987337b45ccda293838346b7))
* **status:** give the readiness cases that spawn gh per read a 30 s timeout ([#1467](https://github.com/yedeya-labs/kanon/issues/1467)) ([e9f71e5](https://github.com/yedeya-labs/kanon/commit/e9f71e569f6d7f18f08ffac8dea9e370c6c034e4))


### CI

* **deps:** Bump the github-actions group across 2 directories with 2 updates ([#780](https://github.com/yedeya-labs/kanon/issues/780)) ([b0cbf1d](https://github.com/yedeya-labs/kanon/commit/b0cbf1dfa19690cbdbda00f7bb4a9e9a80a1ab13))
* **deps:** run Kanon on candidate v0.42.0 ([#1152](https://github.com/yedeya-labs/kanon/issues/1152)) ([4de9749](https://github.com/yedeya-labs/kanon/commit/4de9749b20162d452f1e96b053ff0f111e0040ad))
* **issue-backstop:** install Kanon's caller of the issue-opened backstop lane ([#1176](https://github.com/yedeya-labs/kanon/issues/1176)) ([1345750](https://github.com/yedeya-labs/kanon/commit/13457500cef6719a385071e087f6d66cc02ba85d))
* run the red-test check and the spec, brief and label guards on Kanon's own repository ([#1237](https://github.com/yedeya-labs/kanon/issues/1237)) ([5e39ca5](https://github.com/yedeya-labs/kanon/commit/5e39ca5c70769dab7cdcf67d63689f5e40c70079))

## [0.42.0](https://github.com/yedeya-labs/kanon/compare/candidate-v0.41.0...candidate-v0.42.0) (2026-10-19)


### Features

* **doctor:** flag a telemetry register tracked in a repository where Kanon's lanes run ([#1072](https://github.com/yedeya-labs/kanon/issues/1072)) ([6d44ecb](https://github.com/yedeya-labs/kanon/commit/6d44ecb5e25fb5651bcc30293920cf5ce21e6b45))
* **lane-check:** point a red pull request that only moves Kanon's pins to /kanon:upgrade ([#1122](https://github.com/yedeya-labs/kanon/issues/1122)) ([422ab72](https://github.com/yedeya-labs/kanon/commit/422ab72974c139bef199f67857d96dd0db1edd52))
* **metrics:** move the metrics page to the token path (plan 0008 step 4a) ([#1079](https://github.com/yedeya-labs/kanon/issues/1079)) ([0545496](https://github.com/yedeya-labs/kanon/commit/0545496abb89b5601aa71baa29d00adcbe8448dd))
* **release:** gate promotion and Kanon's pins on the end-to-end harness's verdict ([#1118](https://github.com/yedeya-labs/kanon/issues/1118)) ([738b7e9](https://github.com/yedeya-labs/kanon/commit/738b7e981cd98b9ef398547bcd708a62de1f5246))


### Bug Fixes

* **citation-guard:** read coordinates into dynamic-route paths ([#1119](https://github.com/yedeya-labs/kanon/issues/1119)) ([a22ed12](https://github.com/yedeya-labs/kanon/commit/a22ed12434d49b1d67d21ed709f09e84040caa0a))
* **classify:** name no max_turns re-dispatch on a lane no dispatch can raise, and correct two follow-up comments and plan 0011's N9 row ([#1110](https://github.com/yedeya-labs/kanon/issues/1110)) ([5ae234a](https://github.com/yedeya-labs/kanon/commit/5ae234ad470669e4fc2ccc0c4730fbf9cba29752))
* **doctor:** count no lane's optional secret as missing, apart from the store's ([#1091](https://github.com/yedeya-labs/kanon/issues/1091)) ([fbf3015](https://github.com/yedeya-labs/kanon/commit/fbf3015de5ca5601a89a1b59b7342057970f18bd))
* **doctor:** report every Dependabot entry that doesn't reach a Kanon pin ([#1132](https://github.com/yedeya-labs/kanon/issues/1132)) ([4df984d](https://github.com/yedeya-labs/kanon/commit/4df984deba57869d324000a8dd32826467d4bf8d))
* **lane-check:** hold every Dependabot entry that proposes Kanon to the reach rule, in doctor too ([#1125](https://github.com/yedeya-labs/kanon/issues/1125)) ([284d726](https://github.com/yedeya-labs/kanon/commit/284d726bd5b67042895a9e955798daa689738b98))
* **lane-check:** hold the Dependabot entry to every file that pins Kanon ([#1109](https://github.com/yedeya-labs/kanon/issues/1109)) ([7873a81](https://github.com/yedeya-labs/kanon/commit/7873a81d62771bb1bdd683e651c2181c106470de))
* **lanes:** derive the deploy-diagnose and telemetry Explorer dollar caps from their 40 turns ([#1134](https://github.com/yedeya-labs/kanon/issues/1134)) ([54ab051](https://github.com/yedeya-labs/kanon/commit/54ab051f0de1a28222fa4d839c03d96743336a07))
* **merge-gate:** read the closing set for this repository, as CI does ([#1133](https://github.com/yedeya-labs/kanon/issues/1133)) ([51671de](https://github.com/yedeya-labs/kanon/commit/51671debd51ad2c463f9c8204f03e79f769b8b0f))
* **merge-gate:** say how many merged PRs the queue-merge issue check matched, even none ([#1123](https://github.com/yedeya-labs/kanon/issues/1123)) ([5d4a938](https://github.com/yedeya-labs/kanon/commit/5d4a938fe610b6dea31c34f444e9514891a85c09))
* **merge:** add the PR to the merge queue where one sets the strategy ([#1103](https://github.com/yedeya-labs/kanon/issues/1103)) ([6fd50a2](https://github.com/yedeya-labs/kanon/commit/6fd50a2e08d9ad7d033658d77e4159d6059ca9cf))
* **merge:** follow a queued PR to its outcome, so an ejected head is escalated, not queued again ([#1114](https://github.com/yedeya-labs/kanon/issues/1114)) ([c9e0842](https://github.com/yedeya-labs/kanon/commit/c9e08425d461a67a1e38cd06d94ccb7f2c2a3940))
* **pins:** accept a candidate pin wherever an exact release is accepted ([#1073](https://github.com/yedeya-labs/kanon/issues/1073)) ([6dca70f](https://github.com/yedeya-labs/kanon/commit/6dca70fc617ad9fa1d87188e09ce93118ff8878e))
* **release:** the pin job lists the caller changes a candidate needs, in a draft pin PR ([#1075](https://github.com/yedeya-labs/kanon/issues/1075)) ([3a33cf7](https://github.com/yedeya-labs/kanon/commit/3a33cf7d53657bb7b4be52fccc7ac585ce7c12c4))
* **telemetry:** a cold intake container retries its first JWKS fetch instead of answering 503 for a minute ([#1070](https://github.com/yedeya-labs/kanon/issues/1070)) ([1c478c6](https://github.com/yedeya-labs/kanon/commit/1c478c638c737d6d91ab4398b65bb6f17412b426))
* **telemetry:** leave declaring adopters out of the signals' and upgrade lag's three-adopter count ([#1097](https://github.com/yedeya-labs/kanon/issues/1097)) ([f4f9077](https://github.com/yedeya-labs/kanon/commit/f4f9077ce65947cb7ff98c746b3e09579f751c17))
* **telemetry:** stop writing NAME_HASHES into the ingest function's environment ([#1120](https://github.com/yedeya-labs/kanon/issues/1120)) ([bbcbb4d](https://github.com/yedeya-labs/kanon/commit/bbcbb4dff4be87f357970d5260d0da9c42af205f))


### Documentation

* **apps:** register the end-to-end Reporter as an Other App ([#1083](https://github.com/yedeya-labs/kanon/issues/1083)) ([257b6cc](https://github.com/yedeya-labs/kanon/commit/257b6cc03cff9d1655a3c9c6a9cc1fdbe1e1d32d))
* bring plan 0012's status up to date and count the Owner's own projects on the metrics page ([#1107](https://github.com/yedeya-labs/kanon/issues/1107)) ([2d44715](https://github.com/yedeya-labs/kanon/commit/2d4471598bce01d5709ef1cb557a420e2666f99d))
* **metrics:** refresh the public metrics page ([#1084](https://github.com/yedeya-labs/kanon/issues/1084)) ([b802cda](https://github.com/yedeya-labs/kanon/commit/b802cdab1c56110645e338de53a4041ea0341529))
* **metrics:** refresh the public metrics page ([#1127](https://github.com/yedeya-labs/kanon/issues/1127)) ([ae6cba2](https://github.com/yedeya-labs/kanon/commit/ae6cba207c127829ba3a3897e1dcb830c0d692ca))
* **plans:** plan 0012 counts dispatched runs toward burn-in, and the first gate is the first set ([#1112](https://github.com/yedeya-labs/kanon/issues/1112)) ([6d759a7](https://github.com/yedeya-labs/kanon/commit/6d759a7dc971d695f85da2463e206e6db00e5a5e))
* **plans:** plan 0012 records E0's items 8 and 17, measured on the subscription token ([#1089](https://github.com/yedeya-labs/kanon/issues/1089)) ([2687ce5](https://github.com/yedeya-labs/kanon/commit/2687ce5638de1d0e4bce3ccd92d7edb4a644d967))
* **plans:** plan 0012 records E0's results and fixes text found drafting the harness issues ([#1092](https://github.com/yedeya-labs/kanon/issues/1092)) ([c4caf17](https://github.com/yedeya-labs/kanon/commit/c4caf172a00ce1872e34005950e99058d39a6e5a))
* **plans:** plan 0012 records probe 19's answer and the working values E4 sizes from ([#1096](https://github.com/yedeya-labs/kanon/issues/1096)) ([33267dd](https://github.com/yedeya-labs/kanon/commit/33267dd3fe2a062b40ec385c90dc8825564fecae))
* **plans:** plan 0012 takes decision 23's fallback, a read-only kanon job ([#1088](https://github.com/yedeya-labs/kanon/issues/1088)) ([5497e14](https://github.com/yedeya-labs/kanon/commit/5497e14f27dd0d2e03e6e7e8366e1a7b8c5358ab))
* **plans:** plan 0012's harness sends telemetry and upstream findings as an adopter; its scenarios send neither ([#1093](https://github.com/yedeya-labs/kanon/issues/1093)) ([d49e261](https://github.com/yedeya-labs/kanon/commit/d49e261e009d90a4914572a66bff8716871e9417))
* **plans:** run plan 0012's real-model tier on the Owner's subscription token ([#1082](https://github.com/yedeya-labs/kanon/issues/1082)) ([ff1f521](https://github.com/yedeya-labs/kanon/commit/ff1f5215d75c483b3e6c2d9439cb8c57878f3413))


### Tests

* **credential-reach:** follow a shell script's "$HERE/…" run, so lane-check's imports are held to the escalation paths ([#1098](https://github.com/yedeya-labs/kanon/issues/1098)) ([eda0f65](https://github.com/yedeya-labs/kanon/commit/eda0f6524dd58d9a4ad795b21b0e362e9846d3ec))


### CI

* **deps:** run Kanon on candidate v0.41.0 ([#1067](https://github.com/yedeya-labs/kanon/issues/1067)) ([632a1df](https://github.com/yedeya-labs/kanon/commit/632a1dfd7e07d7a60f8fe694e9948fb0ad711e97))


### Chores

* **adoption:** clear what doctor reports about Kanon's own adoption at v0.40.2 ([#1066](https://github.com/yedeya-labs/kanon/issues/1066)) ([7eb92dc](https://github.com/yedeya-labs/kanon/commit/7eb92dc223770edef65003fb142ddf38ac94004a))

## [0.41.0](https://github.com/yedeya-labs/kanon/compare/candidate-v0.40.0...candidate-v0.41.0) (2026-10-16)


### ⚠ BREAKING CHANGES

* **deploy:** a repository with a deploy caller re-runs `kanon init` (or adds `KANON_DEPLOY_SECRET: ${{ secrets.KANON_DEPLOY_SECRET }}` under each deploy-<n> job's `secrets:`) when it moves to this release; until then doctor's deploy.caller-mismatch blocks, and the deploy hook reads the secret empty. Keep KANON_DEPLOY_SECRET an environment secret only.

### Features

* **deploy:** each environment announces its deploy, or its failure, through the notify job (plan 0011 N9) ([#1037](https://github.com/yedeya-labs/kanon/issues/1037)) ([7612f72](https://github.com/yedeya-labs/kanon/commit/7612f72fbb57235ace63c62a22686bfa95749dc5))
* **doctor:** report a lane whose runs keep ending at its turn limit ([#1013](https://github.com/yedeya-labs/kanon/issues/1013)) ([c6dbca2](https://github.com/yedeya-labs/kanon/commit/c6dbca2141bcedbaaf2edf4a2654a978cb503099))
* **init:** ask which hook posts the digests, and write it (plan 0011 N11) ([#1032](https://github.com/yedeya-labs/kanon/issues/1032)) ([6f417e9](https://github.com/yedeya-labs/kanon/commit/6f417e9405a6fa86f0e668ce518faf138db4c1b7))
* **init:** the deploy caller maps KANON_CHAT_DEPLOY, init leaves secret.chat-deploy, and the re-ask names the callers the repository has (plan 0011 N9) ([#1045](https://github.com/yedeya-labs/kanon/issues/1045)) ([22c7bf1](https://github.com/yedeya-labs/kanon/commit/22c7bf139a1b9390206f24452df4d41f7e6f7920))
* **lanes:** a person may raise a lane's turn limit for one dispatched run, within a Kanon ceiling ([#1001](https://github.com/yedeya-labs/kanon/issues/1001)) ([df5bc37](https://github.com/yedeya-labs/kanon/commit/df5bc37d4455e406c55ae12314eef97e5f4bc22a))
* **lanes:** kanon init writes the sweeps' re-ask, and the Overseer keeps every pending run ([#1021](https://github.com/yedeya-labs/kanon/issues/1021)) ([1333b54](https://github.com/yedeya-labs/kanon/commit/1333b545b3109d566a549bbb5d7b7f0017d2e4ba))
* **notify:** the notify block and its guards, with the delivery outcome as an output (plan 0011 N6) ([#1018](https://github.com/yedeya-labs/kanon/issues/1018)) ([a4e344a](https://github.com/yedeya-labs/kanon/commit/a4e344ab5d79e4dff2b06e6ad077bbaa8768851d))
* **project-digest:** the project digest posts through the notify job (plan 0011 N7) ([#1025](https://github.com/yedeya-labs/kanon/issues/1025)) ([c275b71](https://github.com/yedeya-labs/kanon/commit/c275b71cf3cc45b9b297327b99322d550289dd7f))
* **register:** let the App register hold Apps that aren't agents ([#996](https://github.com/yedeya-labs/kanon/issues/996)) ([2662009](https://github.com/yedeya-labs/kanon/commit/2662009745d2e951b6415962bc1844165d807f85))
* **release:** Kanon's release configuration cuts candidates (plan 0009 S3) ([#1016](https://github.com/yedeya-labs/kanon/issues/1016)) ([90276f4](https://github.com/yedeya-labs/kanon/commit/90276f41259537823361cb7e24eae4ee64252599))
* **release:** promote a candidate to stable once its four gates pass (plan 0009 S5) ([#978](https://github.com/yedeya-labs/kanon/issues/978)) ([11d56f4](https://github.com/yedeya-labs/kanon/commit/11d56f4f800179d530561c54ffe86d9758faffcc))
* **release:** the pin job opens `ci(deps): run Kanon on candidate vX.Y.Z` as the Releaser ([#991](https://github.com/yedeya-labs/kanon/issues/991)) ([779c484](https://github.com/yedeya-labs/kanon/commit/779c48461bbe1cad41688d6451dec08e21f4b3fd))
* **telemetry:** name the diagnose lane, deploy-diagnose, and add run row version 4's two counts ([#1017](https://github.com/yedeya-labs/kanon/issues/1017)) ([702b687](https://github.com/yedeya-labs/kanon/commit/702b68706e474ee5db045c3c919112abbb2739bc))
* **telemetry:** publish the hosted store's token URLs (plan 0008 step 3b) ([#1055](https://github.com/yedeya-labs/kanon/issues/1055)) ([30d270e](https://github.com/yedeya-labs/kanon/commit/30d270ee6fb56aba61f6909083a1a1ed47133633))
* **weekly-digest:** the weekly digest posts only through its notify job (plan 0011 N8) ([#1026](https://github.com/yedeya-labs/kanon/issues/1026)) ([b186597](https://github.com/yedeya-labs/kanon/commit/b1865976f6a6e787290d2bc9f89705da2a29b184))


### Bug Fixes

* **adoption:** accept the deploy lane's and the metrics page's id-token holders ([#1060](https://github.com/yedeya-labs/kanon/issues/1060)) ([6d26c76](https://github.com/yedeya-labs/kanon/commit/6d26c76122f8c40493c706e0867856622f5be7cd))
* **classify:** give a run the action failed past its turn cap the turn-cap notice ([#1042](https://github.com/yedeya-labs/kanon/issues/1042)) ([6030a87](https://github.com/yedeya-labs/kanon/commit/6030a87fb39a95b93e52b0cec3a0119118e5a2a1))
* **dco:** give an App that isn't an agent no delegated sign-off ([#1034](https://github.com/yedeya-labs/kanon/issues/1034)) ([a7de395](https://github.com/yedeya-labs/kanon/commit/a7de3958d4c1c574beb14fb300d6c4e4c7f08722))
* **deploy:** declare KANON_DEPLOY_SECRET in deploy.yml and map it from the deploy caller ([#1050](https://github.com/yedeya-labs/kanon/issues/1050)) ([949d759](https://github.com/yedeya-labs/kanon/commit/949d7598e4e357957fe0169fae0dab82c5cf8f18))
* **doctor:** notify.failing reads the deploy caller's runs at a release's tag ([#1047](https://github.com/yedeya-labs/kanon/issues/1047)) ([7391c07](https://github.com/yedeya-labs/kanon/commit/7391c07c2e2f6d154c8f9a3911fad6b3b3024946))
* **init:** pin the release it runs from, vX.Y.Z or its candidate, and refuse when neither tag exists ([#994](https://github.com/yedeya-labs/kanon/issues/994)) ([79d6dea](https://github.com/yedeya-labs/kanon/commit/79d6deaa6fdb54af1fcd501f68fb3e61b360a39c))
* **init:** the telemetry question and the adopt skill name the deploy and notify rows too ([#993](https://github.com/yedeya-labs/kanon/issues/993)) ([9fce7c1](https://github.com/yedeya-labs/kanon/commit/9fce7c17ac7fb9c46f4bdd554aeba9293379197e))
* **lane-check:** refuse a default on a caller's max_turns or reason dispatch input ([#1041](https://github.com/yedeya-labs/kanon/issues/1041)) ([6060c02](https://github.com/yedeya-labs/kanon/commit/6060c02a85a8cf77660d9eff9909fcd199c67786))
* **metrics:** declare the delivery lanes, so a new schema lane is never a delivery lane by default ([#1024](https://github.com/yedeya-labs/kanon/issues/1024)) ([d61b295](https://github.com/yedeya-labs/kanon/commit/d61b295a9ba04c51e7b883448b324177d5e40e9d))
* notify hook headers name the upgrade skill, the weekly gate checks out the hook alone, and an intro sentence no longer hides criteria bullets ([#1043](https://github.com/yedeya-labs/kanon/issues/1043)) ([028c584](https://github.com/yedeya-labs/kanon/commit/028c5840da4ab14555299581163f4e581df64bb5))
* **promote:** a stable Release's notes cover every candidate since the last stable release ([#1005](https://github.com/yedeya-labs/kanon/issues/1005)) ([e332447](https://github.com/yedeya-labs/kanon/commit/e332447ec34f46d0e731e92b11b2d52040200381))
* **release:** a promotion never moves the major tag or latest back to an older release ([#1030](https://github.com/yedeya-labs/kanon/issues/1030)) ([849b49f](https://github.com/yedeya-labs/kanon/commit/849b49fa7a4dde54e19356d766a5e351255d42b8))
* **release:** hold an interrupted promotion on a hold dispatch ([#1059](https://github.com/yedeya-labs/kanon/issues/1059)) ([a180f2f](https://github.com/yedeya-labs/kanon/commit/a180f2f2ac014980f632c5f8db699fb37b56bcf8))
* **telemetry:** record a run the action fails past its turn cap as max_turns ([#1012](https://github.com/yedeya-labs/kanon/issues/1012)) ([48e576d](https://github.com/yedeya-labs/kanon/commit/48e576db777c8dde1a3b8179251626402276efe2))
* **telemetry:** record a turn-cap overshoot on a continue-on-error agent lane ([#1031](https://github.com/yedeya-labs/kanon/issues/1031)) ([1f24553](https://github.com/yedeya-labs/kanon/commit/1f24553ae9a8c1c654b01d8807ef6828057fd32d))


### Documentation

* **deploy:** record the deploy lane's release and rehearsal, and point the store's deploy at it ([#1011](https://github.com/yedeya-labs/kanon/issues/1011)) ([0b16961](https://github.com/yedeya-labs/kanon/commit/0b169613dffe530dfe38c5aa8028e36667e97377))
* **plans:** size plan 0012's harness for a nightly overlapping a candidate's run ([#1000](https://github.com/yedeya-labs/kanon/issues/1000)) ([ce35423](https://github.com/yedeya-labs/kanon/commit/ce354238163a8794782b12790aeb4c2bbd89c4b7))
* **security:** state the notify job's chat-secret exposure under Accepted exposures ([#999](https://github.com/yedeya-labs/kanon/issues/999)) ([43f8bfa](https://github.com/yedeya-labs/kanon/commit/43f8bfaaf1cdbfa5f2ab19c4505998bfa9e5459e))
* **telemetry:** tidy the collector's unpublished-skip comments and record the 0.40.2 backport ([#1061](https://github.com/yedeya-labs/kanon/issues/1061)) ([017eaac](https://github.com/yedeya-labs/kanon/commit/017eaac996046eaad03da3ade55379c250735595))
* the digests' secrets at Kanon's pin, the dco delegation's reach, and three release wording fixes ([#1040](https://github.com/yedeya-labs/kanon/issues/1040)) ([47b9f6f](https://github.com/yedeya-labs/kanon/commit/47b9f6f79344eb01701439284df80e47515422c3))


### Tests

* **deploy:** prove the production job's Maintainer check under the no-reviewers fallback, with mutations ([#995](https://github.com/yedeya-labs/kanon/issues/995)) ([655b061](https://github.com/yedeya-labs/kanon/commit/655b0614837dbffd8c70fa196e2342279fd4865c))


### CI

* **deps:** run Kanon on v0.40.2, with the collector on the token path ([#1063](https://github.com/yedeya-labs/kanon/issues/1063)) ([7bc02be](https://github.com/yedeya-labs/kanon/commit/7bc02be020953e68d52173b83ac29cfc0e4b6dba))

## [0.40.0](https://github.com/yedeya-labs/kanon/compare/v0.39.0...v0.40.0) (2026-10-15)


### Features

* **adopt:** raise existing id-token holders at the telemetry step, not at the end from doctor ([#873](https://github.com/yedeya-labs/kanon/issues/873)) ([c8f4d8d](https://github.com/yedeya-labs/kanon/commit/c8f4d8d2e92893f25ca2c9a85d159198f7544850))
* **agent-run:** take the subscription token or an API key, through env only (plan 0009 A1) ([#744](https://github.com/yedeya-labs/kanon/issues/744)) ([a2d3605](https://github.com/yedeya-labs/kanon/commit/a2d3605a7af476d25b60ce50580b6966aaf15529))
* **deploy:** add the deploy lane, its gate, rows and issues (plan 0010 D4) ([#906](https://github.com/yedeya-labs/kanon/issues/906)) ([07c4b7f](https://github.com/yedeya-labs/kanon/commit/07c4b7ff1ba5ea96717cb88977c994886b68a3c9))
* **deploy:** build once with no credential, and check the artifact in every environment (plan 0010 D5) ([#940](https://github.com/yedeya-labs/kanon/issues/940)) ([fb8a602](https://github.com/yedeya-labs/kanon/commit/fb8a6028eb58f6053d89b44e680daef70e2b994f))
* **deploy:** read the adoption record's ## Deploy section through one parser (plan 0010 D2) ([#880](https://github.com/yedeya-labs/kanon/issues/880)) ([ffa8c53](https://github.com/yedeya-labs/kanon/commit/ffa8c539f72307c7b65f398ea517ef56551de93f))
* **deploy:** the diagnose lane reads a failed deploy and comments on its issues (plan 0010 D8) ([#965](https://github.com/yedeya-labs/kanon/issues/965)) ([35ba851](https://github.com/yedeya-labs/kanon/commit/35ba851f7e7b4f291ad7a600362de08212d5a8b9))
* **deploy:** write the not-maintainer refusal's row, at stage deploy ([#951](https://github.com/yedeya-labs/kanon/issues/951)) ([bd2e003](https://github.com/yedeya-labs/kanon/commit/bd2e0031a82c3cc375d45412a41995abdb89dd77))
* **doctor:** check chat notifications, and add requirements.json's notify entry (plan 0011 N10) ([#954](https://github.com/yedeya-labs/kanon/issues/954)) ([919913f](https://github.com/yedeya-labs/kanon/commit/919913f21cd755d227c074bdcf19b1e35e2b855a))
* **doctor:** check the Claude credential a lane runs on (plan 0009 A4) ([#806](https://github.com/yedeya-labs/kanon/issues/806)) ([680fffb](https://github.com/yedeya-labs/kanon/commit/680fffb0dc7b24129880dd32ad576db7dc2178f1))
* **doctor:** check the deploy lane's declaration, caller, environments, subject, probe and tag ruleset (plan 0010 D7) ([#977](https://github.com/yedeya-labs/kanon/issues/977)) ([965177e](https://github.com/yedeya-labs/kanon/commit/965177e88727b54d61012c22b927b2f6cef79f3f))
* **doctor:** report a brief template that differs from the checked release's ([#848](https://github.com/yedeya-labs/kanon/issues/848)) ([010dd90](https://github.com/yedeya-labs/kanon/commit/010dd90a342221e1703d0371a8c08f331074134d))
* **doctor:** say when bootstrap can end, and fail an ended one without approval ([#710](https://github.com/yedeya-labs/kanon/issues/710)) ([5034a19](https://github.com/yedeya-labs/kanon/commit/5034a1922c85e425cff1a4b86697ce3c3f9287e2))
* **escalation:** pipeline code may name single files (K-LAYOUT-8, K-MERGE-4) ([#741](https://github.com/yedeya-labs/kanon/issues/741)) ([858abba](https://github.com/yedeya-labs/kanon/commit/858abbaeab2e2475f4c9cee9d48fc3b378ef3ccd))
* **init:** pick the Claude credential, inferred from the repository's secrets (plan 0009 A5) ([#805](https://github.com/yedeya-labs/kanon/issues/805)) ([09f0375](https://github.com/yedeya-labs/kanon/commit/09f03751ade57f46c7db1fc0ebf7f2a87b312cdb))
* **init:** write the deploy caller and hook stubs from the declared environments (plan 0010 D6) ([#956](https://github.com/yedeya-labs/kanon/issues/956)) ([413c0d3](https://github.com/yedeya-labs/kanon/commit/413c0d35ddec94ff0e3e80322046cc302bd7a451))
* **init:** write the Lead's brief template, and doctor reports it missing ([#752](https://github.com/yedeya-labs/kanon/issues/752)) ([2bc748e](https://github.com/yedeya-labs/kanon/commit/2bc748ec51365cd214435e0428091520c0d7f815))
* **lane-check:** a caller maps exactly one of a ONE OF SECRETS pair (plan 0009 A3) ([#790](https://github.com/yedeya-labs/kanon/issues/790)) ([6a3d559](https://github.com/yedeya-labs/kanon/commit/6a3d559c5fee79cdd27a511c5581c4c1ed10bdd1))
* **lane-check:** check the review, revise and reconcile callers' names, warning for one release ([#740](https://github.com/yedeya-labs/kanon/issues/740)) ([8ea9813](https://github.com/yedeya-labs/kanon/commit/8ea9813f25c8cd96cd33b07d04fe09ad00eface0))
* **lane-check:** fail a collector caller that keeps url or writer-role without audience ([#889](https://github.com/yedeya-labs/kanon/issues/889)) ([fb562fd](https://github.com/yedeya-labs/kanon/commit/fb562fd20319a9f9c843220f36fa5bb19c40ca89))
* **lane-check:** the review, revise and reconcile lanes name their callers on CALLER NAME and CALLER JOB lines ([#872](https://github.com/yedeya-labs/kanon/issues/872)) ([abcd2c0](https://github.com/yedeya-labs/kanon/commit/abcd2c09377cac405a00c26fec2c015517f59a70))
* **lanes:** add the issue-opened backstop lane, which gives a bare issue its bucket ([#840](https://github.com/yedeya-labs/kanon/issues/840)) ([5bc90c0](https://github.com/yedeya-labs/kanon/commit/5bc90c0f7452a678aff7afbe9a02bf4707d2d0f7))
* **lanes:** every lane takes the subscription token or an API key (plan 0009 A2) ([#781](https://github.com/yedeya-labs/kanon/issues/781)) ([1985ae7](https://github.com/yedeya-labs/kanon/commit/1985ae7be1e9f241efa92481e929e89c21c9835e))
* **lanes:** measure and document the Actions minutes each lane costs ([#804](https://github.com/yedeya-labs/kanon/issues/804)) ([4771c3c](https://github.com/yedeya-labs/kanon/commit/4771c3c70d5d1a61b55fec16484b6f9dc2ad5c36))
* **lanes:** re-point moved cites before an implementer push, and retry a review that went silent ([#759](https://github.com/yedeya-labs/kanon/issues/759)) ([c32d871](https://github.com/yedeya-labs/kanon/commit/c32d8719c57c4f5097414b615ed6f788b38592b2))
* **lanes:** steer the Reviewer to re-read a tool result with Read, and name the shapes the audit found refused ([#799](https://github.com/yedeya-labs/kanon/issues/799)) ([1a9ea78](https://github.com/yedeya-labs/kanon/commit/1a9ea7861ccf69eb4b5d0930ca2701339a5f2011))
* **merge-reconcile:** skip the model run only when the Reviewer's latest verdict declares zero open items ([#720](https://github.com/yedeya-labs/kanon/issues/720)) ([18c076c](https://github.com/yedeya-labs/kanon/commit/18c076cdfa79c29664ac5925958153464b71b4f0))
* **metrics:** add the four deploy views, measured on production alone ([#893](https://github.com/yedeya-labs/kanon/issues/893)) ([c5eaf36](https://github.com/yedeya-labs/kanon/commit/c5eaf36463206d3f4639304f7de99b6ef8af2890))
* **metrics:** the public metrics page, refreshed by a weekly pull request (plan 0003 M7) ([#695](https://github.com/yedeya-labs/kanon/issues/695)) ([1f4d96c](https://github.com/yedeya-labs/kanon/commit/1f4d96cfb1a6a6ed626c479bab8ed934ffb9d646))
* **metrics:** the public page says a bail counts against yield only after its issue is idle ([#713](https://github.com/yedeya-labs/kanon/issues/713)) ([266fb33](https://github.com/yedeya-labs/kanon/commit/266fb33575dcd7b1bd7095053d85cadf950b5286))
* **notify:** announce-deploy produces the deploy message, and --advance moves the announced version only after notify posted ([#969](https://github.com/yedeya-labs/kanon/issues/969)) ([cf79ab3](https://github.com/yedeya-labs/kanon/commit/cf79ab3fcb49a9ba630ecfb22b759c68821b9332))
* **notify:** Kanon's generic webhook hook, posting a notification's JSON to one https URL (plan 0011 N4) ([#936](https://github.com/yedeya-labs/kanon/issues/936)) ([f9f2344](https://github.com/yedeya-labs/kanon/commit/f9f234417d4ec4d9b08c973b20140564688af893))
* **notify:** Kanon's Slack hook, posting a notification as Block Kit to one webhook (plan 0011 N3) ([#925](https://github.com/yedeya-labs/kanon/issues/925)) ([78383e4](https://github.com/yedeya-labs/kanon/commit/78383e46861837376f049314938b3d2c1833758b))
* **notify:** the notification contract, its JSON Schema and the topic doc (plan 0011 N2) ([#920](https://github.com/yedeya-labs/kanon/issues/920)) ([0505668](https://github.com/yedeya-labs/kanon/commit/050566843f34b3ba9ae4b46be75f4ed525763186))
* **red-test:** move the red-test check into Kanon (plan 0001 §7, K-MERGE-13) ([#758](https://github.com/yedeya-labs/kanon/issues/758)) ([d854304](https://github.com/yedeya-labs/kanon/commit/d8543043ed63d8b76d74b0b9628619469d9078cb))
* **red-test:** skip, never fail, a PR with no behaviour change to revert ([#775](https://github.com/yedeya-labs/kanon/issues/775)) ([49b2a94](https://github.com/yedeya-labs/kanon/commit/49b2a9481eea9e8d7ca383c374ec134974dedf8b))
* **release:** lane-check and doctor accept candidate pins, and the major tag moves only on stable (plan 0009 S2) ([#774](https://github.com/yedeya-labs/kanon/issues/774)) ([9ed305a](https://github.com/yedeya-labs/kanon/commit/9ed305ad04d69c7c55d3a3bae82f0c545699ce74))
* **telemetry-store:** store the deploy row under &lt;key&gt;#deploy, collect it, and erase it (plan 0010 D9) ([#909](https://github.com/yedeya-labs/kanon/issues/909)) ([16f8d55](https://github.com/yedeya-labs/kanon/commit/16f8d55a2797c4549ca9fa63ba6cb95da0fbed34))
* **telemetry-store:** the template takes an optional permissions boundary for every role it creates ([#888](https://github.com/yedeya-labs/kanon/issues/888)) ([8aad9e2](https://github.com/yedeya-labs/kanon/commit/8aad9e2298701d433de2a70f42b1a8c7d22081fc))
* **telemetry:** add the deploy row, version 1, and reserve the deploy partition ([#882](https://github.com/yedeya-labs/kanon/issues/882)) ([01f3787](https://github.com/yedeya-labs/kanon/commit/01f378751514e81f0f2ab76a1352b1c0c94501cf))
* **telemetry:** add the deploy row's not-maintainer refusal ([#901](https://github.com/yedeya-labs/kanon/issues/901)) ([0e97126](https://github.com/yedeya-labs/kanon/commit/0e971263b705aeea9597557989e10a28e37acb0e))
* **telemetry:** add the notify row, store it in its lane's partition, and collect kanon-delivery artifacts (plan 0011 N5) ([#942](https://github.com/yedeya-labs/kanon/issues/942)) ([914ea5f](https://github.com/yedeya-labs/kanon/commit/914ea5f948b17272195f6623b54b15b0580fa21e))
* **telemetry:** backfill a repository's work-item rows with the collector's own step (plan 0003 M5) ([#692](https://github.com/yedeya-labs/kanon/issues/692)) ([b712c39](https://github.com/yedeya-labs/kanon/commit/b712c39c8cced0ab71c06162dac3731823368dc9))
* **telemetry:** check a release against the deployed intake before it ships ([#827](https://github.com/yedeya-labs/kanon/issues/827)) ([f1b1d19](https://github.com/yedeya-labs/kanon/commit/f1b1d19619b6a1f9aad9bbf4b9341f9dd1aa75f3))
* **telemetry:** intake-first.mjs names narrowings, which older pins' rows would hit ([#857](https://github.com/yedeya-labs/kanon/issues/857)) ([3ccffa3](https://github.com/yedeya-labs/kanon/commit/3ccffa3940e07055cf59a5ce4e80315ddb64747e))
* **telemetry:** record each run's prompt-cache TTL, so the cache-TTL detector checks the pinned lanes' health ([#803](https://github.com/yedeya-labs/kanon/issues/803)) ([6119051](https://github.com/yedeya-labs/kanon/commit/6119051a9f390d2af10fb6651c180179080b699f))
* **telemetry:** the aggregate function on GitHub's token, reading the register table (plan 0008 J4) ([#773](https://github.com/yedeya-labs/kanon/issues/773)) ([6b5a899](https://github.com/yedeya-labs/kanon/commit/6b5a89931b69f1d6e2d9127cc2572e7e82ecff0b))
* **telemetry:** the collector sends with GitHub's OIDC token and registers on its first run (plan 0008 J5, first half) ([#841](https://github.com/yedeya-labs/kanon/issues/841)) ([2163c4f](https://github.com/yedeya-labs/kanon/commit/2163c4f328a543f24e31e56a0e1e7a24e636a379))
* **telemetry:** the five endpoints on the ingest function, behind GitHub's token (plan 0008 J3) ([#753](https://github.com/yedeya-labs/kanon/issues/753)) ([a67fcfb](https://github.com/yedeya-labs/kanon/commit/a67fcfbba1a021dcc07650f111a3845b98fed859))
* **telemetry:** the OIDC token verifier, not yet wired (plan 0008 J1) ([#715](https://github.com/yedeya-labs/kanon/issues/715)) ([003c91c](https://github.com/yedeya-labs/kanon/commit/003c91cc1b1a8a4ab707e17c65b8e1c2b1984ae6))
* **telemetry:** the Overseer and the Explorer read the store with GitHub's OIDC token (plan 0008 J5, second half) ([#852](https://github.com/yedeya-labs/kanon/issues/852)) ([2a78ee7](https://github.com/yedeya-labs/kanon/commit/2a78ee7de00c774c428d1f636a6397c668054b9c))
* **telemetry:** the register table and the operator's register CLI (plan 0008 J2) ([#718](https://github.com/yedeya-labs/kanon/issues/718)) ([4713555](https://github.com/yedeya-labs/kanon/commit/471355596d3fcf11ecf303ea9600f7d4ec28a885))
* **triage:** add plan(), the filer's half of the routing module, and its shadow in the backstop ([#763](https://github.com/yedeya-labs/kanon/issues/763)) ([5301cc9](https://github.com/yedeya-labs/kanon/commit/5301cc9563e0aff56fa8c2d1b89426e423411dad))


### Bug Fixes

* **cli:** name the deploy views and deploy rows in kanon metrics report --help ([#929](https://github.com/yedeya-labs/kanon/issues/929)) ([9475b81](https://github.com/yedeya-labs/kanon/commit/9475b8127c47fedfa4720ff16de8292d5a66c134))
* **code-audit:** the prompt ranks with git log --no-renames, which works on a private blobless clone ([#722](https://github.com/yedeya-labs/kanon/issues/722)) ([61667f0](https://github.com/yedeya-labs/kanon/commit/61667f0874f284ab46eb03af9a3d575535d7e42f))
* **deploy:** record a refusal at the stage of the job that refused ([#945](https://github.com/yedeya-labs/kanon/issues/945)) ([be79804](https://github.com/yedeya-labs/kanon/commit/be79804f04830a88fbd8b412dc88d7d63f4c398f))
* **deploy:** refuse a dispatch whose run's commit isn't the release's, so a deployment records what it deployed ([#952](https://github.com/yedeya-labs/kanon/issues/952)) ([de763de](https://github.com/yedeya-labs/kanon/commit/de763de9a9201d912a73024923c22b627905ef7b))
* **deploy:** the gate's CI wait ends in ci-timeout inside its job, and the gate's headers match the code ([#961](https://github.com/yedeya-labs/kanon/issues/961)) ([6c698f0](https://github.com/yedeya-labs/kanon/commit/6c698f0da90f2169dbb136aafa849cbcbbd1a1b3))
* **docs:** hold the actions-minutes skip column to the lanes' jobs, and say how the scripts find Kanon's callers now ([#860](https://github.com/yedeya-labs/kanon/issues/860)) ([3d0ee80](https://github.com/yedeya-labs/kanon/commit/3d0ee80cf582195dc0ab8e42fb031b8b1e54ed9f))
* **escalation-paths:** name the declaring line when refusing a slashless pipeline-code directory ([#792](https://github.com/yedeya-labs/kanon/issues/792)) ([38f0be1](https://github.com/yedeya-labs/kanon/commit/38f0be1f5e131431c7a480461ce855a4eb550800))
* **explore-telemetry:** name the aggregate artifact outside the collector's row prefix ([#829](https://github.com/yedeya-labs/kanon/issues/829)) ([c556153](https://github.com/yedeya-labs/kanon/commit/c556153b429f0ec24286603bf7ecfa5b0564505d))
* **guard:** every file a credential-holding Kanon workflow runs is an escalation path ([#811](https://github.com/yedeya-labs/kanon/issues/811)) ([db90886](https://github.com/yedeya-labs/kanon/commit/db90886520d128d836e526661240414052326b4b))
* **guards:** credential reach counts a minted token a job is handed in a needed job's output ([#855](https://github.com/yedeya-labs/kanon/issues/855)) ([c93822f](https://github.com/yedeya-labs/kanon/commit/c93822f5f92c29d6c324375a3971c3ef70f799bb))
* **guards:** credential reach covers env secrets, npm and ./ in pinned lanes; accepted-exposure parity; TS '&gt;' in the comment-only reader ([#830](https://github.com/yedeya-labs/kanon/issues/830)) ([ad639fc](https://github.com/yedeya-labs/kanon/commit/ad639fcbfe352d46b4c3a41ff2cb4673374b212d))
* **init:** an installation keeps the Claude credential its callers map ([#847](https://github.com/yedeya-labs/kanon/issues/847)) ([0b23064](https://github.com/yedeya-labs/kanon/commit/0b23064a55be71093a5c964506242dfc71ef1d8b))
* **installer:** caller names in doctor, a question per missing App, the key-pair path, and the app.reuse comma ([#765](https://github.com/yedeya-labs/kanon/issues/765)) ([c6a38e6](https://github.com/yedeya-labs/kanon/commit/c6a38e69d4e61f8e5a3209013a0b1478a5878f46))
* **lanes:** find a lane's caller, not the lane's own file, when re-delivering or dispatching ([#734](https://github.com/yedeya-labs/kanon/issues/734)) ([6bf90fc](https://github.com/yedeya-labs/kanon/commit/6bf90fc3fe731f00215bdda133278d5122528f33))
* **lanes:** keep every headless agent's commands in the foreground ([#716](https://github.com/yedeya-labs/kanon/issues/716)) ([48beb14](https://github.com/yedeya-labs/kanon/commit/48beb14970c307e8f3059b3197afe9084677321c))
* **lanes:** keep every pending run where a skip-only run can join, and re-ask the sweeps by event ([#832](https://github.com/yedeya-labs/kanon/issues/832)) ([f1c9cf1](https://github.com/yedeya-labs/kanon/commit/f1c9cf1c16f69e689e8205c76fb1daf75a56e550))
* **lanes:** re-run hints dispatch the lane's caller, and doctor's caller.misplaced reason names the fallback ([#849](https://github.com/yedeya-labs/kanon/issues/849)) ([f125bcf](https://github.com/yedeya-labs/kanon/commit/f125bcfa7621c7c1eb87438aef1e49d3460dbbd1))
* **merge-gate:** wait on a commit status that has not reported ([#822](https://github.com/yedeya-labs/kanon/issues/822)) ([8dd5239](https://github.com/yedeya-labs/kanon/commit/8dd5239b3e330a1d9f22b491e10a794ceb0eb351))
* **merger:** a review-triggered run doesn't wait on its own job ([#816](https://github.com/yedeya-labs/kanon/issues/816)) ([00b1d17](https://github.com/yedeya-labs/kanon/commit/00b1d17ab2a07b3450a146a85f696cbf4279799f))
* **metrics:** count closed-unmerged items without cost, price the Claude 5 models, and close the views' gaps ([#717](https://github.com/yedeya-labs/kanon/issues/717)) ([d5b9262](https://github.com/yedeya-labs/kanon/commit/d5b9262c36ad677aa3eec8af9d993e6d18426ad7))
* **metrics:** leave redeploy rows out of the deploy views' change counts ([#930](https://github.com/yedeya-labs/kanon/issues/930)) ([9f24352](https://github.com/yedeya-labs/kanon/commit/9f24352586a3db6275203ac578a881e903d34b71))
* **metrics:** say τ is not computed in the band validity warning when every cost is tied ([#787](https://github.com/yedeya-labs/kanon/issues/787)) ([f17209d](https://github.com/yedeya-labs/kanon/commit/f17209d47a99c9ff6929879368fddf7b831fc971))
* **metrics:** the page script creates docs/metrics/ on the first run ([#700](https://github.com/yedeya-labs/kanon/issues/700)) ([d3800e1](https://github.com/yedeya-labs/kanon/commit/d3800e167c28005e0e17d515b9af0f1d2eb89085))
* **metrics:** the public page names where the commands are instead of printing operator commands ([#702](https://github.com/yedeya-labs/kanon/issues/702)) ([e58480e](https://github.com/yedeya-labs/kanon/commit/e58480e40c417c23142a071df3635c488b898573))
* **metrics:** upgrade lag counts only adopters with a run inside the window ([#736](https://github.com/yedeya-labs/kanon/issues/736)) ([c7fbc23](https://github.com/yedeya-labs/kanon/commit/c7fbc23f8706269535eb04e89efc6f540e5e7d42))
* **notify:** make four statements about the contract match the code ([#944](https://github.com/yedeya-labs/kanon/issues/944)) ([89dfd3a](https://github.com/yedeya-labs/kanon/commit/89dfd3a717bf4edf6c265316b2ab375a816191d1))
* **overseer:** the telemetry report step holds its own deadline and never fails the job ([#721](https://github.com/yedeya-labs/kanon/issues/721)) ([401eabb](https://github.com/yedeya-labs/kanon/commit/401eabbde2572e88e898d860eac877d23c32457c))
* **red-test:** read a slash after an if's ')' as a regex, so a comment can't hide code ([#785](https://github.com/yedeya-labs/kanon/issues/785)) ([9177d28](https://github.com/yedeya-labs/kanon/commit/9177d28c5f2a83d00e79759176aa1263ea850fb0))
* **release:** the major tag moves with the Releaser's token when one was minted ([#782](https://github.com/yedeya-labs/kanon/issues/782)) ([29ff1d6](https://github.com/yedeya-labs/kanon/commit/29ff1d629607856d4d66df36a4e19f7b3db56a93))
* **review:** a label the Reviewer adds never cancels its own run ([#762](https://github.com/yedeya-labs/kanon/issues/762)) ([1385561](https://github.com/yedeya-labs/kanon/commit/1385561f762c3aa22125a1eee81c34418b469af4))
* **review:** let the Reviewer's token read checks, statuses and Actions runs ([#748](https://github.com/yedeya-labs/kanon/issues/748)) ([3815cf9](https://github.com/yedeya-labs/kanon/commit/3815cf979135413bb48c570cf5001fdb6901501e))
* **scrub:** bump scrub_version to 2 for the name rule's change in [#603](https://github.com/yedeya-labs/kanon/issues/603) ([#793](https://github.com/yedeya-labs/kanon/issues/793)) ([ed99810](https://github.com/yedeya-labs/kanon/commit/ed99810f79c6b60c37e2c944f9ad0741a3d3fe01))
* **scrub:** keep a Kanon path whole when a name word sits inside it, so redact's output verifies ([#723](https://github.com/yedeya-labs/kanon/issues/723)) ([0bf88ff](https://github.com/yedeya-labs/kanon/commit/0bf88ffb53bc5233ba28919bb9a09a7144fbae65))
* **skills:** check the active token up front, and stop relying on gh pr checks ([#856](https://github.com/yedeya-labs/kanon/issues/856)) ([35f9de0](https://github.com/yedeya-labs/kanon/commit/35f9de06cb6e301256f0b2a4650247e671dbcb71))
* **spec-lib:** match a declared pipeline-code file by every specifier that resolves to it ([#751](https://github.com/yedeya-labs/kanon/issues/751)) ([5abdfe3](https://github.com/yedeya-labs/kanon/commit/5abdfe33da162082fca37d735a731d2fcca0c438))
* **telemetry:** an unpublished hosted store's skip is no sweep watermark, and doctor and init say so ([#879](https://github.com/yedeya-labs/kanon/issues/879)) ([d9b7f2d](https://github.com/yedeya-labs/kanon/commit/d9b7f2d4c11a0277551a7c5095bcd23146aa5cd4))
* **telemetry:** define the deploy row's artifact name once, in the collector's module ([#941](https://github.com/yedeya-labs/kanon/issues/941)) ([681cf7d](https://github.com/yedeya-labs/kanon/commit/681cf7d91eed3b71b6c220174335c7b8257dfe82))
* **telemetry:** intake and the [#41](https://github.com/yedeya-labs/kanon/issues/41) job find a key joined by -, with jev's one key check ([#784](https://github.com/yedeya-labs/kanon/issues/784)) ([b8d80e4](https://github.com/yedeya-labs/kanon/commit/b8d80e4b2c820e658a8e67b0580abc39ee225ac7))
* **telemetry:** intake-first names a row kind the deployed intake knows but does not store ([#931](https://github.com/yedeya-labs/kanon/issues/931)) ([715be4d](https://github.com/yedeya-labs/kanon/commit/715be4d301247c9f18359296202dbd4c240b408e))
* **telemetry:** jev's key check catches any joining and names nothing, and aggregate never quotes a register ([#731](https://github.com/yedeya-labs/kanon/issues/731)) ([0692ab4](https://github.com/yedeya-labs/kanon/commit/0692ab40eee775bfe08186f23c25cd1032af4101))
* **telemetry:** keep an absent signal's counts, and report errors truthfully ([#825](https://github.com/yedeya-labs/kanon/issues/825)) ([68202e9](https://github.com/yedeya-labs/kanon/commit/68202e9980b03865f630987970ef3e96d25b1a79))
* **telemetry:** read past git cat-file's two-line answers in intake-first ([#963](https://github.com/yedeya-labs/kanon/issues/963)) ([ba53365](https://github.com/yedeya-labs/kanon/commit/ba53365ec18c72e08ed44275920995f3ee9edc1a))
* **telemetry:** refuse a wildcard or comma in a resource-policy role ARN ([#796](https://github.com/yedeya-labs/kanon/issues/796)) ([1b4fb99](https://github.com/yedeya-labs/kanon/commit/1b4fb99f93d95d9c2ed274c552f754a4a1bb8f75))
* **telemetry:** toAttributes refuses a value it has no form for, and pins closing_issues' round trip ([#772](https://github.com/yedeya-labs/kanon/issues/772)) ([4bfa951](https://github.com/yedeya-labs/kanon/commit/4bfa951d44a454649741e145e16966cf8fa17417))
* two follow-ups — one-role OwnerPrincipalArn, trigger table held to TRIGGERS ([#834](https://github.com/yedeya-labs/kanon/issues/834)) ([5d8f514](https://github.com/yedeya-labs/kanon/commit/5d8f5148e6d8e3ba16356a94868509e22b59042d))
* **upgrade:** carry or name a new answer whose only effect is an adoption-record bullet ([#725](https://github.com/yedeya-labs/kanon/issues/725)) ([e233d84](https://github.com/yedeya-labs/kanon/commit/e233d8406264ef37a046cfc99137413cb2714f6d))
* **workflow-health:** measure a schedule from its file's last change ([#824](https://github.com/yedeya-labs/kanon/issues/824)) ([79412ce](https://github.com/yedeya-labs/kanon/commit/79412cefdb30ceaf330fa169f997130b1b447a82))
* **workflow-health:** name a scheduled lane caller silent far longer than its cron ([#817](https://github.com/yedeya-labs/kanon/issues/817)) ([98438df](https://github.com/yedeya-labs/kanon/commit/98438dff56b3533e1a7c04b9684fb1a6d3046357))


### Documentation

* a 400-word README, a one-page architecture overview, and the install details in docs/install.md ([#697](https://github.com/yedeya-labs/kanon/issues/697)) ([c3ad713](https://github.com/yedeya-labs/kanon/commit/c3ad7138127c927d7f6f67ffddee6616a853731c))
* **actions-minutes:** say the skip-column test fails when a row misses a label or names an extra one ([#877](https://github.com/yedeya-labs/kanon/issues/877)) ([d05e05f](https://github.com/yedeya-labs/kanon/commit/d05e05f0fd44200da38f24f2c1bf8fa54fb2ef8c))
* **adoption:** add project-digest.yml to K-LAYOUT-18's list of Kanon's callers ([#878](https://github.com/yedeya-labs/kanon/issues/878)) ([f313d6c](https://github.com/yedeya-labs/kanon/commit/f313d6c2783cd1af1b814a25469964070627812e))
* **adoption:** record the per-role Apps' retirement ([#823](https://github.com/yedeya-labs/kanon/issues/823)) ([2d937e5](https://github.com/yedeya-labs/kanon/commit/2d937e5afc04bf3510c284be21d4e64b991b6b14))
* **adr:** say the smoke run's admission jobs hold a read grant in ADR 0011 ([#870](https://github.com/yedeya-labs/kanon/issues/870)) ([7e3cc55](https://github.com/yedeya-labs/kanon/commit/7e3cc55e1c85d86761306d51ab2960d331f71162))
* apply three fold-ins merged unapplied from [#554](https://github.com/yedeya-labs/kanon/issues/554), [#725](https://github.com/yedeya-labs/kanon/issues/725) and [#741](https://github.com/yedeya-labs/kanon/issues/741) ([#802](https://github.com/yedeya-labs/kanon/issues/802)) ([4d97b91](https://github.com/yedeya-labs/kanon/commit/4d97b9155eb839c6044cb2c653900fd9086e75ea))
* correct stale text in K-OBS-18, K-OBS-16, K-ADOPT-1 and the architecture page ([#708](https://github.com/yedeya-labs/kanon/issues/708)) ([f3f003b](https://github.com/yedeya-labs/kanon/commit/f3f003b12f0dfb6c08c152548599d72fea1abb22))
* drop the reader role from the Overseer's cost read, define *decision* in adopt's legend, and deploy plan 0008's token path through the lane ([#916](https://github.com/yedeya-labs/kanon/issues/916)) ([1c527d6](https://github.com/yedeya-labs/kanon/commit/1c527d692588e6ff9991e59170bd2e117cdc35dc))
* **lanes:** say the Overseer's cost read goes through GET /v1/rows/self, not the reader role ([#938](https://github.com/yedeya-labs/kanon/issues/938)) ([0038e85](https://github.com/yedeya-labs/kanon/commit/0038e85d459a819290c5111e8382c0f7a0b18cb2))
* **lanes:** say the review gate admits the label added, not the label set ([#789](https://github.com/yedeya-labs/kanon/issues/789)) ([716e8a8](https://github.com/yedeya-labs/kanon/commit/716e8a86180b0a0495a7578a88e9d3a28daff7f3))
* **lanes:** say to add review:please when the pull request opens ([#783](https://github.com/yedeya-labs/kanon/issues/783)) ([65a5c9a](https://github.com/yedeya-labs/kanon/commit/65a5c9a787717d2922239b75b263c8e6276438d9))
* **metrics:** name the deploy views in the metrics report summary ([#908](https://github.com/yedeya-labs/kanon/issues/908)) ([23ef6dd](https://github.com/yedeya-labs/kanon/commit/23ef6ddbf540c59df5d843a16421e05be5471f12))
* **metrics:** record the Owner's decision on plan 0003's A/B and issue-side readings ([#869](https://github.com/yedeya-labs/kanon/issues/869)) ([821f541](https://github.com/yedeya-labs/kanon/commit/821f541e1c3b1d4b6823569cb47abde43c537391))
* **metrics:** refresh the public metrics page ([#701](https://github.com/yedeya-labs/kanon/issues/701)) ([5a08909](https://github.com/yedeya-labs/kanon/commit/5a08909dcbf498b2faea2e88e9169827fe314f75))
* **metrics:** refresh the public metrics page ([#767](https://github.com/yedeya-labs/kanon/issues/767)) ([c110ead](https://github.com/yedeya-labs/kanon/commit/c110ead8bedced3aace20ddf6d22c61d270cc9d2))
* **metrics:** say a lane failure before the deploy hook counts as a change failure ([#964](https://github.com/yedeya-labs/kanon/issues/964)) ([cab0349](https://github.com/yedeya-labs/kanon/commit/cab0349deed51a1cd19c0e42c14ce4ee0f0a6d0e))
* **notify:** name the deploy and notify rows on the sharing page, and state fit's precondition in plan 0011 ([#959](https://github.com/yedeya-labs/kanon/issues/959)) ([b64c815](https://github.com/yedeya-labs/kanon/commit/b64c815540e08f8fc4f1bff845b9544d1b4e4bb3))
* **notify:** name the Slack hook among the contract library's users ([#934](https://github.com/yedeya-labs/kanon/issues/934)) ([6737845](https://github.com/yedeya-labs/kanon/commit/67378459a20d12449ee071d701f1a767c25de203))
* **plan-0008:** record [#629](https://github.com/yedeya-labs/kanon/issues/629) as delivered by [#797](https://github.com/yedeya-labs/kanon/issues/797) and make J10 remove its section and test ([#887](https://github.com/yedeya-labs/kanon/issues/887)) ([1470ad4](https://github.com/yedeya-labs/kanon/commit/1470ad4c11bb7bee183216f1096733e0cff6a21d))
* **plan-0010:** admit only the release tags in each environment's deployment refs ([#935](https://github.com/yedeya-labs/kanon/issues/935)) ([8257043](https://github.com/yedeya-labs/kanon/commit/8257043f20d096efba4ba320faf7026196d3c728))
* **plan-0010:** record the Owner's answers to the seven open questions, and fold in the Reviewer's follow-ups ([#868](https://github.com/yedeya-labs/kanon/issues/868)) ([fd0e424](https://github.com/yedeya-labs/kanon/commit/fd0e424048e68fe3cbcf274014d837c7927f95cc))
* **plan-0010:** record the Owner's eighteen decisions and rework the deploy lane to them ([#858](https://github.com/yedeya-labs/kanon/issues/858)) ([7ef8052](https://github.com/yedeya-labs/kanon/commit/7ef805213402e526e747b6bd5035a03d08d3c0cc))
* **plans:** fold D0's probe results and the private-repository reviewers decision into plan 0010 ([#892](https://github.com/yedeya-labs/kanon/issues/892)) ([39e0209](https://github.com/yedeya-labs/kanon/commit/39e0209e1bc27c4c62629ab311a00c411f81c668))
* **plans:** leave the plans out of plan 0007 step G0's grep check ([#732](https://github.com/yedeya-labs/kanon/issues/732)) ([b6319a0](https://github.com/yedeya-labs/kanon/commit/b6319a0249b3f5b65336692556f562acb02f834f))
* **plans:** plan 0008 says a token names the workflow, not the job, and cites the report subcommand ([#712](https://github.com/yedeya-labs/kanon/issues/712)) ([c9c23b3](https://github.com/yedeya-labs/kanon/commit/c9c23b34712177df31a163dbe736f4426de6cc84))
* **plans:** plan 0008, self-service telemetry registration through GitHub's OIDC token ([#711](https://github.com/yedeya-labs/kanon/issues/711)) ([740c5b1](https://github.com/yedeya-labs/kanon/commit/740c5b17a2c8de2c2b5f49d7ff0f88a7ab39a226))
* **plans:** plan 0009 records S0's results: (E) holds, the first candidate needs last-release-sha ([#779](https://github.com/yedeya-labs/kanon/issues/779)) ([0bfc3fe](https://github.com/yedeya-labs/kanon/commit/0bfc3fe9b82c1aa7a46867d4ebafc4bd23f178f0))
* **plans:** plan 0009 records the Owner's decisions of 2026-10-12 ([#742](https://github.com/yedeya-labs/kanon/issues/742)) ([5d6dd74](https://github.com/yedeya-labs/kanon/commit/5d6dd74401c79adea1b24fccb0333ddeba2dee57))
* **plans:** plan 0009, weekly and stable release channels, and the API key as a first-class choice ([#735](https://github.com/yedeya-labs/kanon/issues/735)) ([d8cfe75](https://github.com/yedeya-labs/kanon/commit/d8cfe75bace8b6d02294c6a296a37ff72f51f394))
* **plans:** plan 0010, a reusable deployment lane ([#838](https://github.com/yedeya-labs/kanon/issues/838)) ([a0cf43d](https://github.com/yedeya-labs/kanon/commit/a0cf43d2cb1d7d7c69afa205fd6dce75a801b232))
* **plans:** plan 0011, chat notifications as a contract with hooks ([#844](https://github.com/yedeya-labs/kanon/issues/844)) ([756257a](https://github.com/yedeya-labs/kanon/commit/756257a7a1e31272dea070e3877af4f46513b551))
* **plans:** plan 0012, end-to-end tests in throwaway repositories that gate every release ([#903](https://github.com/yedeya-labs/kanon/issues/903)) ([92a11e2](https://github.com/yedeya-labs/kanon/commit/92a11e2bac33740282b4e963fab1a1495fc30ebc))
* **projects:** brief for project [#902](https://github.com/yedeya-labs/kanon/issues/902), end-to-end tests gating every release ([#915](https://github.com/yedeya-labs/kanon/issues/915)) ([c90450d](https://github.com/yedeya-labs/kanon/commit/c90450d237a291802998179c4513fdb184622c0d))
* put K-MERGE-4's pinned-library sentence after the high-risk-paths sentence ([#928](https://github.com/yedeya-labs/kanon/issues/928)) ([bb6c661](https://github.com/yedeya-labs/kanon/commit/bb6c66103117a18c66663e3aea52b15a3f418df4))
* **release:** make Intake first's candidate step act on the check's exit ([#867](https://github.com/yedeya-labs/kanon/issues/867)) ([176c205](https://github.com/yedeya-labs/kanon/commit/176c205e34ec01889cfcddd247e0324e8afbe0e3))
* **rulebook:** K-MERGE-4 says a library the lanes run only at a pinned release is product ([#900](https://github.com/yedeya-labs/kanon/issues/900)) ([6969926](https://github.com/yedeya-labs/kanon/commit/696992656a4e9c385c17864466bf9601840783ad))
* **rulebook:** move each rule's amendment history into rulebook/CHANGES.md ([#859](https://github.com/yedeya-labs/kanon/issues/859)) ([e80113d](https://github.com/yedeya-labs/kanon/commit/e80113df064274baf20e1d721a1d4db03309e8e2))
* **rulebook:** write the deploy lane's rules and record (plan 0010 D1) ([#883](https://github.com/yedeya-labs/kanon/issues/883)) ([1150aa1](https://github.com/yedeya-labs/kanon/commit/1150aa1a2555244c5856253120b80656ee6707c1))
* **rulebook:** write the notification rule and record (plan 0011 N1) ([#922](https://github.com/yedeya-labs/kanon/issues/922)) ([0d3cda7](https://github.com/yedeya-labs/kanon/commit/0d3cda7064d7f6d743eca4f5896d954006993d15))
* **rules:** name plan 0011's notify row in K-OBS-16 and ADR 0007 ([#950](https://github.com/yedeya-labs/kanon/issues/950)) ([3b7f59f](https://github.com/yedeya-labs/kanon/commit/3b7f59f7c8e1c79d2c14c69b4b90ec76cf1aaca3))
* **rules:** the release cadence choice and candidate pins (plan 0009 S1) ([#760](https://github.com/yedeya-labs/kanon/issues/760)) ([1a9936c](https://github.com/yedeya-labs/kanon/commit/1a9936c0a8947c1d13beedb5176842c14f9229e5))
* say the Overseer's cost read follows the collector's caller, not a reader role ([#884](https://github.com/yedeya-labs/kanon/issues/884)) ([e65ad89](https://github.com/yedeya-labs/kanon/commit/e65ad89f7387f3556a77cb53059ea4820f4830aa))
* **security:** state the accepted exposure of the revise and rebase lanes ([#800](https://github.com/yedeya-labs/kanon/issues/800)) ([f90583e](https://github.com/yedeya-labs/kanon/commit/f90583e928c4d3b18155347ffac48d99b73c7fd9))
* **spec-lib:** say what an over-matched tooling test hides from the checks ([#791](https://github.com/yedeya-labs/kanon/issues/791)) ([767cc92](https://github.com/yedeya-labs/kanon/commit/767cc92a4a7347f3e45b10a9820b9e78a8040d25))
* store the Claude token outside `!`, and say an unmapped App fails at the check ([#756](https://github.com/yedeya-labs/kanon/issues/756)) ([de2bca2](https://github.com/yedeya-labs/kanon/commit/de2bca2bca159e3c04bc0d99a7ffabb0533f25d3))
* **telemetry:** correct plan 0008's built-steps line and eraseRegistration's rerun JSDoc ([#795](https://github.com/yedeya-labs/kanon/issues/795)) ([af83f84](https://github.com/yedeya-labs/kanon/commit/af83f84a89037170b21ccfef934e873725c3a7a2))
* **telemetry:** deploy vM's template and publish the hosted URLs before vM's tag ([#871](https://github.com/yedeya-labs/kanon/issues/871)) ([0136fbe](https://github.com/yedeya-labs/kanon/commit/0136fbe044d0ffabfe39ea19039b9fa7cf08e0ea))
* **telemetry:** name what upstream findings send, and all four Upstream findings values ([#771](https://github.com/yedeya-labs/kanon/issues/771)) ([27c83ff](https://github.com/yedeya-labs/kanon/commit/27c83ff7fae3c088ed0996c7d756a7f3fcc0f361))
* **telemetry:** say the register never lives in a repository where Kanon's lanes run ([#797](https://github.com/yedeya-labs/kanon/issues/797)) ([0aec171](https://github.com/yedeya-labs/kanon/commit/0aec1715d51557212f61212e9029cfa6a60a57bf))


### Tests

* hold nested actions under actions/ to the guards that read every action ([#937](https://github.com/yedeya-labs/kanon/issues/937)) ([735fbde](https://github.com/yedeya-labs/kanon/commit/735fbdee38972642371c8651769168301ad3da47))
* hold the README's rule and prose-only counts to the rulebook ([#699](https://github.com/yedeya-labs/kanon/issues/699)) ([6a586dc](https://github.com/yedeya-labs/kanon/commit/6a586dcd5f941b289471be99db71f298ea279a52))
* **metrics:** hold a bailed delivery run's path to yield's no PR column ([#704](https://github.com/yedeya-labs/kanon/issues/704)) ([73dbb19](https://github.com/yedeya-labs/kanon/commit/73dbb19d2e4c924045ecac52a7e2f45e115c2eb9))


### CI

* **dependabot:** ask for a run to move Kanon's own pins to v0.39.0 ([#687](https://github.com/yedeya-labs/kanon/issues/687)) ([ebc5476](https://github.com/yedeya-labs/kanon/commit/ebc54767635196c44b1717b7cf094d9a3df14e7a))
* **dependabot:** hold claude-code-action v1.0.248, whose CLI failed the grant probe ([#778](https://github.com/yedeya-labs/kanon/issues/778)) ([249d85b](https://github.com/yedeya-labs/kanon/commit/249d85b5a389c8f447d1422c6541b5489c2141b3))
* **deps:** Bump the kanon group across 2 directories with 9 updates ([#689](https://github.com/yedeya-labs/kanon/issues/689)) ([89d1f59](https://github.com/yedeya-labs/kanon/commit/89d1f59e2394e883b3b08254160e97f57bc65efb))
* Kanon runs its full suite, with the Merger in a declared green zone (ADR 0011 amended) ([#727](https://github.com/yedeya-labs/kanon/issues/727)) ([2c6ff3a](https://github.com/yedeya-labs/kanon/commit/2c6ff3ae33540bec2a62bcb32fa0fce9a7c80612))
* **lanes:** drop the last graduate-to-API notes, now that every lane takes the API key ([#788](https://github.com/yedeya-labs/kanon/issues/788)) ([f18636c](https://github.com/yedeya-labs/kanon/commit/f18636c2f04bcc3fa6bf226e0d04e90fc4359056))
* **metrics-page:** the page job reads pull requests, for the closer of each Kanon bug ([#733](https://github.com/yedeya-labs/kanon/issues/733)) ([67a2f22](https://github.com/yedeya-labs/kanon/commit/67a2f2297bf652bb26e8016cff8262556e76e05d))

## [0.39.0](https://github.com/yedeya-labs/kanon/compare/v0.38.0...v0.39.0) (2026-10-11)


### Features

* **init:** find reusable Apps in the owner's other registers, and fill in the App ID ([#648](https://github.com/yedeya-labs/kanon/issues/648)) ([da3cef6](https://github.com/yedeya-labs/kanon/commit/da3cef68724336a2ba7e9f6b6637f9cae086dc45))
* **init:** plan 0007 G5, the feature, consent and data flags, three questions and one summary ([#656](https://github.com/yedeya-labs/kanon/issues/656)) ([dd469ee](https://github.com/yedeya-labs/kanon/commit/dd469eef35e10c5314f32af7d5debfc7581c307b))
* **intake:** an Introduced by field on the bug form, and the triage line asking for the cause ([#663](https://github.com/yedeya-labs/kanon/issues/663)) ([e242e6a](https://github.com/yedeya-labs/kanon/commit/e242e6a4d3c3c8371789056f8f9189d008673daa))
* **lanes:** plan 0007 G2, the install features as data in lanes.json and requirements.json ([#650](https://github.com/yedeya-labs/kanon/issues/650)) ([8b8a819](https://github.com/yedeya-labs/kanon/commit/8b8a819085028254842b22fe357c56a5211c4519))
* **metrics:** kanon metrics report, the three headline indicators by band (plan 0003 M6) ([#667](https://github.com/yedeya-labs/kanon/issues/667)) ([4caa54b](https://github.com/yedeya-labs/kanon/commit/4caa54b098223520d750b15f5ee6215963559259))
* **metrics:** Kanon's health view: rule disputes, time to fix Kanon's own bugs, upgrade lag ([#665](https://github.com/yedeya-labs/kanon/issues/665)) ([215e941](https://github.com/yedeya-labs/kanon/commit/215e94118bd76ab8a36dc3406e3038b72e64672c))
* **metrics:** keep reverts and fixes that never cross-reference their item when its row is rewritten ([#675](https://github.com/yedeya-labs/kanon/issues/675)) ([f92b11d](https://github.com/yedeya-labs/kanon/commit/f92b11d756681434bedf6de38b10cf3b6526aaf7))
* **metrics:** the report's secondary measures and views (plan 0003 §2, §3.6, §6.1) ([#683](https://github.com/yedeya-labs/kanon/issues/683)) ([1251de7](https://github.com/yedeya-labs/kanon/commit/1251de76ffb8e68181c80da49b3560754ea0ce06))
* **overseer:** run kanon metrics report weekly and write it to the job summary (plan 0003 M6 follow-up) ([#681](https://github.com/yedeya-labs/kanon/issues/681)) ([686729b](https://github.com/yedeya-labs/kanon/commit/686729bd83e5d456da6571e053ea69df75dce37f))
* **sweep:** feed eligible reviewer follow-ups to the Implementer from the backlog ([#655](https://github.com/yedeya-labs/kanon/issues/655)) ([3b3a40b](https://github.com/yedeya-labs/kanon/commit/3b3a40be07ac7f75b177a2f1d8197a99e6cf7ea7))
* **telemetry:** the collector writes one work-item row per closed PR or issue (plan 0003 M4) ([#671](https://github.com/yedeya-labs/kanon/issues/671)) ([5483b39](https://github.com/yedeya-labs/kanon/commit/5483b39fca5edf93cae0f3cfce3a682e346bde23))


### Bug Fixes

* **apps:** reuse a private App by the App ID or Client ID the person gives ([#636](https://github.com/yedeya-labs/kanon/issues/636)) ([b682b15](https://github.com/yedeya-labs/kanon/commit/b682b155ee334a1f51df62e90d75c461a6edf463))
* **skills:** never hand a real secret's gh secret set to ! at the Claude Code prompt ([#639](https://github.com/yedeya-labs/kanon/issues/639)) ([403d0ca](https://github.com/yedeya-labs/kanon/commit/403d0ca87e7345842b781686319473e69987884b))
* **telemetry:** compare a rise with the lane's own last release of twenty runs ([#654](https://github.com/yedeya-labs/kanon/issues/654)) ([16158d5](https://github.com/yedeya-labs/kanon/commit/16158d58cb62eb521fdba09ad0d5b8ae866f85c1))
* **telemetry:** never treat Kanon's own vocabulary as a name in the scrub ([#618](https://github.com/yedeya-labs/kanon/issues/618)) ([a074df5](https://github.com/yedeya-labs/kanon/commit/a074df5671af3365dae70a43858a8a24ddeaa65a))
* **telemetry:** render.mjs prints each entry by its repository, never its key ([#634](https://github.com/yedeya-labs/kanon/issues/634)) ([0fb23d7](https://github.com/yedeya-labs/kanon/commit/0fb23d723ae6ea7221bbfb1d15cc7a3d52963255))


### Documentation

* **apps:** name GitHub's Credentials, Key pairs, New key for an App's key ([#632](https://github.com/yedeya-labs/kanon/issues/632)) ([e55da3b](https://github.com/yedeya-labs/kanon/commit/e55da3b6dd5941db03a587780218c05d0faeffed))
* **metrics:** plan 0003 §3.5 counts a bare "Introduced by" number that makes no cross-reference ([#678](https://github.com/yedeya-labs/kanon/issues/678)) ([2947da7](https://github.com/yedeya-labs/kanon/commit/2947da78245996965738e22a4fa46182c0ae034d))
* **plans:** plan 0007, a guided install built on features, a short runbook and one confirmation ([#633](https://github.com/yedeya-labs/kanon/issues/633)) ([2bbd240](https://github.com/yedeya-labs/kanon/commit/2bbd2401ee1ec61739b2b01a235816b36026ab0a))
* **plans:** record the Owner's F7 decisions on Jev errors and the Owner's shadow call ([#615](https://github.com/yedeya-labs/kanon/issues/615)) ([a8973f2](https://github.com/yedeya-labs/kanon/commit/a8973f2e125f31fe16dc7d4d642c7dba92cdfbf0))
* **rulebook:** plan 0007 G1, record the feature, review trigger, Data section and one consent question ([#649](https://github.com/yedeya-labs/kanon/issues/649)) ([d6735ce](https://github.com/yedeya-labs/kanon/commit/d6735ce54e6d2d8a5419f994796f5f4dd81513c6))
* **skills:** say that review is opt-in, and that /kanon:adopt is typed by the person ([#635](https://github.com/yedeya-labs/kanon/issues/635)) ([b5b1592](https://github.com/yedeya-labs/kanon/commit/b5b15920d851ec22960eb4abe91891dc7fca0e91))


### CI

* **deps:** Bump anthropics/claude-code-action from 1.0.242 to 1.0.244 in /actions/agent-run in the github-actions group across 1 directory ([#620](https://github.com/yedeya-labs/kanon/issues/620)) ([360efca](https://github.com/yedeya-labs/kanon/commit/360efcadeaba31af72e89e3cf495329c67880526))
* **deps:** Bump the kanon group across 2 directories with 9 updates ([#619](https://github.com/yedeya-labs/kanon/issues/619)) ([f6ab1e8](https://github.com/yedeya-labs/kanon/commit/f6ab1e87237652c96f3e08e0a32edf014cc8e40c))

## [0.38.0](https://github.com/yedeya-labs/kanon/compare/v0.37.0...v0.38.0) (2026-10-08)


### Features

* **init:** upstream findings sent or sent with evidence, asked at install (plan 0006 F2) ([#599](https://github.com/yedeya-labs/kanon/issues/599)) ([826ef32](https://github.com/yedeya-labs/kanon/commit/826ef3245ed9b5fb819022d83fd6b3eaab0e346a))
* **skills:** the upstream-finding skill, and both lanes reading it ([#595](https://github.com/yedeya-labs/kanon/issues/595)) ([586ae0a](https://github.com/yedeya-labs/kanon/commit/586ae0a1534d1554deee65b5264237ca6c9fc462))
* **telemetry:** accept finding rows at intake, and let the collector send them (plan 0006 F4) ([#604](https://github.com/yedeya-labs/kanon/issues/604)) ([348cc70](https://github.com/yedeya-labs/kanon/commit/348cc7029f98f5edad8bacd4573a0b7c7a9cd515))
* **telemetry:** jev.mjs, a pure Jev client that fails closed (plan 0006 F6) ([#596](https://github.com/yedeya-labs/kanon/issues/596)) ([97ec5f1](https://github.com/yedeya-labs/kanon/commit/97ec5f1102b942953cf792c2499ede0dfb7828c4))
* **telemetry:** plan the [#41](https://github.com/yedeya-labs/kanon/issues/41) job's private filing of upstream findings (plan 0006 F5) ([#608](https://github.com/yedeya-labs/kanon/issues/608)) ([f06fd47](https://github.com/yedeya-labs/kanon/commit/f06fd473acd88a53d8a0154b1936efe16c64fa3f))
* **telemetry:** the finding row, the scrub and the shared signature (plan 0006 F1) ([#600](https://github.com/yedeya-labs/kanon/issues/600)) ([2c01e72](https://github.com/yedeya-labs/kanon/commit/2c01e7209f516bc097f869cf55bd6c16bca84429))
* **telemetry:** the Overseer and the telemetry Explorer write finding rows (plan 0006 F3) ([#605](https://github.com/yedeya-labs/kanon/issues/605)) ([db31ec4](https://github.com/yedeya-labs/kanon/commit/db31ec4d312d110625b3c2aabc4c3dc5ae436f8f))


### Documentation

* fix statements that drifted after L4, L5 and [#279](https://github.com/yedeya-labs/kanon/issues/279) ([#594](https://github.com/yedeya-labs/kanon/issues/594)) ([df3d04a](https://github.com/yedeya-labs/kanon/commit/df3d04a4f4036648df7cc4565f87a86120d621aa))
* **plans:** plan 0006, upstream findings reach Kanon through the telemetry channel, promoted by Jev ([#573](https://github.com/yedeya-labs/kanon/issues/573)) ([a20714e](https://github.com/yedeya-labs/kanon/commit/a20714e3237bbc4b54d4be94742f243f750857aa))


### CI

* **deps:** Bump anthropics/claude-code-action from 1.0.241 to 1.0.242 in /actions/agent-run in the github-actions group across 1 directory ([#613](https://github.com/yedeya-labs/kanon/issues/613)) ([e3f9eb2](https://github.com/yedeya-labs/kanon/commit/e3f9eb2b7399fdf0db769ae0875c43afac3dc5eb))

## [0.37.0](https://github.com/yedeya-labs/kanon/compare/v0.36.0...v0.37.0) (2026-10-07)


### Features

* **labels:** make signal:contract a fixed label, so an adopter's code audit can apply it ([#568](https://github.com/yedeya-labs/kanon/issues/568)) ([53ec84b](https://github.com/yedeya-labs/kanon/commit/53ec84bc4f6b3a9609337893e43e7236168528cc))
* **metrics:** detect reverts and linked fixes, by explicit link and by SZZ, side by side ([#519](https://github.com/yedeya-labs/kanon/issues/519)) ([d9c05fa](https://github.com/yedeya-labs/kanon/commit/d9c05fa18f9697154c6df5485b7bc008eb3d0457))
* **metrics:** kanon metrics dry-run, read-only and counts only, with one adapter for the detectors ([#538](https://github.com/yedeya-labs/kanon/issues/538)) ([2a2f978](https://github.com/yedeya-labs/kanon/commit/2a2f978f1af4ec7a917142a108fb42d496795077))
* **metrics:** read the JVM's, .NET's and other stacks' manifests and lockfiles as deps ([#540](https://github.com/yedeya-labs/kanon/issues/540)) ([b84d742](https://github.com/yedeya-labs/kanon/commit/b84d742ae8d028316d2ae1077728ced631d72913))
* **review:** keep incremental review across a merge of the base or a clean rebase ([#550](https://github.com/yedeya-labs/kanon/issues/550)) ([1535baf](https://github.com/yedeya-labs/kanon/commit/1535bafe6d18f134bb61c5b62178cf34387de5b8))
* **telemetry:** detect Kanon's own bugs in adopters' run rows, with a public/private split ([#554](https://github.com/yedeya-labs/kanon/issues/554)) ([8eb4d2f](https://github.com/yedeya-labs/kanon/commit/8eb4d2f299d003c82389c4fc8ba3f0a77f4d0f13))


### Bug Fixes

* **lanes:** admit the merge queue as a schedule's actor, so scheduled lanes run on a merge-queue repository ([#566](https://github.com/yedeya-labs/kanon/issues/566)) ([39aa92b](https://github.com/yedeya-labs/kanon/commit/39aa92b5ce803beb442185a13bf4201b032e4d1c))
* metrics dry-run fold-ins, signal:security, the code audit's history, and Owner-deferred review items ([#557](https://github.com/yedeya-labs/kanon/issues/557)) ([671f958](https://github.com/yedeya-labs/kanon/commit/671f95857e7562e9f224a060cbfd08ba651e50ef))
* **metrics:** a linked fix's cause must predate the fix and its bug report ([#567](https://github.com/yedeya-labs/kanon/issues/567)) ([e3ffbe3](https://github.com/yedeya-labs/kanon/commit/e3ffbe36473112d6918385f52815deb7e4423703))
* **metrics:** bound a linked fix's cause by the fix's opening only ([#572](https://github.com/yedeya-labs/kanon/issues/572)) ([b401b66](https://github.com/yedeya-labs/kanon/commit/b401b6653ab8ba41fe20a9c593b1bd6f76f2bb65))
* **metrics:** count only people as human, and leave out what an unread declaration or unknown author decides ([#558](https://github.com/yedeya-labs/kanon/issues/558)) ([70f59a4](https://github.com/yedeya-labs/kanon/commit/70f59a4a332c8c99a2523b9e16df984fe65002d9))
* **rebase:** keep every pending run, so a skip-only one can't replace a merge's ([#551](https://github.com/yedeya-labs/kanon/issues/551)) ([e100bd1](https://github.com/yedeya-labs/kanon/commit/e100bd17ca8c7a5ebb548163fd57afc14249f0dc))
* **telemetry:** compare a signal with the release each affected adopter ran before ([#565](https://github.com/yedeya-labs/kanon/issues/565)) ([f265cc6](https://github.com/yedeya-labs/kanon/commit/f265cc680a212ec9361b11b9e38a78b7f2785a1c))


### Documentation

* **adoption:** describe Kanon's QA store hook as reading th… ([df148c8](https://github.com/yedeya-labs/kanon/commit/df148c836d5b213801816eb6d77268f51cb1a98a))
* **qa-store:** name every id-token holder the store's role admits, in the template's trust comment ([#530](https://github.com/yedeya-labs/kanon/issues/530)) ([dd1e705](https://github.com/yedeya-labs/kanon/commit/dd1e705d24eb47e98ea8838050774de18bc06fe4))
* **rulebook:** name every id-token holder in K-OBS-17's Enforced by ([#555](https://github.com/yedeya-labs/kanon/issues/555)) ([cb71d55](https://github.com/yedeya-labs/kanon/commit/cb71d55bcfbe41dcdbd4f9dc2d6a9d81edef4aba))
* **rulebook:** say K-OBS-13's QA-store jobs declare no environment, in the present ([#564](https://github.com/yedeya-labs/kanon/issues/564)) ([0d63680](https://github.com/yedeya-labs/kanon/commit/0d63680f8b3b7860e098c885f03e44425e373044))
* **telemetry:** say the QA store jobs are admitted as writers now ([#553](https://github.com/yedeya-labs/kanon/issues/553)) ([48af20f](https://github.com/yedeya-labs/kanon/commit/48af20f24745f750fc9d50ff6a5325491b1bc67b))
* **tests:** hold every listing of the id-token holders to the guard's own list ([#542](https://github.com/yedeya-labs/kanon/issues/542)) ([0c40da5](https://github.com/yedeya-labs/kanon/commit/0c40da58cdb356bdcaa4424481b0c78cec65a632))


### Tests

* make the offline backstop cover a real aws's file-based credentials, as it does gh's ([#539](https://github.com/yedeya-labs/kanon/issues/539)) ([39899cd](https://github.com/yedeya-labs/kanon/commit/39899cd87c5a4dffb9d4b5be1665c4b5ca38ab8b))
* make the real gh and aws unreachable from the test suite, so an unstubbed call fails offline ([#533](https://github.com/yedeya-labs/kanon/issues/533)) ([9408a9c](https://github.com/yedeya-labs/kanon/commit/9408a9c39451cb18c8ce5030f06aa3981ced197e))
* make the spawn-heavy suites cheaper, and give them a time budget that holds under load ([#523](https://github.com/yedeya-labs/kanon/issues/523)) ([4851869](https://github.com/yedeya-labs/kanon/commit/4851869a0b690b65e071f5e3eeed7bac0446a2a5))


### CI

* **dependabot:** say a comment-only change is enough to ask for a run ([#528](https://github.com/yedeya-labs/kanon/issues/528)) ([db0c3ca](https://github.com/yedeya-labs/kanon/commit/db0c3caec8e4595c23fe4235957a005b13eb3d94))
* **deps:** Bump the kanon group across 2 directories with 9 updates ([#532](https://github.com/yedeya-labs/kanon/issues/532)) ([df148c8](https://github.com/yedeya-labs/kanon/commit/df148c836d5b213801816eb6d77268f51cb1a98a))
* **overseer:** map the telemetry reader role, so Kanon's Overseer gets its cost view ([#535](https://github.com/yedeya-labs/kanon/issues/535)) ([fcd25e9](https://github.com/yedeya-labs/kanon/commit/fcd25e92def6b27af3551494900a9b7d0ed48d4d))
* **rebase:** start Kanon's rebase lane on a merged pull request ([#536](https://github.com/yedeya-labs/kanon/issues/536)) ([9433f5e](https://github.com/yedeya-labs/kanon/commit/9433f5e3cb9f15cfb48a3157386096a8aef984ff))

## [0.36.0](https://github.com/yedeya-labs/kanon/compare/v0.35.0...v0.36.0) (2026-10-07)


### Features

* **overseer:** cost view from the adopter's telemetry rows, capability watch as a choice, and three fixes ([#499](https://github.com/yedeya-labs/kanon/issues/499)) ([ac1ad59](https://github.com/yedeya-labs/kanon/commit/ac1ad59b9fbd7ec2963d829467b6019c3ee68a10))
* **rebase:** start the rebase lane on a merged pull request, so a merge through a merge queue starts it ([#513](https://github.com/yedeya-labs/kanon/issues/513)) ([b036811](https://github.com/yedeya-labs/kanon/commit/b0368113dec4b92bbf525985c8cec8081c7c4f82))


### Bug Fixes

* **agent-setup:** point the push probe's error and the code's comments at records that exist ([#515](https://github.com/yedeya-labs/kanon/issues/515)) ([f3e2e14](https://github.com/yedeya-labs/kanon/commit/f3e2e14dc6626878fc15f64dbf6d6108f89fd3ac))
* **qa-store:** mask the AWS account id before any store step can print an AWS error ([#511](https://github.com/yedeya-labs/kanon/issues/511)) ([0139ec4](https://github.com/yedeya-labs/kanon/commit/0139ec4c5bd510265fb37a2828f546407d554c18))
* **telemetry:** mask the writer role's account id before the collector's first AWS call ([#517](https://github.com/yedeya-labs/kanon/issues/517)) ([df1ceeb](https://github.com/yedeya-labs/kanon/commit/df1ceeba789eae50f15e3bcef9cad535a8064f9c))


### Documentation

* **adoption:** describe Kanon's QA store hook as reading the secrets alone ([#509](https://github.com/yedeya-labs/kanon/issues/509)) ([03038ff](https://github.com/yedeya-labs/kanon/commit/03038ffb225071104e85d2a52c5d3d183dab82eb))
* **plans:** bound plan 0003's follow-up-close trigger, and join an issue-only run to one item ([#507](https://github.com/yedeya-labs/kanon/issues/507)) ([3d288e4](https://github.com/yedeya-labs/kanon/commit/3d288e46319647e6b72779f931f460d53ab76e0e))


### CI

* **explore:** install Kanon's caller for the Explorer's telemetry lane ([#498](https://github.com/yedeya-labs/kanon/issues/498)) ([6734ce6](https://github.com/yedeya-labs/kanon/commit/6734ce623013fc5b5762a315c4082b58a7030046))

## [0.35.0](https://github.com/yedeya-labs/kanon/compare/v0.34.1...v0.35.0) (2026-10-07)


### Features

* **overseer:** count precision per signal from outcome labels and merged fixes, and list the unrecorded for a person to label ([#490](https://github.com/yedeya-labs/kanon/issues/490)) ([c4e1344](https://github.com/yedeya-labs/kanon/commit/c4e1344d8a519eab316aafcb46617c88e12bc261))


### Bug Fixes

* count a computed secrets read, recognise a release caller by what it calls, offer only the owner's own Apps, and guard the QA store's maintenance secret ([#493](https://github.com/yedeya-labs/kanon/issues/493)) ([1f92dc4](https://github.com/yedeya-labs/kanon/commit/1f92dc433b1bfd5fc056cfed5621fc9ec1c32768))
* **lane-check:** hold a call to the spine to the secrets rule for non-lane Kanon calls ([#502](https://github.com/yedeya-labs/kanon/issues/502)) ([6b3e923](https://github.com/yedeya-labs/kanon/commit/6b3e923b6d39e3eba90cf895397dc63653be99ca))
* **lanes:** deny a $ and a glob in the Lead's git push and fetch, and probe each shell spelling of a far-end program ([#496](https://github.com/yedeya-labs/kanon/issues/496)) ([f7c148a](https://github.com/yedeya-labs/kanon/commit/f7c148ab92c85f13ae3e0e67b99a93d5529aedec))
* **lanes:** name the Author or Judge App in lane headers and runtime messages, not an App per role ([#487](https://github.com/yedeya-labs/kanon/issues/487)) ([cc8fcb8](https://github.com/yedeya-labs/kanon/commit/cc8fcb86ec961784a0181a1165955eb4ad3cdd55))


### Documentation

* name what kanon init and kanon doctor enforce of K-MERGE-7 for an adopter ([#503](https://github.com/yedeya-labs/kanon/issues/503)) ([dd5f130](https://github.com/yedeya-labs/kanon/commit/dd5f130feb00985592b56423ec9668b2ec670adc))
* point agent-lead.yml's SETUP header at records that exist ([#501](https://github.com/yedeya-labs/kanon/issues/501)) ([a6ee104](https://github.com/yedeya-labs/kanon/commit/a6ee104fd0ee9670a1860897469a671e8b522e23))


### CI

* **dependabot:** say how to ask for a run now, by changing this file ([#492](https://github.com/yedeya-labs/kanon/issues/492)) ([422b16f](https://github.com/yedeya-labs/kanon/commit/422b16fd4ec55a238e72d5aa8cd1054c3bc1277f))
* **deps:** Bump the kanon group across 2 directories with 8 updates ([#495](https://github.com/yedeya-labs/kanon/issues/495)) ([dcf7f8a](https://github.com/yedeya-labs/kanon/commit/dcf7f8ab1cd8acaca4b131d7d5da78a9b0603793))
* map the QA store's secrets in Kanon's store callers, and declare Vitest as the runner of tests/ ([#497](https://github.com/yedeya-labs/kanon/issues/497)) ([d052ea9](https://github.com/yedeya-labs/kanon/commit/d052ea9abc1e309014bfec61f627287c990ef275))

## [0.34.1](https://github.com/yedeya-labs/kanon/compare/v0.34.0...v0.34.1) (2026-10-07)


### Bug Fixes

* **qa-store:** take the store's role and bucket as secrets, so no log prints them ([#475](https://github.com/yedeya-labs/kanon/issues/475)) ([f4104a0](https://github.com/yedeya-labs/kanon/commit/f4104a02f977aba9c43c33fd251ee5107626a7fd))

## [0.34.0](https://github.com/yedeya-labs/kanon/compare/v0.33.0...v0.34.0) (2026-10-07)


### ⚠ BREAKING CHANGES

* **specs:** read JavaScript test trees from the stack document, and keep gate code escalating under a human-gated promotion ([#482](https://github.com/yedeya-labs/kanon/issues/482))
* **doctor:** report secret.missing for each App or lane secret a workflow maps, and waive a listing finding only for the items named ([#464](https://github.com/yedeya-labs/kanon/issues/464))

### Features

* check merge_group behind a required check, say what a merge queue changes for a lane, and honour a caller's declared path ([#483](https://github.com/yedeya-labs/kanon/issues/483)) ([8f5df7a](https://github.com/yedeya-labs/kanon/commit/8f5df7a739d91512a2a70801d40c366c6ba92956))
* **init:** ask whether to send telemetry, wri… ([13d8325](https://github.com/yedeya-labs/kanon/commit/13d83254d9541c5cf950deed1af454c071a28a69))
* **init:** require the lane check only once a job on the default branch reports it on every pull request ([#456](https://github.com/yedeya-labs/kanon/issues/456)) ([87cd998](https://github.com/yedeya-labs/kanon/commit/87cd99863a0ac4ac2b21e48918fc9c9bfa9cf431))
* **lanes:** add the Explorer's telemetry mode, which reads only the aggregate function and files what it finds ([#471](https://github.com/yedeya-labs/kanon/issues/471)) ([c29c153](https://github.com/yedeya-labs/kanon/commit/c29c1531c775c607b8102c85baa3180ece81a3d7))
* **lanes:** steer the Reviewer's reads to what the read-only checker accepts, and probe the Lead's grant ([#453](https://github.com/yedeya-labs/kanon/issues/453)) ([2c7783c](https://github.com/yedeya-labs/kanon/commit/2c7783c296b3d74e2c71186af90e1d5b7693ec3b))
* **rebase:** install the rebase lane on Kanon, and say a person's rebase takes an Implementer PR out of the chain ([#450](https://github.com/yedeya-labs/kanon/issues/450)) ([720c689](https://github.com/yedeya-labs/kanon/commit/720c6899a9bbfa927c613b1126994790f71d84e5))
* **skills:** require a check only after its job merges, hand over a post-merge checklist, and make kanon apps the person's step ([#445](https://github.com/yedeya-labs/kanon/issues/445)) ([7a23d78](https://github.com/yedeya-labs/kanon/commit/7a23d78b2147daacf5ca5b06be28e335e655a310))
* **specs:** read JavaScript test trees from the stack document, and keep gate code escalating under a human-gated promotion ([#482](https://github.com/yedeya-labs/kanon/issues/482)) ([6bc0d0c](https://github.com/yedeya-labs/kanon/commit/6bc0d0c594504fc8cbaa823f6f9dbbe1c0ce1065))
* **telemetry:** compute the aggregate, and serve it to the Explorer through an aggregate-only function ([#449](https://github.com/yedeya-labs/kanon/issues/449)) ([fa76263](https://github.com/yedeya-labs/kanon/commit/fa762630d4ff772e1f58addb60495ccb0757bcb6))


### Bug Fixes

* **doctor:** count a secret any workflow maps as read, so secret.stale never lists one in use ([#435](https://github.com/yedeya-labs/kanon/issues/435)) ([0d701b6](https://github.com/yedeya-labs/kanon/commit/0d701b607fd8d62524fbc6cffbf937ea4a67e6a4))
* **doctor:** read a private App's permissions from apps-check, and name the token for unused-apps ([#438](https://github.com/yedeya-labs/kanon/issues/438)) ([f26d1af](https://github.com/yedeya-labs/kanon/commit/f26d1afea3d581b52e1c1014ebec4ff5cef43ea9))
* **doctor:** refuse --help with --json, and a value flag followed by a flag ([#486](https://github.com/yedeya-labs/kanon/issues/486)) ([050397d](https://github.com/yedeya-labs/kanon/commit/050397d33995ab543ebed18d9a3b513b57737223))
* **doctor:** report secret.missing for each App or lane secret a workflow maps, and waive a listing finding only for the items named ([#464](https://github.com/yedeya-labs/kanon/issues/464)) ([3759bb9](https://github.com/yedeya-labs/kanon/commit/3759bb9e83c03680bafd976240eec2982c0077bf))
* **init:** the Reviewer's kanon init and kanon apps follow-ups ([#455](https://github.com/yedeya-labs/kanon/issues/455)) ([497c8fe](https://github.com/yedeya-labs/kanon/commit/497c8feab7096ac50dff6c661997a2c2b1df5139))
* **lanes:** credit a re-land only when it says so, hold every register-parser copy, and pin the never-ran re-dispatch ([#465](https://github.com/yedeya-labs/kanon/issues/465)) ([a573732](https://github.com/yedeya-labs/kanon/commit/a573732679b3f152db54d71ddfbcc542ce9fc341))
* name the Author and Judge Apps where prose named an App per role, print the reused App's install page, and say kanon apps edits the Releaser's bypass ([#473](https://github.com/yedeya-labs/kanon/issues/473)) ([dbaf087](https://github.com/yedeya-labs/kanon/commit/dbaf087dd0cabff92e2ec8d97baf6f256384a27a))
* record the release a $/ lane pins, and hold every action to the unread-output guard ([#463](https://github.com/yedeya-labs/kanon/issues/463)) ([8f722a4](https://github.com/yedeya-labs/kanon/commit/8f722a4f558fdcfa2983112ac857fcd8b15e791a))
* the Reviewer's guard follow-ups for brief-guard, rulebook-why, the [#47](https://github.com/yedeya-labs/kanon/issues/47) workflows test and citation-shift ([#447](https://github.com/yedeya-labs/kanon/issues/447)) ([574291d](https://github.com/yedeya-labs/kanon/commit/574291dbab15c6b2b428dea205968b3b7551da5d))


### Documentation

* **qa:** fold the first Overseer audit's ledger delta into the capability ledger ([#469](https://github.com/yedeya-labs/kanon/issues/469)) ([2b070ac](https://github.com/yedeya-labs/kanon/commit/2b070ac4bbd23582eeff1b4a1b8c5d0ea2ab9de3))


### CI

* **deps:** Bump the kanon group across 2 directories with 8 updates ([#461](https://github.com/yedeya-labs/kanon/issues/461)) ([13d8325](https://github.com/yedeya-labs/kanon/commit/13d83254d9541c5cf950deed1af454c071a28a69))

## [0.33.0](https://github.com/yedeya-labs/kanon/compare/v0.32.0...v0.33.0) (2026-10-07)


### Features

* **init:** ask each lane group from one lane catalogue, and every init answer as a question in the adopt skill ([#431](https://github.com/yedeya-labs/kanon/issues/431)) ([4f72b2a](https://github.com/yedeya-labs/kanon/commit/4f72b2aeff45ee207a35a9d6a459d19ea311a01f))
* **init:** ask whether to send telemetry, write the collector caller on yes, and report an unconfigured collector in doctor ([#432](https://github.com/yedeya-labs/kanon/issues/432)) ([212078a](https://github.com/yedeya-labs/kanon/commit/212078ac629f93a97048faef4449d6e0168e39da))
* **overseer:** run the Overseer on Kanon, with a QA store and a runtime-version trigger ([#430](https://github.com/yedeya-labs/kanon/issues/430)) ([718f8eb](https://github.com/yedeya-labs/kanon/commit/718f8ebe62adc0c3b14a3fce89368960640a8499))


### CI

* balance the unit-test shards by measured file duration ([#429](https://github.com/yedeya-labs/kanon/issues/429)) ([1cae0c3](https://github.com/yedeya-labs/kanon/commit/1cae0c3712093115da1a860583450a5b6271e377))

## [0.32.0](https://github.com/yedeya-labs/kanon/compare/v0.31.0...v0.32.0) (2026-10-06)


### Features

* **doctor:** declare the kanon plugin in the repository, and report a declared release other than the pin ([#424](https://github.com/yedeya-labs/kanon/issues/424)) ([3db5b38](https://github.com/yedeya-labs/kanon/commit/3db5b3881a92839344ebd4e2aaab64e8a6dfcb4c))
* **overseer:** route upstream findings by a declared adoption-record choice ([#426](https://github.com/yedeya-labs/kanon/issues/426)) ([62986d8](https://github.com/yedeya-labs/kanon/commit/62986d8d8a633c24f0fae835672082de7fba667f))


### Tests

* assert both actionlint wrapper steps in CI carry no token ([#425](https://github.com/yedeya-labs/kanon/issues/425)) ([a9ed9fd](https://github.com/yedeya-labs/kanon/commit/a9ed9fdf72af96671497ab0eda9eee80246263b7))

## [0.31.0](https://github.com/yedeya-labs/kanon/compare/v0.30.0...v0.31.0) (2026-10-06)


### Features

* **citation-guard:** read a configurable list of Markdown globs, docs/**/*.md by default ([#408](https://github.com/yedeya-labs/kanon/issues/408)) ([24385b6](https://github.com/yedeya-labs/kanon/commit/24385b6076d3c136d62cac22ed943a5b0d06fb3e))


### Tests

* **workflows:** hold each base-script judge to its bare command once --path globs are removed ([#421](https://github.com/yedeya-labs/kanon/issues/421)) ([2dffd8e](https://github.com/yedeya-labs/kanon/commit/2dffd8e05de0140f311d6ee8eba3988d7bce96bc))


### CI

* **deps:** upgrade Kanon to v0.30.0 ([#412](https://github.com/yedeya-labs/kanon/issues/412)) ([1d6e310](https://github.com/yedeya-labs/kanon/commit/1d6e3107655d1540f8dad0a66a47ffd4699734a3))
* run the citation guard and citation-shift over rulebook/ and the READMEs too ([#409](https://github.com/yedeya-labs/kanon/issues/409)) ([7675d06](https://github.com/yedeya-labs/kanon/commit/7675d064674afbd0e85dbc713cf3d05d1ae09285))
* shard the unit suite over four jobs and run lint, type-check and actionlint beside them ([#410](https://github.com/yedeya-labs/kanon/issues/410)) ([3f2f197](https://github.com/yedeya-labs/kanon/commit/3f2f197ff02f64125a501b8f33bb453893a37918))

## [0.30.0](https://github.com/yedeya-labs/kanon/compare/v0.29.0...v0.30.0) (2026-10-06)


### ⚠ BREAKING CHANGES

* **citation-guard:** report a citation that names no identifier as unanchored, not as a broken guard ([#398](https://github.com/yedeya-labs/kanon/issues/398))

### Features

* **doctor:** waive a finding under ## Choices, the same for every repository ([#396](https://github.com/yedeya-labs/kanon/issues/396)) ([ae42ed0](https://github.com/yedeya-labs/kanon/commit/ae42ed0f3771fbed1b201ca27d92ebeb4f8c706f))


### Bug Fixes

* **citation-guard:** report a citation that names no identifier as unanchored, not as a broken guard ([#398](https://github.com/yedeya-labs/kanon/issues/398)) ([89d54dc](https://github.com/yedeya-labs/kanon/commit/89d54dca43b2963073a5a1fb66374bf9c99be4e0))
* **init:** keep a # inside a quoted CI name ([#384](https://github.com/yedeya-labs/kanon/issues/384)) ([aa80425](https://github.com/yedeya-labs/kanon/commit/aa8042579ce2d6d7d5f03c411ce8b086c5ac164a))
* judge the blocks smoke's sign-off by the default branch's record, and give the Lead no symlink to write through ([#392](https://github.com/yedeya-labs/kanon/issues/392)) ([f590855](https://github.com/yedeya-labs/kanon/commit/f590855cd7407697fe791ceb7cc6fcce747f47c0))
* **lanes:** give the Reviewer a user scope its job made, and re-probe its grant on every claude-code-action bump ([#399](https://github.com/yedeya-labs/kanon/issues/399)) ([71d8735](https://github.com/yedeya-labs/kanon/commit/71d87350748b2e7c74ecadcca75233b61d9e39b0))
* **lanes:** spec-patch listing waits, Overseer partial re-run says why, agents can commit a first playbook ([#395](https://github.com/yedeya-labs/kanon/issues/395)) ([0f63b51](https://github.com/yedeya-labs/kanon/commit/0f63b51582d1a87ac1223e432a6e2d04f07f2f0d))
* **qa:** name an unmarked Implementer comment in dispatch-sweep and project-digest ([#383](https://github.com/yedeya-labs/kanon/issues/383)) ([7ca2b84](https://github.com/yedeya-labs/kanon/commit/7ca2b84162c99c0335f931eaf4d8be29fe212d1e))


### Performance

* **lane-check:** run the checks in one Node process instead of a yq and jq per value ([#402](https://github.com/yedeya-labs/kanon/issues/402)) ([4ede4ad](https://github.com/yedeya-labs/kanon/commit/4ede4ad72f259f767119a2b8f187490ed55c56ce))


### Refactoring

* **telemetry:** give each escalation path a category and derive the esc_* fields from it ([#391](https://github.com/yedeya-labs/kanon/issues/391)) ([36c5f11](https://github.com/yedeya-labs/kanon/commit/36c5f1143abef534582cc4f474ef00138b7f123f))


### Tests

* split the slow unit suites by area, and time out the spawn-heavy blocks explicitly ([#400](https://github.com/yedeya-labs/kanon/issues/400)) ([db04b2a](https://github.com/yedeya-labs/kanon/commit/db04b2a16e992432ca55f63661b1e69f55148cd0))


### CI

* **deps:** upgrade Kanon to v0.29.0 ([#394](https://github.com/yedeya-labs/kanon/issues/394)) ([c5959a6](https://github.com/yedeya-labs/kanon/commit/c5959a61e8779f32c09fc5422aaa64a993453351))
* run citation-guard and citation-shift on Kanon's own tree ([#385](https://github.com/yedeya-labs/kanon/issues/385)) ([38e779b](https://github.com/yedeya-labs/kanon/commit/38e779bd512a5075a712107c94de5b86fb486ab8))

## [0.29.0](https://github.com/yedeya-labs/kanon/compare/v0.28.0...v0.29.0) (2026-10-06)


### Features

* **cli:** add kanon doctor, with a versioned JSON output ([#370](https://github.com/yedeya-labs/kanon/issues/370)) ([b9daf5b](https://github.com/yedeya-labs/kanon/commit/b9daf5bc8137852e486c27f66273b2fad793df75))
* **cli:** make kanon init scriptable, with a flag per question and JSON output ([#371](https://github.com/yedeya-labs/kanon/issues/371)) ([1fcf39f](https://github.com/yedeya-labs/kanon/commit/1fcf39f730b7968fdaf522c8a21986bfac603f70))
* close the L5 gaps: Releaser bypass in kanon apps and doctor, dco exempts the Releaser, implementer status binds to the pushed head ([#379](https://github.com/yedeya-labs/kanon/issues/379)) ([53c97da](https://github.com/yedeya-labs/kanon/commit/53c97da14b1ad2dcf3bc93e7a96f29e8e3e183b9))
* **skills:** ship the agent-client skills adopt, doctor and upgrade as the kanon Claude Code plugin ([#374](https://github.com/yedeya-labs/kanon/issues/374)) ([3eea068](https://github.com/yedeya-labs/kanon/commit/3eea068c2ee1a69bedac1ed575ba4475b15695a7))


### Bug Fixes

* **qa:** harden lane role markers, guards and the smoke input, and drop adopter examples ([#378](https://github.com/yedeya-labs/kanon/issues/378)) ([dae9fa5](https://github.com/yedeya-labs/kanon/commit/dae9fa59ba63ea05854af82c751b4d7aa23f8026))


### Documentation

* **adr:** record who adopts Kanon, and build for agent-client developers first ([#364](https://github.com/yedeya-labs/kanon/issues/364)) ([012dcdc](https://github.com/yedeya-labs/kanon/commit/012dcdc4c1d99c459dd0860a42bc8612877a1919))


### CI

* **deps:** Bump the github-actions group across 2 directories with 2 updates ([#354](https://github.com/yedeya-labs/kanon/issues/354)) ([53c80e9](https://github.com/yedeya-labs/kanon/commit/53c80e911233e66851ea3b0c479df153f5b3975c))
* hold Kanon's own pins below v0.28.0 until L5, and run the telemetry collector hourly ([#369](https://github.com/yedeya-labs/kanon/issues/369)) ([dd21ebc](https://github.com/yedeya-labs/kanon/commit/dd21ebc778b0f37cc7ed3e5c2558ea4e0607b10c))

## [0.28.0](https://github.com/yedeya-labs/kanon/compare/v0.27.0...v0.28.0) (2026-10-06)


### ⚠ BREAKING CHANGES

* **lanes:** run the lanes as two Apps, Author and Judge, with fixed secrets and the register's shared-slug rows ([#358](https://github.com/yedeya-labs/kanon/issues/358))
* **lanes:** require the role marker and the implementer status, and refuse revise and rebase outside the status chain ([#333](https://github.com/yedeya-labs/kanon/issues/333))

### Features

* **cli:** kanon init, and the requirements file each release ships ([#328](https://github.com/yedeya-labs/kanon/issues/328)) ([fc86c2d](https://github.com/yedeya-labs/kanon/commit/fc86c2d10d0f9bfd11a0d1a5994c27ea90cef0a0))
* **declarations:** screen the digest for the declared environment name, and resolve `@/` by suffix ([#350](https://github.com/yedeya-labs/kanon/issues/350)) ([6843b8a](https://github.com/yedeya-labs/kanon/commit/6843b8a910e4bde010dc33a53c3ef77fe8f2cc03))
* **lanes:** move the remaining Opus lanes to Opus 5.5 and take gate-candidate off decided issues ([#334](https://github.com/yedeya-labs/kanon/issues/334)) ([21e7506](https://github.com/yedeya-labs/kanon/commit/21e7506344b8accfbdfb514db207a755d5d9f2d7))
* **lanes:** require the role marker and the implementer status, and refuse revise and rebase outside the status chain ([#333](https://github.com/yedeya-labs/kanon/issues/333)) ([4ea8de2](https://github.com/yedeya-labs/kanon/commit/4ea8de22138d0268c085bb39bd1ff1994543be0a))
* **lanes:** run the lanes as two Apps, Author and Judge, with fixed secrets and the register's shared-slug rows ([#358](https://github.com/yedeya-labs/kanon/issues/358)) ([bad955a](https://github.com/yedeya-labs/kanon/commit/bad955adb81292bcd853bf42b4c616f62036e69e))
* **merge:** let a human-gated production promotion widen the green zone to high-risk paths ([#340](https://github.com/yedeya-labs/kanon/issues/340)) ([31141a6](https://github.com/yedeya-labs/kanon/commit/31141a667847d2979a2748f3d9906baca8135373))
* **telemetry:** implement plan 0002 decisions 17 to 19 in the importer, the schema, the function and the register ([#362](https://github.com/yedeya-labs/kanon/issues/362)) ([87be69c](https://github.com/yedeya-labs/kanon/commit/87be69cebc064296f73211cd0f41d734cce3c808))


### Bug Fixes

* **agent-classify:** drop the `code` output nothing reads ([#339](https://github.com/yedeya-labs/kanon/issues/339)) ([00f11dc](https://github.com/yedeya-labs/kanon/commit/00f11dcdbef822c9420c588c6cf305cb69672887))
* **citation:** advisory checks for a typo counted as a dependency and a code-comment coordinate the diff wrote ([#343](https://github.com/yedeya-labs/kanon/issues/343)) ([e4edc3f](https://github.com/yedeya-labs/kanon/commit/e4edc3f367b053a67899ae4763adf0afc555ff22))
* close five guard reviewer follow-ups ([#349](https://github.com/yedeya-labs/kanon/issues/349)) ([4a58180](https://github.com/yedeya-labs/kanon/commit/4a581806f9fc83e518ab9a4661443b7957ae846a))
* credit only a named re-land, judge the release PR's confirmed head, and correct three stale claims ([#355](https://github.com/yedeya-labs/kanon/issues/355)) ([58bb949](https://github.com/yedeya-labs/kanon/commit/58bb94949b67986f4a382c4307a7f463f0955175))
* **telemetry:** close five telemetry reviewer follow-ups before the collector goes live ([#346](https://github.com/yedeya-labs/kanon/issues/346)) ([3941342](https://github.com/yedeya-labs/kanon/commit/39413422e74d0533b9562305bb870aaf43fd8508))
* **telemetry:** close the plan 0002 import, ingest and transcript-count gaps before the collector goes live ([#359](https://github.com/yedeya-labs/kanon/issues/359)) ([9b9cf5b](https://github.com/yedeya-labs/kanon/commit/9b9cf5b39bf9cb0bd934f27379e4f4e915a0cc90))


### Tests

* keep every test's writes out of Kanon's own tree ([#341](https://github.com/yedeya-labs/kanon/issues/341)) ([d9c7256](https://github.com/yedeya-labs/kanon/commit/d9c72565612afbe1e1da5c37732e8fa22026a6fe))


### CI

* **deps:** Bump the kanon group across 1 directory with 6 updates ([#353](https://github.com/yedeya-labs/kanon/issues/353)) ([8f3c2cd](https://github.com/yedeya-labs/kanon/commit/8f3c2cd02167626dd22e8664e4bebb76ec5ab797))
* **deps:** check Kanon's own pins daily ([#332](https://github.com/yedeya-labs/kanon/issues/332)) ([b1caa6d](https://github.com/yedeya-labs/kanon/commit/b1caa6d98d7fb031cd545c98d24b244b71280b81))

## [0.27.0](https://github.com/yedeya-labs/kanon/compare/v0.26.0...v0.27.0) (2026-10-05)


### ⚠ BREAKING CHANGES

* **lanes:** run no tree code beside a write token, except where the Owner accepted it ([#317](https://github.com/yedeya-labs/kanon/issues/317))

### Features

* **declarations:** read an omitted declaration as its documented default ([#323](https://github.com/yedeya-labs/kanon/issues/323)) ([69f9a24](https://github.com/yedeya-labs/kanon/commit/69f9a24b035e27fb515b02868a71d5754f17819b))
* **lanes:** create a missing taxonomy label on first use, from rulebook/labels.json ([#309](https://github.com/yedeya-labs/kanon/issues/309)) ([9cccda0](https://github.com/yedeya-labs/kanon/commit/9cccda0f61cfe5c3419e0bde33323761a0781f5e))
* **lanes:** write persona headers, role markers and the implementer status, and read the marker beside the login ([#310](https://github.com/yedeya-labs/kanon/issues/310)) ([41c88da](https://github.com/yedeya-labs/kanon/commit/41c88da57aa290739566526c0264670b5e39cc60))


### Bug Fixes

* **lanes:** give each smoke run its own concurrency group in every lane ([#319](https://github.com/yedeya-labs/kanon/issues/319)) ([0c49bb8](https://github.com/yedeya-labs/kanon/commit/0c49bb81febb83f86bfcfdd83328f6bb5f1844bc))
* **lanes:** run no tree code beside a write token, except where the Owner accepted it ([#317](https://github.com/yedeya-labs/kanon/issues/317)) ([295963a](https://github.com/yedeya-labs/kanon/commit/295963a5d07ee1f8a275e2059536204a08604094))

## [0.26.0](https://github.com/yedeya-labs/kanon/compare/v0.25.0...v0.26.0) (2026-10-05)


### ⚠ BREAKING CHANGES

* **telemetry:** trust the default branch's ref for the telemetry store and drop its environment ([#293](https://github.com/yedeya-labs/kanon/issues/293))
* **qa-store:** trust the default branch's ref for the QA store, drop its environment, and guard id-token ([#291](https://github.com/yedeya-labs/kanon/issues/291))

### Features

* **lanes:** audit Kanon's own code with the code-audit lane, from its last release ([#306](https://github.com/yedeya-labs/kanon/issues/306)) ([d981b2f](https://github.com/yedeya-labs/kanon/commit/d981b2f13485f8ac5eec71ddae1f84eb4d19350c))
* **qa-store:** trust the default branch's ref for the QA store, drop its environment, and guard id-token ([#291](https://github.com/yedeya-labs/kanon/issues/291)) ([d70de29](https://github.com/yedeya-labs/kanon/commit/d70de296618379cac87b8ede1c6748d199f2388e))
* **telemetry:** move the telemetry collector into Kanon and install it on Kanon ([#311](https://github.com/yedeya-labs/kanon/issues/311)) ([55aab15](https://github.com/yedeya-labs/kanon/commit/55aab15da4a3ebf6acebecf4d7cc78a67849986e))
* **telemetry:** trust the default branch's ref for the telemetry store and drop its environment ([#293](https://github.com/yedeya-labs/kanon/issues/293)) ([77f8a73](https://github.com/yedeya-labs/kanon/commit/77f8a73d19406f5751b3727e164d088e99329223))


### Bug Fixes

* **cli:** `kanon apps` takes --owner for a personal account or an organisation, refuses outside the checkout, and names its token ([#299](https://github.com/yedeya-labs/kanon/issues/299)) ([b38b8b7](https://github.com/yedeya-labs/kanon/commit/b38b8b742e47d1ce9a7356e0b393051e8aaecdf9))
* **lanes:** keep the App private key out of every lane's agent job ([#302](https://github.com/yedeya-labs/kanon/issues/302)) ([c30a83b](https://github.com/yedeya-labs/kanon/commit/c30a83b2b1ebedbd5258618fc62995b696f9a8b5))
* **spec-lib:** read the reference corpus from git, and never crash on a file it can't read ([#305](https://github.com/yedeya-labs/kanon/issues/305)) ([532e211](https://github.com/yedeya-labs/kanon/commit/532e2117cbf690884a0053d9273579259e9e47ba))


### Documentation

* **decisions:** record personal accounts and the two-App model in ADR 0013 ([#301](https://github.com/yedeya-labs/kanon/issues/301)) ([4ba0a17](https://github.com/yedeya-labs/kanon/commit/4ba0a171d0cc4afed4f62005ae3bce5af9a71ad1))


### CI

* **deps:** Bump the kanon group across 1 directory with 4 updates ([#253](https://github.com/yedeya-labs/kanon/issues/253)) ([93af751](https://github.com/yedeya-labs/kanon/commit/93af751ca33e8f9509a4f13a6edcf8821fd3a8fb))

## [0.25.0](https://github.com/yedeya-labs/kanon/compare/v0.24.0...v0.25.0) (2026-10-05)


### ⚠ BREAKING CHANGES

* **lanes:** move the Overseer into Kanon as an optional lane that files only what the adopter can act on ([#271](https://github.com/yedeya-labs/kanon/issues/271))
* **lanes:** move the code audit into Kanon, and read the code trees from the stack document ([#257](https://github.com/yedeya-labs/kanon/issues/257))
* **lanes:** load no project settings in the Reviewer, so its flags are the whole grant ([#282](https://github.com/yedeya-labs/kanon/issues/282))
* **lanes:** restrict the Reviewer's shell to an allow-list that runs no PR code ([#276](https://github.com/yedeya-labs/kanon/issues/276))
* escalate an invariant promotion at merge, fix two brief-guard checks, and drop the old digest webhook name ([#270](https://github.com/yedeya-labs/kanon/issues/270))
* **lanes:** run no PR code in the review job, stamp only this run's verdict, and skip zero-item reconciles ([#235](https://github.com/yedeya-labs/kanon/issues/235))
* **lanes:** read tooling tests' directories from the declared pipeline code, drop the environment's name, and guard against adopter literals ([#237](https://github.com/yedeya-labs/kanon/issues/237))
* **lanes:** sign agent commits off as the recorded delegate, and exempt Kanon from Dependabot's default cooldown ([#245](https://github.com/yedeya-labs/kanon/issues/245))

### Features

* escalate an invariant promotion at merge, fix two brief-guard checks, and drop the old digest webhook name ([#270](https://github.com/yedeya-labs/kanon/issues/270)) ([2a9adc7](https://github.com/yedeya-labs/kanon/commit/2a9adc7055a5d876985cb8fcda3f457b45a693e5))
* **lanes:** move the code audit into Kanon, and read the code trees from the stack document ([#257](https://github.com/yedeya-labs/kanon/issues/257)) ([be2cc00](https://github.com/yedeya-labs/kanon/commit/be2cc001e86a17f1430cc419a114c808d9a7d391))
* **lanes:** move the dispatch sweep into Kanon, reading its cost rows from the store or run artifacts ([#247](https://github.com/yedeya-labs/kanon/issues/247)) ([7a8be8d](https://github.com/yedeya-labs/kanon/commit/7a8be8d9fbde42b46a3e6c96d4816032af9b3e31))
* **lanes:** move the Explorer's sweep into Kanon, on the store contract and the adopter's sweep hook ([#259](https://github.com/yedeya-labs/kanon/issues/259)) ([449182a](https://github.com/yedeya-labs/kanon/commit/449182aacbd071923544253013dfca4d9c1fab16))
* **lanes:** move the Overseer into Kanon as an optional lane that files only what the adopter can act on ([#271](https://github.com/yedeya-labs/kanon/issues/271)) ([d0915f4](https://github.com/yedeya-labs/kanon/commit/d0915f4f2ae54327e5c5b8abe3156ff9e2279453))
* **lanes:** restrict the Reviewer's shell to an allow-list that runs no PR code ([#276](https://github.com/yedeya-labs/kanon/issues/276)) ([4d29e9c](https://github.com/yedeya-labs/kanon/commit/4d29e9c733f5b320d535544bd6a2718740e41505))
* **lanes:** run no PR code in the review job, stamp only this run's verdict, and skip zero-item reconciles ([#235](https://github.com/yedeya-labs/kanon/issues/235)) ([72a740c](https://github.com/yedeya-labs/kanon/commit/72a740c52f0f0b21326e5688642b15678a24e4af))
* **lanes:** run the Implementer on Kanon's own repository, inert until its App exists ([#231](https://github.com/yedeya-labs/kanon/issues/231)) ([be1077e](https://github.com/yedeya-labs/kanon/commit/be1077e1e4fbcbbf0b1c9be5216698318ab80870))


### Bug Fixes

* **citation-guards:** clear the citation and doc-guard backlog ([#227](https://github.com/yedeya-labs/kanon/issues/227)) ([d742bdf](https://github.com/yedeya-labs/kanon/commit/d742bdf549a5b8458f0f86aa781f4c1c6435e4ce))
* free the implement slot without the App token, say what a merge queue's push does at the gate, and don't credit reverted deploys ([#262](https://github.com/yedeya-labs/kanon/issues/262)) ([f3a2217](https://github.com/yedeya-labs/kanon/commit/f3a22177036a0646e0d9e82319418a480387d69a))
* judge the release PR at its branch head, and stop two closing-refs misdiagnoses ([#244](https://github.com/yedeya-labs/kanon/issues/244)) ([26ee2aa](https://github.com/yedeya-labs/kanon/commit/26ee2aaf4da543b79c749a203ee52ecb9853606a))
* **lanes:** keep the App private key out of the spine's agent job ([#281](https://github.com/yedeya-labs/kanon/issues/281)) ([864bfff](https://github.com/yedeya-labs/kanon/commit/864bfff556b629e8a7bcfb33749982758ed331b8))
* **lanes:** load no project settings in the Reviewer, so its flags are the whole grant ([#282](https://github.com/yedeya-labs/kanon/issues/282)) ([b7dfae1](https://github.com/yedeya-labs/kanon/commit/b7dfae1179b478e4a80c7dcce5da827acc49df1b))
* **lanes:** re-dispatch an issue outside a project whose latest implement run left nothing ([#265](https://github.com/yedeya-labs/kanon/issues/265)) ([4a89bd5](https://github.com/yedeya-labs/kanon/commit/4a89bd504ea3df70c40e6639bb0fe3a64813943e))
* **lanes:** read tooling tests' directories from the declared pipeline code, drop the environment's name, and guard against adopter literals ([#237](https://github.com/yedeya-labs/kanon/issues/237)) ([a7986ea](https://github.com/yedeya-labs/kanon/commit/a7986ead1777a00fc53a378d874642e957b2a1df))
* **lanes:** red an implement run that ends green with no branch, PR or comment ([#252](https://github.com/yedeya-labs/kanon/issues/252)) ([a218007](https://github.com/yedeya-labs/kanon/commit/a21800780c2929400c150b416cf7f6dd78af95d0))
* **lanes:** sign agent commits off as the recorded delegate, and exempt Kanon from Dependabot's default cooldown ([#245](https://github.com/yedeya-labs/kanon/issues/245)) ([e49a59f](https://github.com/yedeya-labs/kanon/commit/e49a59fcb588028cf69f30b507345018b3ac2c01))
* **lead:** credit a deploy whose reverted work was re-landed by a new pull request ([#278](https://github.com/yedeya-labs/kanon/issues/278)) ([aa2599e](https://github.com/yedeya-labs/kanon/commit/aa2599e36949eb0e091456edb4dc8c271997a45b))
* **lead:** settle the dispatch-sweep and project-digest backlog ([#242](https://github.com/yedeya-labs/kanon/issues/242)) ([9f0e5f9](https://github.com/yedeya-labs/kanon/commit/9f0e5f9ed2d7520d06114409b324c4e2e47115cc))
* **merge:** read the Merger's register from the default branch, evaluate lane-gate conditions, and record K-MERGE-4's link exception ([#236](https://github.com/yedeya-labs/kanon/issues/236)) ([b352722](https://github.com/yedeya-labs/kanon/commit/b352722739529f6f252d4ec91ecef128422f5d52))
* **qa-store:** make a partial re-run of a store-coupled lane safe, and hold store jobs to the block ([#228](https://github.com/yedeya-labs/kanon/issues/228)) ([0de8a2c](https://github.com/yedeya-labs/kanon/commit/0de8a2c8faf60d289ded4ea263f966f51224de64))


### Documentation

* **plans:** plan the lean installation ([#292](https://github.com/yedeya-labs/kanon/issues/292)) ([ba6cc65](https://github.com/yedeya-labs/kanon/commit/ba6cc65b8c4dc0e19f14bc3af66c8b3c152eee9f))
* **qa:** register the Implementer and Explorer Apps the Owner created ([#289](https://github.com/yedeya-labs/kanon/issues/289)) ([fdfbbd9](https://github.com/yedeya-labs/kanon/commit/fdfbbd9a4910d5045e280243b3a00a0bf31bc2c8))


### Tests

* **lanes:** fail a lane job that GitHub's transitive implicit success() never starts ([#267](https://github.com/yedeya-labs/kanon/issues/267)) ([e38e537](https://github.com/yedeya-labs/kanon/commit/e38e5372e3e7fc7f07a9eb8ac247ed3b06e3772e))
* widen five guards and resolve every script's CLI entry check through realpath ([#256](https://github.com/yedeya-labs/kanon/issues/256)) ([d3c186b](https://github.com/yedeya-labs/kanon/commit/d3c186b9e5793dc8aae11c9e69473bde5d7889a1))


### CI

* fail PR text that names the reference adopter, and a rule Why that cites the project's issues or files ([#258](https://github.com/yedeya-labs/kanon/issues/258)) ([e396bad](https://github.com/yedeya-labs/kanon/commit/e396bad19a1ce3b34ea2d996d6af6234c211fbab))

## [0.24.0](https://github.com/yedeya-labs/kanon/compare/v0.23.0...v0.24.0) (2026-10-04)


### Features

* **qa-store:** define the QA store contract and ship its AWS implementation ([#222](https://github.com/yedeya-labs/kanon/issues/222)) ([cc9db0e](https://github.com/yedeya-labs/kanon/commit/cc9db0eef9668a1a94326e1eb1fbe0e925de9925))

## [0.23.0](https://github.com/yedeya-labs/kanon/compare/v0.22.0...v0.23.0) (2026-10-04)


### ⚠ BREAKING CHANGES

* **lanes:** declare the weekly digest's audience, narrow K-LAYOUT-18's exemption, and name the environment early ([#221](https://github.com/yedeya-labs/kanon/issues/221))

### Features

* **lanes:** declare the weekly digest's audience, narrow K-LAYOUT-18's exemption, and name the environment early ([#221](https://github.com/yedeya-labs/kanon/issues/221)) ([c4908d8](https://github.com/yedeya-labs/kanon/commit/c4908d8f29d80e06315cd800fd21820fb3f53121))

## [0.22.0](https://github.com/yedeya-labs/kanon/compare/v0.21.0...v0.22.0) (2026-10-04)


### Features

* **lanes:** move the project and weekly digests into Kanon, and fix each caller's file name ([#216](https://github.com/yedeya-labs/kanon/issues/216)) ([b12d9f2](https://github.com/yedeya-labs/kanon/commit/b12d9f22234f86400ebc54d7cc3351588c5a7f91))


### Documentation

* **plans:** read the dispatch sweep's cost rows from the store first, and record plan 0004's progress ([#211](https://github.com/yedeya-labs/kanon/issues/211)) ([fa0b47b](https://github.com/yedeya-labs/kanon/commit/fa0b47bbc1bda7f71495b3a935299158d72605ad))

## [0.21.0](https://github.com/yedeya-labs/kanon/compare/v0.20.0...v0.21.0) (2026-10-04)


### Features

* **lanes:** move the Merger and the Lead's reconciler into Kanon ([#206](https://github.com/yedeya-labs/kanon/issues/206)) ([5a58927](https://github.com/yedeya-labs/kanon/commit/5a5892753d68da1097bf156ebee609bcb6d2944d))
* **telemetry:** read a lane's cost rows from its run artifacts ([#204](https://github.com/yedeya-labs/kanon/issues/204)) ([9f4bcf5](https://github.com/yedeya-labs/kanon/commit/9f4bcf58058c82fe80d984c8ad13f81de73a0f8f))

## [0.20.0](https://github.com/yedeya-labs/kanon/compare/v0.19.0...v0.20.0) (2026-10-04)


### ⚠ BREAKING CHANGES

* **lead:** read the reference environment's deploy from the adoption record ([#198](https://github.com/yedeya-labs/kanon/issues/198))

### Features

* **lead:** read the reference environment's deploy from the adoption record ([#198](https://github.com/yedeya-labs/kanon/issues/198)) ([162ce14](https://github.com/yedeya-labs/kanon/commit/162ce14ba30a73a60ee0dfcc90cb7548a04f546a))


### Documentation

* **plans:** record the Owner's decisions on plan 0004 ([#196](https://github.com/yedeya-labs/kanon/issues/196)) ([658749f](https://github.com/yedeya-labs/kanon/commit/658749fdec8ca0211cd1d399ceb3bd452355213c))

## [0.19.0](https://github.com/yedeya-labs/kanon/compare/v0.18.0...v0.19.0) (2026-10-03)


### Features

* **lanes:** write protocol strings with role names, and narrow each lane's App token ([#155](https://github.com/yedeya-labs/kanon/issues/155)) ([efdcd0a](https://github.com/yedeya-labs/kanon/commit/efdcd0a0bf7895059bdaf998ddf73e98fd725dbb))


### Bug Fixes

* **lane-check:** pass the release caller, parse the declaration files, and let an adopter run apps-check ([#172](https://github.com/yedeya-labs/kanon/issues/172)) ([6226585](https://github.com/yedeya-labs/kanon/commit/6226585889ee0d6a9491747c204c1785d6c844a6))


### Documentation

* **adoption:** close the gaps a first adopter hit setting up the review lane ([#156](https://github.com/yedeya-labs/kanon/issues/156)) ([a449ec1](https://github.com/yedeya-labs/kanon/commit/a449ec1e150d20f7e441497b0f13ec4f5215115c))
* **plans:** plan the move of the remaining lanes, and record step 6 as paused ([#194](https://github.com/yedeya-labs/kanon/issues/194)) ([d1ee46f](https://github.com/yedeya-labs/kanon/commit/d1ee46fb40fa51273ac1f16c63bb2ad13d096b11))

## [0.18.0](https://github.com/yedeya-labs/kanon/compare/v0.17.0...v0.18.0) (2026-10-03)


### Features

* **guards:** escalate agent instruction changes, and check a wrapped caller's pin ([#149](https://github.com/yedeya-labs/kanon/issues/149)) ([cb2de9a](https://github.com/yedeya-labs/kanon/commit/cb2de9afa0741f7b1b2b48cc2c47eb203024c30c))


### Bug Fixes

* **guards:** cite Kanon's rules in brief-guard's messages, not the reference adopter's documents ([#145](https://github.com/yedeya-labs/kanon/issues/145)) ([4b5c307](https://github.com/yedeya-labs/kanon/commit/4b5c307dff8d0b9e7ec60d6d686005e1d7709d4b))
* **spec:** read a bare pytest or Go test file name in a spec as the file it names ([#147](https://github.com/yedeya-labs/kanon/issues/147)) ([90edeeb](https://github.com/yedeya-labs/kanon/commit/90edeebc8fbd86d3e51edb0a5b71869a234ea1f1))
* **spec:** read only the titles of tests pytest collects and go test runs ([#148](https://github.com/yedeya-labs/kanon/issues/148)) ([20b0ea6](https://github.com/yedeya-labs/kanon/commit/20b0ea6517f94392894ca5519e4d939795b7d662))
* **tests:** catch an account id in an ECR hostname in the public-tree guard ([#144](https://github.com/yedeya-labs/kanon/issues/144)) ([1ea29d1](https://github.com/yedeya-labs/kanon/commit/1ea29d10439410a426dc56a17f3055bde1787136))

## [0.17.0](https://github.com/yedeya-labs/kanon/compare/v0.16.0...v0.17.0) (2026-10-03)


### ⚠ BREAKING CHANGES

* **lanes:** take the reference adopter's stack out of the lane prompts ([#140](https://github.com/yedeya-labs/kanon/issues/140))
* **lanes:** start only the test database the project declares ([#139](https://github.com/yedeya-labs/kanon/issues/139))
* **guards:** read the brief and doc-path exemptions from the adopter's exemptions file ([#137](https://github.com/yedeya-labs/kanon/issues/137))
* **guards:** read the adopter's escalation paths and pipeline code from its escalation file ([#135](https://github.com/yedeya-labs/kanon/issues/135))
* **guards:** take roadmap milestones from the repository, not the reference adopter's names ([#136](https://github.com/yedeya-labs/kanon/issues/136))

### Features

* **guards:** read the adopter's escalation paths and pipeline code from its escalation file ([#135](https://github.com/yedeya-labs/kanon/issues/135)) ([610b111](https://github.com/yedeya-labs/kanon/commit/610b111430eba95041df177e34caa663abb61a04))
* **guards:** read the brief and doc-path exemptions from the adopter's exemptions file ([#137](https://github.com/yedeya-labs/kanon/issues/137)) ([b95d2c4](https://github.com/yedeya-labs/kanon/commit/b95d2c442372d431b0cb80f910d7602c29fc8423))
* **guards:** take roadmap milestones from the repository, not the reference adopter's names ([#136](https://github.com/yedeya-labs/kanon/issues/136)) ([781c391](https://github.com/yedeya-labs/kanon/commit/781c3916fedc09afd267d0fd119439aa05784387))
* **lanes:** start only the test database the project declares ([#139](https://github.com/yedeya-labs/kanon/issues/139)) ([4774799](https://github.com/yedeya-labs/kanon/commit/477479924f4a64689c1c703b5a176c20ee7d42eb))
* **lanes:** take the reference adopter's stack out of the lane prompts ([#140](https://github.com/yedeya-labs/kanon/issues/140)) ([5900e22](https://github.com/yedeya-labs/kanon/commit/5900e2278affd0d361fd2b8c2d09ac4643d76338))


### Bug Fixes

* **release:** pass a package's first release, whose manifest entry is new ([#134](https://github.com/yedeya-labs/kanon/issues/134)) ([715d507](https://github.com/yedeya-labs/kanon/commit/715d507250c43f666cfeb6f1f8b8b66cac3fcacb))
* **telemetry:** keep the version-2 telemetry artifact 90 days ([#133](https://github.com/yedeya-labs/kanon/issues/133)) ([e79b5a6](https://github.com/yedeya-labs/kanon/commit/e79b5a6988ad2f20ff09cd5ceed61c355f5a3781))
* **tests:** don't read a commit hash's digits as an AWS account id ([#131](https://github.com/yedeya-labs/kanon/issues/131)) ([beb0d98](https://github.com/yedeya-labs/kanon/commit/beb0d980e5c45440054f713948ff3e982c2edbef))

## [0.16.0](https://github.com/yedeya-labs/kanon/compare/v0.15.1...v0.16.0) (2026-10-03)


### Features

* **spec:** recognise tests and their titles by a fixed per-language convention ([#125](https://github.com/yedeya-labs/kanon/issues/125)) ([3aef40c](https://github.com/yedeya-labs/kanon/commit/3aef40c52a3e859035050b95110d166b181cc75a))


### Bug Fixes

* **release:** refuse a release PR that moves a version backwards or to one it doesn't release ([#126](https://github.com/yedeya-labs/kanon/issues/126)) ([5b80abd](https://github.com/yedeya-labs/kanon/commit/5b80abdce2efc1cb436d7d52a18e8839df1537ae))


### Documentation

* **plans:** let step 6 go ahead without the telemetry store ([#122](https://github.com/yedeya-labs/kanon/issues/122)) ([3eb5613](https://github.com/yedeya-labs/kanon/commit/3eb5613ee908262524890f935d95a1d076cd6a26))

## [0.15.1](https://github.com/yedeya-labs/kanon/compare/v0.15.0...v0.15.1) (2026-10-03)


### Bug Fixes

* **citation:** count a coordinate into an untracked, git-ignored dependency as external on any stack ([#119](https://github.com/yedeya-labs/kanon/issues/119)) ([b448e21](https://github.com/yedeya-labs/kanon/commit/b448e2149b572150a0dde31c825a55bd0dd585a0))
* **release:** skip the root changelog.json for node as well as python in the release-PR guard ([#121](https://github.com/yedeya-labs/kanon/issues/121)) ([d21d622](https://github.com/yedeya-labs/kanon/commit/d21d62214d8ff4914268f69d5708f61f23b803da))

## [0.15.0](https://github.com/yedeya-labs/kanon/compare/v0.14.0...v0.15.0) (2026-10-03)


### Features

* **guards:** run Kanon's guards on a project with no package.json ([#106](https://github.com/yedeya-labs/kanon/issues/106)) ([acca437](https://github.com/yedeya-labs/kanon/commit/acca4371e012cd497ff31c828a37b6456804e283))
* **lanes:** set up Kanon's pinned Node in `kanon-path`, and give every agent step `KANON` ([#113](https://github.com/yedeya-labs/kanon/issues/113)) ([e650162](https://github.com/yedeya-labs/kanon/commit/e6501623d9b5290f2b07da577d39cfb8b129946c))
* **release:** choose the release type by the adopter's language, with `simple` as the default ([#107](https://github.com/yedeya-labs/kanon/issues/107)) ([9c5c3a7](https://github.com/yedeya-labs/kanon/commit/9c5c3a73adcaf573d3be8b205c23a0f42271c3bc))


### Bug Fixes

* **lanes:** refuse a lane whose caller, run from another branch, pins another Kanon version ([#112](https://github.com/yedeya-labs/kanon/issues/112)) ([d0e821a](https://github.com/yedeya-labs/kanon/commit/d0e821a95d3a8dfa927adc554dcc5a4453712613))
* **review:** give one commit one verdict, and answer an explicit request with the verdict after it ([#104](https://github.com/yedeya-labs/kanon/issues/104)) ([e9c95be](https://github.com/yedeya-labs/kanon/commit/e9c95beb8da1aac57f63818f613dfc629a5b758f))
* **review:** judge whoever applied the review label on CI's completion, not the pusher ([#111](https://github.com/yedeya-labs/kanon/issues/111)) ([1208a04](https://github.com/yedeya-labs/kanon/commit/1208a04107166f63cf30c4034673c95cbb48a959))
* **telemetry:** make verify.mjs exercise the table's write deny with a probe role ([#116](https://github.com/yedeya-labs/kanon/issues/116)) ([29de990](https://github.com/yedeya-labs/kanon/commit/29de990b30cb546b1371ab14c61748bc75451573))


### Documentation

* **plans:** record the Owner's decisions on the backfill role, verify mode and concurrency ([#102](https://github.com/yedeya-labs/kanon/issues/102)) ([f1b7757](https://github.com/yedeya-labs/kanon/commit/f1b7757a15e6aa50a737b9ba452de6517b7e6567))

## [0.14.0](https://github.com/yedeya-labs/kanon/compare/v0.13.0...v0.14.0) (2026-10-02)


### Features

* **telemetry:** deploy the hosted store with CloudFormation, and verify it ([#100](https://github.com/yedeya-labs/kanon/issues/100)) ([9bfd1cb](https://github.com/yedeya-labs/kanon/commit/9bfd1cbef22d30f00fc9454b91d029d3e9ee4cca))


### Documentation

* **qa:** add Kanon's own adoption record and record the end of bootstrap ([#98](https://github.com/yedeya-labs/kanon/issues/98)) ([70eccc1](https://github.com/yedeya-labs/kanon/commit/70eccc181ffba5ff03d28ac802036d8bf1109d7e))

## [0.13.0](https://github.com/yedeya-labs/kanon/compare/v0.12.0...v0.13.0) (2026-10-02)


### Features

* **telemetry:** validate a version-2 run row and upload it beside the old one ([#96](https://github.com/yedeya-labs/kanon/issues/96)) ([c6c2190](https://github.com/yedeya-labs/kanon/commit/c6c2190629f7f7bd7711f89df765892a8725fbf2))


### Tests

* **ci:** keep actionlint's unit tests off the network ([#94](https://github.com/yedeya-labs/kanon/issues/94)) ([dee8960](https://github.com/yedeya-labs/kanon/commit/dee896016649edaef9f9cac3bf9947f4d1d52499))

## [0.12.0](https://github.com/yedeya-labs/kanon/compare/v0.11.0...v0.12.0) (2026-10-02)


### Features

* **cli:** create the bucket milestones with `kanon milestones` ([#87](https://github.com/yedeya-labs/kanon/issues/87)) ([9724f50](https://github.com/yedeya-labs/kanon/commit/9724f502ca16f429213a7f052935e73982fa2d71))


### Bug Fixes

* **lanes:** judge the project-setup hook by its outcome only, and run actionlint in CI ([#83](https://github.com/yedeya-labs/kanon/issues/83)) ([a818d31](https://github.com/yedeya-labs/kanon/commit/a818d310c613ccc42dc5936cde03661aacf5467e))
* **lanes:** mint App tokens with `client-id`, not the deprecated `app-id` ([#84](https://github.com/yedeya-labs/kanon/issues/84)) ([796f6e3](https://github.com/yedeya-labs/kanon/commit/796f6e3320bac93c156e94050dfce825d3091a6f))
* **release:** refuse a release PR that changes more than version strings ([#82](https://github.com/yedeya-labs/kanon/issues/82)) ([4b427ce](https://github.com/yedeya-labs/kanon/commit/4b427ce330d6994c0b992c508b3ee92955569fa6))


### Documentation

* **plans:** amend plan 0002 for the work-item row and the new run fields ([#80](https://github.com/yedeya-labs/kanon/issues/80)) ([b927fe9](https://github.com/yedeya-labs/kanon/commit/b927fe90fe1f2afab6668460a465353270d7ff9a))
* **plans:** plan the metrics: cost, efficiency, accuracy and the work-item row ([#76](https://github.com/yedeya-labs/kanon/issues/76)) ([86533be](https://github.com/yedeya-labs/kanon/commit/86533beabc3f7908bc2e9160b63d944635b265a1))

## [0.11.0](https://github.com/yedeya-labs/kanon/compare/v0.10.0...v0.11.0) (2026-10-02)


### Features

* **lanes:** move the lead, lead-split and rebase lanes into Kanon ([#71](https://github.com/yedeya-labs/kanon/issues/71)) ([d744dd9](https://github.com/yedeya-labs/kanon/commit/d744dd9082d873a3cc1a98b652c42e5b28548034))


### Documentation

* **qa:** add Kanon's reviewer playbook and severity rubric ([#74](https://github.com/yedeya-labs/kanon/issues/74)) ([4449b23](https://github.com/yedeya-labs/kanon/commit/4449b238b58a9f2d90fb890bad94b86b979626a0))


### CI

* review Kanon's own pull requests with the released review lane ([#70](https://github.com/yedeya-labs/kanon/issues/70)) ([ef2c35f](https://github.com/yedeya-labs/kanon/commit/ef2c35fe0070d449afa95cc30662dceb6b14ae52))

## [0.10.0](https://github.com/yedeya-labs/kanon/compare/v0.9.1...v0.10.0) (2026-10-02)


### Features

* **lanes:** move the review and verify-acs lanes into Kanon, and restore K-MERGE-17's list from the default branch ([#67](https://github.com/yedeya-labs/kanon/issues/67)) ([18c6bcd](https://github.com/yedeya-labs/kanon/commit/18c6bcdd94a42024b58acd3ca77f6ca5d6b0397f))

## [0.9.1](https://github.com/yedeya-labs/kanon/compare/v0.9.0...v0.9.1) (2026-10-02)


### Bug Fixes

* **library:** name merge-reconcile's called filter job, and drop a stale exemption ([#65](https://github.com/yedeya-labs/kanon/issues/65)) ([2388d69](https://github.com/yedeya-labs/kanon/commit/2388d6927582d45a26cf1aca9e61f628809fcff5))
* read DCO inputs from the default branch, and let the brief guard accept measurement items ([#64](https://github.com/yedeya-labs/kanon/issues/64)) ([717b624](https://github.com/yedeya-labs/kanon/commit/717b6243976c83ad707d7d66d115601082d8d1ce))

## [0.9.0](https://github.com/yedeya-labs/kanon/compare/v0.8.1...v0.9.0) (2026-10-02)


### Features

* **lanes:** gate every lane on membership before it mints a token ([#61](https://github.com/yedeya-labs/kanon/issues/61)) ([64e0a15](https://github.com/yedeya-labs/kanon/commit/64e0a1545ab64dc3f342d2b2a499221ff6e3d8b9))

## [0.8.1](https://github.com/yedeya-labs/kanon/compare/v0.8.0...v0.8.1) (2026-10-02)


### Bug Fixes

* **cli:** make the `kanon apps` pre-check write a secret, and add an `apps-check` workflow ([#59](https://github.com/yedeya-labs/kanon/issues/59)) ([2cad45d](https://github.com/yedeya-labs/kanon/commit/2cad45dc6f1984fc02af8e58e43765801a5fe224))
* **library:** report a skipped cost read in the dispatch sweep (port of RA-2714) ([#60](https://github.com/yedeya-labs/kanon/issues/60)) ([8912e2b](https://github.com/yedeya-labs/kanon/commit/8912e2b1cb6f6c5440f58a12edd02f4fb0344373))


### Documentation

* **readme:** show the CI badge for pushes to main only ([#57](https://github.com/yedeya-labs/kanon/issues/57)) ([2e4328c](https://github.com/yedeya-labs/kanon/commit/2e4328ca0b5b80dd06141762c2aba8d9e7c1889b))

## [0.8.0](https://github.com/yedeya-labs/kanon/compare/v0.7.0...v0.8.0) (2026-10-02)


### Features

* **lanes:** move the pipeline library, kanon-path, and the implement and merge-reconcile lanes into Kanon ([#51](https://github.com/yedeya-labs/kanon/issues/51)) ([ce55a9b](https://github.com/yedeya-labs/kanon/commit/ce55a9ba956dbbe04dde4e3c01317e4cbdf43054))


### CI

* run the checks that judge a Kanon PR from the last release ([#52](https://github.com/yedeya-labs/kanon/issues/52)) ([c197455](https://github.com/yedeya-labs/kanon/commit/c1974552586bd367029477f0b34e203ee4ca6b0d))

## [0.7.0](https://github.com/yedeya-labs/kanon/compare/v0.6.1...v0.7.0) (2026-10-02)


### Features

* **cli:** add `kanon apps`, which creates an adopter's agent Apps from manifests ([#45](https://github.com/yedeya-labs/kanon/issues/45)) ([b4d6560](https://github.com/yedeya-labs/kanon/commit/b4d65601f32a4a9de0aa9371d8249b1e1d7ccebb))
* delegate sign-off for an adopter's own agents, and make security a principle ([#44](https://github.com/yedeya-labs/kanon/issues/44)) ([a0b6cd3](https://github.com/yedeya-labs/kanon/commit/a0b6cd3f9477380cf9fa6c152de89f8ba3858117))

## [0.6.1](https://github.com/yedeya-labs/kanon/compare/v0.6.0...v0.6.1) (2026-10-02)


### Documentation

* **plans:** add fault attribution to the telemetry schema ([#42](https://github.com/yedeya-labs/kanon/issues/42)) ([60e4edf](https://github.com/yedeya-labs/kanon/commit/60e4edf763299c7da673d3415387c0caf870e842))
* record self-hosting and the base-rules rule, plan `kanon apps`, and keep version references current ([#40](https://github.com/yedeya-labs/kanon/issues/40)) ([d4010df](https://github.com/yedeya-labs/kanon/commit/d4010df17661e52efd382024f8f6d24d1f538fa6))

## [0.6.0](https://github.com/yedeya-labs/kanon/compare/v0.5.1...v0.6.0) (2026-10-02)


### Features

* **lanes:** move the shared lane workflow and three lanes into Kanon, with lane-check ([#35](https://github.com/yedeya-labs/kanon/issues/35)) ([ae47159](https://github.com/yedeya-labs/kanon/commit/ae47159196db84d1d9e02062358f513da3a571f0))


### Documentation

* **plans:** plan the hosted telemetry store ([#33](https://github.com/yedeya-labs/kanon/issues/33)) ([ece3275](https://github.com/yedeya-labs/kanon/commit/ece3275eba9c24a1168f436504fa8f6453f975d2))


### CI

* **release:** call the reusable release workflow through `$/` ([#38](https://github.com/yedeya-labs/kanon/issues/38)) ([41cea9b](https://github.com/yedeya-labs/kanon/commit/41cea9b0e194443a90b355f5d0bce60bf1490055))
* require the agent lanes smoke check ([#37](https://github.com/yedeya-labs/kanon/issues/37)) ([b40e2d5](https://github.com/yedeya-labs/kanon/commit/b40e2d5882ad6cf5196e9588e0ddcb1ee0ad3ebb))

## [0.5.1](https://github.com/yedeya-labs/kanon/compare/v0.5.0...v0.5.1) (2026-10-02)


### CI

* require the agent blocks smoke check ([#30](https://github.com/yedeya-labs/kanon/issues/30)) ([4a063e0](https://github.com/yedeya-labs/kanon/commit/4a063e0a880a0d63c5b3e92f733fc074dcca82ba))

## [0.5.0](https://github.com/yedeya-labs/kanon/compare/v0.4.4...v0.5.0) (2026-10-02)


### Features

* **actions:** move the agent-lane blocks into Kanon ([#26](https://github.com/yedeya-labs/kanon/issues/26)) ([d5a4e5e](https://github.com/yedeya-labs/kanon/commit/d5a4e5e2a36f7bdfd836e42ae6f56d592fcadff4))

## [0.4.4](https://github.com/yedeya-labs/kanon/compare/v0.4.3...v0.4.4) (2026-10-01)


### Documentation

* **plans:** plan the move of the agent lanes into Kanon ([#13](https://github.com/yedeya-labs/kanon/issues/13)) ([81214fb](https://github.com/yedeya-labs/kanon/commit/81214fb23e421d153be18a69e85ed8a443fd1cb1))

## [0.4.3](https://github.com/yedeya-labs/kanon/compare/v0.4.2...v0.4.3) (2026-09-30)


### Documentation

* **release:** confirm release PRs merge through the admin bypass with the queue on ([#11](https://github.com/yedeya-labs/kanon/issues/11)) ([27762cd](https://github.com/yedeya-labs/kanon/commit/27762cd275c1a878f199969e6723e68f5e4f9882))

## [0.4.2](https://github.com/yedeya-labs/kanon/compare/v0.4.1...v0.4.2) (2026-09-30)


### Tests

* fail ordering assertions when the earlier step is missing ([#8](https://github.com/yedeya-labs/kanon/issues/8)) ([05c3aec](https://github.com/yedeya-labs/kanon/commit/05c3aec8d3aab310c1a3b22e529e85190f2f9920))


### CI

* run every required check on merge_group for the merge queue ([#9](https://github.com/yedeya-labs/kanon/issues/9)) ([bd115f3](https://github.com/yedeya-labs/kanon/commit/bd115f34e0b3453d37f246110cac46f23cf6c0a4))

## [0.4.1](https://github.com/yedeya-labs/kanon/compare/v0.4.0...v0.4.1) (2026-09-30)


### Documentation

* give Kanon a public front page and contribution templates ([#6](https://github.com/yedeya-labs/kanon/issues/6)) ([6320c5d](https://github.com/yedeya-labs/kanon/commit/6320c5d814aa4a16b1eab70f18151d6a51490393))

## [0.4.0](https://github.com/yedeya-labs/kanon/compare/v0.3.0...v0.4.0) (2026-09-30)


### Features

* **actions:** check the DCO sign-off on every pull request commit ([#1](https://github.com/yedeya-labs/kanon/issues/1)) ([9d0b4df](https://github.com/yedeya-labs/kanon/commit/9d0b4dfeabc9f5609aa1065615a3bd313e641e36))


### Documentation

* Kanon is public; drop the private-repository setup steps ([#3](https://github.com/yedeya-labs/kanon/issues/3)) ([30a6291](https://github.com/yedeya-labs/kanon/commit/30a62912b8d32fa7a6fffbf68b0c69476f8e02ee))

## [0.3.0](https://github.com/yedeya-labs/kanon/releases/tag/v0.3.0) (2026-09-30)

The first public release of Kanon, under the Apache-2.0 licence.

It contains the rulebook (ten chapters plus adoption and repository layout), the architecture decisions, the PR-title check (`actions/pr-title`) and the reusable release workflow (`.github/workflows/release.yml`). Earlier versions (0.1.0 to 0.2.0) were private and are not published.
