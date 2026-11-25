# SpotSlop release plan

Updated October 23, 2026. The next milestone is a stable web release and a small Android beta, with enough reviewed photos for several weeks of daily puzzles.

## Completed in the October 23 maintenance pass

- Updated the local dependency lockfile to patched versions. Full npm audit: zero reported vulnerabilities.
- Local verification: 179 tests, TypeScript/production build, ESLint, and isolated production smoke checks passed.
- Built the Android debug beta against `https://spotslop.art`. Four unit tests passed; lint reports zero errors and four advisory warnings.
- Checked the mini PC: application healthy; October 23 backup and monitoring services succeeded. Public origin and specific IPv4 proxy trust are configured.

Deployment evidence and rollback details are in `deploy/MINI-PC.md`. Historical implementation notes are in `RELEASE_VERIFICATION.md`.

The dependency-only security release was deployed and verified on October 23, with isolated smoke coverage, a persistent-state snapshot, and rollback retained.

## Next work that can proceed without the owner

1. **Review a daily reserve.** Aim for 150 distinct approved original photos (about 30 days), balanced across subjects and visible difficulty. Inspect both images before approving or writing observations. Verify photo provenance where possible; exclude uncertain originals. Generation tier alone is not a difficulty rating. Preserve already-published daily snapshots. Use the existing admin content-review and health report; transfer only explicitly included additions through the existing private sync workflow.
2. **Test the complete mobile loop.** On an isolated origin, verify five answers, zoom, comparisons, results, reload/resume, share cancellation/copy fallback, and a friend rematch. Include narrow screens, slow/failed image requests, and keyboard focus. Keep production daily attempts out of automated tests.
3. **Prepare a reproducible source release.** Review the existing modified and untracked files, exclude unrelated downloads, retain the full dataset outside Git, then commit and tag the reviewed application. The current production source predates some local features; do not replace it with the entire working tree as part of maintenance.
4. **Add minimal product measurement.** Define daily starts/completions, share-button usage, and repeat visits before implementation. Avoid storing photos, answers, private attempt tokens, or network addresses in analytics. Distinguish clicking Share from confirmed delivery. Use measurements to choose improvements.
5. **Prepare Android distribution.** Retain `com.spotslop.daily` unless a different namespace is chosen before first store release. Create release automation, review the app's data handling, and prepare store assets and a privacy notice. The current debug APK is for private testing and is not a signed store release.

## Owner or external participation needed later

- Physical iPhone/Android acceptance and feedback from 10–20 first-time players.
- Ownership/access for app-store publication and a decision about the release signing identity.
- Choosing an offsite backup destination; current operations notes describe backups on separate devices but no geographically separate copy.

## Exit criteria for the beta milestone

- Full local verification and dependency audit pass; deployed version and rollback are recorded.
- Photo reserve meets the review target, with useful pair-specific explanations and uncertain sources held out.
- Physical-phone testers can finish, resume, and share a daily without assistance.
- Basic completion and return-use measurements are available, or equivalent structured feedback is collected.
- Android beta connects to production HTTPS, preserves progress after relaunch, and has clear installation/version instructions.

No iOS implementation is currently present. Use the mobile website for iPhone testing while validating demand for a native iOS app.
