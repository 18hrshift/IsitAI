# Release verification

## November 24, 2026 mobile gameplay check

A follow-up on the dated puzzle found that the fixed answer bar covered 11 pixels of the photo at 320 × 568 and 51 pixels at 320 × 480. Answer buttons now follow the photo in portrait and sit beside it in short landscape viewports. After rebuilding, the photo and answer bar had zero intersection at 320 × 480, 320 × 568, 375 × 667, 390 × 844, 568 × 320, and 844 × 390. Both button centers received the initial hit test and all five rounds completed with touch input at every size. This confirms the overlap fix. The cause of the earlier intermittent intercepted tap was not independently established.

Ran the production build on an isolated localhost origin with the bundled demo photos and separate player and friend browser profiles. Chrome touch emulation used 320 × 568 and 390 × 844 viewports.

- Played the homepage sample and all five daily rounds, opened the image inspector, retried a deliberately failed photo request, reloaded during a reveal, and compared the two guided crops.
- Fixed Escape in the before/after viewer when the slider has keyboard focus. Verified that the arrow key still moves the slider and Escape returns to the reveal.
- Tested blocked clipboard access, opened the dated fallback link in a second browser profile, finished the same puzzle, and checked the score comparison. Also played a separate friend invitation, simulated native-share cancellation, and started a fresh rematch.
- Checked for horizontal overflow on the homepage, sample reveal, daily photo, daily reveal, and results at both sizes. One 320px run reported an intercepted tap on the dated puzzle. Subsequent runs passed, including a hit test at the answer button's center. Physical-phone coverage remains open.

## October 23, 2026 maintenance verification

- Updated the current local lockfile with compatible security fixes, including
  `proxy-addr` 2.0.8, Vite 6.4.5, Vitest 5.0.5, concurrently 9.2.5,
  shell-quote 1.12.0, and source-map-js 1.2.2. Full `npm audit` reports zero
  vulnerabilities. The earlier audit results below are historical.
- Repeated `npm test` (179 tests across 35 files), `npm run build`,
  `npm run lint`, and `npm run smoke`: all passed with the updated lockfile.
- Built the Android debug APK with `-PgameServerUrl=https://spotslop.art`;
  four unit tests passed and lint reported zero errors/four advisory warnings.
  Checked the generated API origin. No physical device or store release was tested.
- Confirmed the live HTTPS homepage, daily summary, image delivery and public
  admin denial. The mini PC application was healthy; the latest backup and
  monitoring services succeeded. Deployment notes and release plan now distinguish
  the deployed application from newer, uncommitted local features.

- Deployed dependency-only image `isitai:security-20261023` at 21:55 UTC after its own build and isolated production smoke suite passed. Full audit inside the running container reports zero vulnerabilities. Snapshot taken of 2,590 JSON state files; 2,541 dataset pairs and published daily photo bytes preserved. Prior image/configuration retained for rollback. See `deploy/MINI-PC.md`.

## Historical September verification

Automated verification updated September 28, 2026 (America/New_York). Browser, clean-install, and dependency-audit checks below were completed September 27; they were not repeated in this continuation. Dependencies are unchanged since that audit.

## Implemented in this continuation

- Added native sharing for friend invitations, prepared result replies, and public scorecards, with explicit copy/selectable-text fallbacks. Native sharing runs directly from a button click, guards duplicate clicks, treats cancellation separately, and never claims delivery to a recipient. No share dialog was opened or message sent during verification.
- Added branded invitation previews, server-rendered Open Graph result metadata, wide result PNGs, and square downloadable scorecards. Only already-public scores/correctness flags enter the renderer; it never loads gameplay photos. Preview GETs do not create attempts or publish results. Tests cover private-token rejection, expiry after image caching, unavailable/unfinished challenges, spoofed Host headers, metadata escaping, PNG sizes, download errors, and object URL cleanup. Production smoke checks cover metadata, images/downloads, and recovery after restart.
- Link-preview images require the documented `PUBLIC_SITE_URL` deployment setting. No real deployment setting was changed. The Docker image now includes DejaVu fonts for PNG text; Docker runtime remains unverified. Existing Sharp is reused; no dependencies changed. PNG generation succeeded locally despite warnings that the restricted environment cannot write the user font cache.
- Visually inspected generated invitation, wide result, and square download PNGs in `.verification/share-*.png`. Their text, scores, marks, spacing, and margins are readable. This is image-artifact verification, not browser or social-platform QA; the earlier browser permission denial remains in effect. Physical-device share sheets and messaging-service previews have not been exercised.
- Added **Send my result back** for completed friend attempts. Players explicitly create a shareable scorecard and copy a reply; public scorecards show both scores, correctness squares, shared misses, and original-challenge/rematch links. Photos, real/AI labels, guesses, and private attempt tokens are omitted. The UI explains what link recipients can see and offers selectable reply text when clipboard access fails.
- Result publication is completed-guest-only, idempotent, serialized, and atomic. A separate public token cannot access private answer or review routes. Result links persist and expire with their parent challenge. Service/component tests cover privacy, partial attempts, retry, failed persistence, expiry, refresh recovery, shared misses, and copying; smoke checks confirm public-token isolation and persistence after restart. No invitation or reply was sent to anyone. Visual browser verification remains unavailable after the earlier preview permission denial.
- Added friend challenges from a completed Daily Five or a fresh five-photo host run, with copyable invitations, photo-by-photo answer review, gated challenger results, final score comparison, and fresh rematches. Public invitations contain no private attempt token or answer key. Clipboard failure retains selectable share text. No messages are sent automatically.
- Challenge snapshots and anonymous answers persist on the existing dataset volume for seven days, with atomic serialized writes, retry deduplication, active-challenge/participant limits, and expiry cleanup on creation. Tests cover identical snapshots, hidden results and review images, skipped/duplicate answers, invalid paths, incomplete hosts, daily imports, disk failures, expiry, restart recovery, client review sequencing, retry, and clipboard fallback. The smoke test verifies identical host/guest image bytes and persisted comparisons across a process restart.
- Sharing uses the current site origin; remote friends need a reachable deployment. No live deployment or social-platform/browser visual verification was performed. Earlier preview access was denied, and automated tests used isolated temporary challenge data.
- Added authenticated dataset-health reporting inside Content review. Reports distinguish pair counts from distinct original photos, include missing/placeholder/editorial blockers, show difficulty and board-size coverage, and count playable pairs lacking review or notes. Subject actions open matching review queues with category and eligibility filters. Counts use gameplay eligibility and describe overlapping metrics and startup-based file availability.
- Added pure aggregation, live pool integration, component, and authenticated smoke coverage for report counts, duplicate sources, blockers, review queue totals, filters, refresh failures, and navigation. New admin layout remains unverified in a browser after the earlier preview permission denial. No live dataset content was changed by the checks.
- Added subject-focused practice across all six modes and Endless. Setup shows eligible distinct-source counts, disables subjects too small for the selected board, explains small-collection repetition and within-subject difficulty fallback, and offers retry when counts are unavailable. Server validation enforces subject boundaries and distinct-source capacity. Replay, recovery settings, and history retain the subject; history groups subject-specific trends separately from existing all-subject records.
- Added subject selection, availability, source deduplication, invalid input, insufficient capacity, fallback, setup controls, finish-flow propagation, and history compatibility coverage. The production smoke check exercises the counts endpoint and a focused round. The new layout remains unverified in a browser after the earlier preview permission denial.
- Added browser-local practice history at `/history`, linked from home and results. All six modes save answered runs on Finish; automatic completion saves too. Records contain score summaries and replay settings, retain the latest 100 runs, and omit photos and comparison notes. Duplicate finish handling does not duplicate records. Empty and abandoned runs are not recorded.
- Added matching-settings trends with round-weighted accuracy, replay, per-run deletion, and confirmed clearing without affecting daily data. Tests cover manual/automatic finish flows under StrictMode, bounded storage, malformed records, unsafe replay links, denied storage, failed deletion, grouping, weighted calculations, and clear/cancel behavior. The production build and lint passed. New browser layout verification remains unavailable after the earlier preview permission denial; server smoke checks were last run for the preceding content-review change.
- Added an authenticated content-review workspace with paginated manifest browsing, unreviewed/status and missing-note filters, synchronized zoom and image-position controls, review decisions, difficulty overrides, comparison notes, and internal reasons. Drafts survive failed saves; stale revisions return a conflict instead of overwriting another edit.
- Editorial changes persist atomically in the dataset volume's `editorial-reviews.json`, separately from the manifest and built-in defaults. They affect new practice selection and future daily snapshots. Pending/excluded pairs are held out, existing source-wide holds remain enforced, and published daily snapshots stay unchanged. Tests cover restart persistence, clearing overrides, corruption, concurrent saves, failed writes, selection, frozen notes, and editor behavior. Smoke checks exercise authenticated edits, rejection paths, and a server restart.
- The new admin layout has not been visually verified: local browser preview access was denied earlier in this session. No live dataset review decisions were changed; mutation checks used isolated temporary fixtures.
- Added missed-photo review to results across all six practice modes. The server reveals mistaken decisions and paired comparison images only after a round completes, with existing editorial notes and photo credits where available. Results allow image inspection and navigation among the latest 40 misses. Retries do not duplicate or reorder the recap; starting a new run clears it. Minesweeper records only the detonated photo. Recaps use browser navigation state, not persistent practice history.
- Added server, shared-hook, results-component, and smoke coverage for review secrecy, correct attribution of mistakes, notes, image delivery after advancing rounds, bounded retention, retry deduplication, restart reset, inspection, and replay. Chrome preview access was denied by the browser permission check, so the new review layout has not been visually verified this session.
- Practice results give unanswered runs a neutral message instead of a failing grade. Results headings receive keyboard focus, replay preserves settings, action buttons wrap at narrow widths, and grade animation respects reduced-motion preferences. Component tests cover empty runs, answered runs with zero correct answers, and direct results-page visits. The new responsive CSS has not received a browser layout check.
- Daily Five photo loads time out after 15 seconds with a retry action, preventing indefinitely disabled answer buttons on stalled connections. Tests cover retry, late events from abandoned requests, immediate errors, and cleanup when leaving the page. No answer is submitted by retrying.
- Expired practice sessions and completed runs offer **Start new run** with the same settings, while preserving the displayed score for **Finish** until the player restarts. Regression tests cover expiry during answer submission and next-round loading, including duplicate restart clicks. A process-restart smoke check verifies the server's recoverable expiry response.
- Static startup supplements incomplete datasets when Daily Five cannot select five eligible, distinct sources. Demo repairs preserve existing records and avoid duplicate entries. Empty files and directories are rejected as images.
- `TRUSTED_PROXY_CIDRS` allows explicit reverse-proxy IP addresses and ranges for per-client rate limits. Default behavior ignores forwarding headers. Tests exercise spoofed headers, untrusted peers, trusted proxy chains, and invalid configuration. Actual deployment proxy ranges remain unconfigured.

## Earlier implementation retained

- All six practice modes now use server-owned rounds, opaque image IDs, and server scoring. Unanswered responses omit answer labels and original filenames. Minesweeper moves, flood reveals, and adjacency counts are server-owned. Duplicate answers score once; duplicate next-round requests reuse the same board; foreign and stale round IDs are rejected.
- Shared practice state replaces duplicated answer/submission logic. Network failures preserve the board and allow retry. Requests time out; image loading failures and stalls offer recovery. Review remains explicit. Best streak is tracked, and replay starts a new session with the same settings.
- Admin APIs require a configured token of at least 32 characters. The admin page has an unlock/lock flow and keeps its token in memory. Invalid inputs and target-save failures return useful errors. Static mode cannot start generation.
- External images are restricted to known HTTPS photo CDN hosts. Redirect destinations, MIME types, timeouts, and byte limits are enforced. Local image routes cannot expose JSON metadata. Public answer-key and client-reported scoring endpoints were removed. API writes and payload sizes are bounded.
- Fresh installs include 12 real/generated demo pairs, with credits and existing comparison notes. A checkout with a manifest but missing ignored image files can start successfully. Existing manifest records are retained. Missing, placeholder, and editorially excluded pairs are omitted from practice.
- Dataset and target writes are atomic. Lower generation targets no longer cause cache eviction that could truncate the saved manifest. Failed target saves do not change the displayed target.
- Fly configuration puts daily attempts and snapshots on the existing persistent volume. Docker uses Node 22, excludes local data/secrets/archives, and includes the small starter dataset.
- Updated vulnerable packages, matched Express type definitions to the server version, and removed unused CORS dependencies. Added an isolated production smoke command and GitHub Actions checks.
- Browsers that deny local storage retain one daily identity during client-side navigation in the same page session.

## Checks completed

| Check | Result |
| --- | --- |
| Clean `npm ci` | Passed on Windows, Node 22.23.2 |
| `npm run lint` | Passed |
| `npm test` | 170 tests passed across 32 files |
| `npm run build` | TypeScript and production Vite build passed |
| `npm run smoke` | All six practice modes, actual image delivery, missed-photo comparison images after advancing, answer secrecy, scoring, retry, next-round behavior, API restrictions, fresh-checkout startup, daily persistence, and recoverable practice expiry across a process restart passed |
| `npm audit` | Zero reported vulnerabilities, including development dependencies |
| Chrome browser | Completed Daily Five and reloaded results; checked inspection, practice submission, next round, finish/replay, Grid Hunt reset, Puzzle inspection/marking/review, and Minesweeper clearing/flood reveal |
| Responsive views | Inspected 320, 390, and 430px phone-width layouts and 1440px desktop layout; checked document bounds for horizontal overflow |

Daily browser verification used port 3107 and a separate `.verification/daily` directory. It did not consume the ordinary application's daily attempt. The smoke command uses its own temporary directory and server, then removes only that temporary data. No generation jobs were started. Existing dataset changes and unrelated downloads were retained.

## Limits and deployment status

- No live deployment was made. Docker build/runtime validation could not run because the local Docker engine was not running. The production Node server was exercised directly, including a restart and a fresh dataset bootstrap.
- Phone-width Chrome checks do not establish behavior on physical iPhone Safari or Android Chrome. Actual touch/pinch, mobile browser chrome, and device safe areas remain device-testing work.
- Persistence supports one server process. Multiple instances require transactional shared storage. Practice sessions are deliberately temporary (six idle hours, at most 1,000 concurrent sessions and 1,000 rounds per session); daily records persist.
- API write limits ignore forwarding headers unless `TRUSTED_PROXY_CIDRS` explicitly trusts the connecting proxy. A shared reverse proxy shares the limit with default settings; configure and verify the actual infrastructure before public traffic. No live proxy configuration was changed or tested.
- The small offline set repeats. Its original photo metadata and assistant comparison notes are retained, but photographic provenance and difficulty have not been independently certified. The full dataset still contains unreviewed fallback content.
- Existing deployments must move prior daily files to the configured persistent directory before replacement if those files were stored on ephemeral disk. The smoke test verifies new persistent deployments, not an uninspected live migration.

See README.md for run commands, environment variables, and deployment paths. The earlier UX audit is preserved as a historical record.
