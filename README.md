# AI or Not?

A forensic image analysis game where you guess which images are AI-generated vs real photos.

Current priorities and beta exit criteria: [release plan](RELEASE_PLAN.md).

## Setup

### Android app

The native Android daily-puzzle app lives in [`android/`](android/README.md).
It uses this server for the same Daily Five challenge, with photo comparisons,
saved progress, local streaks, and native score sharing. See the Android README
for emulator/phone setup, APK builds, and release configuration.

Requires Node.js 22.12 or newer. To play locally without API keys or an image-generation service:

```bash
npm ci
npm run build
npm run demo
```

Open `http://localhost:3001`. `npm run demo` serves the production client and uses static mode. It does not start image generation.

Static mode uses the existing dataset when it contains enough eligible, distinct source photos for Daily Five. A fresh checkout, empty deployment volume, or incomplete dataset receives 12 bundled, previously reviewed photo/AI pairs (about 1.9 MB). Existing manifest records are preserved, including records whose ignored image files are absent. Missing demo files are repaired without duplicating their manifest entries. Empty files and directories do not count as available images. These are actual generated comparisons, replacing the old mislabeled photo placeholders. This small starter set repeats; use the full dataset for content variety.

For development, copy `.env.example` to `.env` and set `USE_STATIC_FALLBACK=true`, or configure your image providers. Generation runs only when started through the authenticated admin page.

## Development

```bash
npm run dev          # Starts client (Vite, port 5173) and server (port 3001) concurrently
npm test             # Server, security, persistence, and client regression tests
npm run smoke        # Fresh-install production API flows and restart persistence (build first)
npm run lint         # ESLint
npm run format       # Prettier
```

## Game Modes

### Controls

Start with **Daily Five**, or expand **Practice & other games** to play Single Guess or choose another mode.
Click or tap any image to inspect it. Inspection never submits an answer. Use the
plain-language buttons to answer, mark AI, or clear a real photo; the same actions
are available inside the enlarged image view on desktop and mobile.

- Use visible Previous / Next image and zoom buttons, or pinch and drag on touch.
- Tab and Enter/Space operate ordinary buttons. Escape closes inspection; arrow
  keys browse images inside inspection. No letter shortcuts need to be learned.
- Review stays open until **Next round**. **Finish** shows your run summary;
  **Play again** starts a fresh run with the same settings.
- Practice results let you revisit the latest 40 missed photos from the run, inspect the real/generated pair, and read existing comparison notes where available. Grid modes include incorrectly marked and overlooked photos; Minesweeper includes the photo that triggered a mine. Review does not change your score. This recap travels with the results page in browser navigation state; it is not a persistent practice-history account.

Gameplay includes submission guards, loading/submission recovery, accessible inspection focus, and regression coverage for round resets and action targets. Daily and practice scoring are server-owned. Unanswered rounds contain opaque image IDs and no answer labels; retries return the recorded outcome. Minesweeper reveals and adjacency counts are also computed on the server.

Practice sessions expire after six idle hours, with a maximum of 1,000 concurrent sessions and 1,000 rounds per run. Practice sessions reset on server restart; daily results persist on disk. If a run expires or reaches its limit, choose **Finish** to see the score already displayed, or **Start new run** to restart with the same settings. Anonymous play is not an account-based, cheat-proof competition system.

### Friend challenges

Choose **Challenge a friend** on home to play a fresh five-photo challenge, then copy its invitation. Practice results also link to this short format; they do not convert a prior multi-board run. Completed Daily Five results offer **Challenge a friend to these five**, which copies that exact frozen daily and your server-recorded answers without consuming another daily attempt.

Recipients play the same photos in the same order. Each answer gets an explicit comparison/review, and the challenger's per-photo results remain hidden until all five are answered. The finish screen compares both players photo by photo and offers a fresh rematch. Invitations contain a public challenge link, not private attempt credentials or answers. Clipboard failure leaves selectable invitation text. Sending the invitation is up to the player; the app does not send messages.

After finishing, a recipient can choose **Send my result back** to create a public scorecard link, then copy the reply to their challenger. The card shows both scores, five correctness squares per player, and shared misses, with links to the original challenge and a fresh rematch. Anyone holding this result link can view those scores and correctness results; it contains no photos, real/AI labels, guesses, or private attempt token. Result links are created only on request, reuse the same public ID on retry, persist across restarts, and expire with the original challenge. They grant no access to private image review or answer submission.

Invitations, prepared result replies, and public result pages offer **Share** when the browser supports native sharing. The player chooses the destination in their device's sharing menu. Copy buttons and selectable text remain available; canceling native sharing does not copy or send anything. Preparing a result link and opening its share menu are separate button actions so slow network requests do not consume the browser's required user gesture.

Published results also offer **Download result image**: a square 1080×1080 PNG with both scores and five correctness marks per player. A separate 1200×630 version supplies the result link preview. Neither image includes gameplay photos, guesses, answer labels, or private credentials. Downloads validate the response and offer retry on errors. Saved images and previews retained by messaging services can outlive the original link.

For branded messaging-app previews, set `PUBLIC_SITE_URL` to the deployed origin, such as `https://your-game.example`, then build and run the production server. It must contain no path, credentials, query, or fragment. The server puts Open Graph metadata directly in the initial HTML; crawlers do not need JavaScript or a player identity. Invitations use a generic “Can you beat my score?” image, while explicitly published results show server-recorded scores. Preview visits never create attempts or publish results. Every result-image request checks link validity and expiry, even when its render is cached. Absolute URLs come only from the configured origin, never request Host/forwarding headers. Without this setting, play, copying, native sharing where supported, and PNG downloads still work, but image-preview metadata is omitted. Vite development pages do not provide these production metadata tags. Messaging apps control their preview display and caching.

Links expire seven days after creation. Challenge snapshots, notes, and anonymous attempts persist in `server/data/dataset/challenges/` on the dataset volume and survive a single-server restart. Back up this directory with the dataset. Creation and answer retries are idempotent. The service permits up to 1,000 active challenges and 500 browser identities per challenge; expired challenge files are removed when a new challenge is created. Browser identity is shared with Daily Five, but challenge answers do not affect daily streaks or practice history. Clearing browser storage can create a new identity; these are friendly comparisons rather than verified rankings.

Invitations use the current site's origin. Localhost links only work on the same computer; share from a publicly reachable deployment for remote friends. No deployment is performed automatically.

### Focused practice

Practice setup includes a **Practice subject** selector with counts of eligible, distinct source photos. Missing images, placeholders, and editorial holds are excluded from those counts. A focused board requires enough distinct sources for its mode and size; Same Scene needs one source pair. Smaller collections can repeat across rounds. If the chosen difficulty cannot fill a board, selection broadens to other difficulty levels within that subject and setup explains the fallback. It never substitutes another subject. All-subject play retains the existing small-dataset fallback behavior. Subject availability is rechecked when building the board, and setup offers a retry if counts fail to load.

### Practice history

Open **Your practice history** from home, or **Practice history** from results. Finishing a run with at least one answered round saves its score, date, mode, selected difficulty, board size, and run type in this browser. Automatic ten-round finishes are saved too. Empty runs and abandoned runs are not saved. Repeated finish handling does not duplicate a run.

History retains the latest 100 runs, with no photos or comparison notes and no server upload. **Practice again** restores a run's settings, including its subject. Trends group identical settings and subjects and show round-weighted accuracy for the latest five runs; after ten matching runs, they compare against the preceding five. Older records without a subject remain in the all-subject group. Grid-mode accuracy counts perfect boards, not individual photos. Difficulty reflects the selected setting; small datasets may repeat photos or fall back to another tier.

Delete individual runs or clear all practice history with the on-page confirmation. Daily Five records and theme preferences are unaffected. Clearing browser data also removes practice history. If storage is denied or full, results still work and report that the run could not be saved. This is lightweight local history, not account sync or durable backup; simultaneous writes from different tabs are best-effort.

### Available modes

- **Single Guess** — One image. Decide: real or AI?
- **Side by Side** — Two images. Pick the fake.
- **Grid Hunt** — Grid of six images. Tag every AI image. Scored on precision and recall.
- **Mixed Pair** — Compare two unrelated photos and pick the AI image.
- **AI Puzzle** — Use row and column counts to mark the AI photos.
- **Minesweeper** — Inspect photos, clear real ones, and avoid AI mines.
- **Endless** — Keep playing Single Guess until you choose Finish.

## Environment Variables

| Variable | Required | Default | Description |
|---|---|---|---|
| `AI_IMAGE_PROVIDER` | No | `huggingface` | Which AI to use (`comfyui`, `huggingface`, `replicate`, or `static`) |
| `REAL_IMAGE_PROVIDER` | No | `pixabay` | Which source for real photos (`pixabay` or `static`) |
| `PIXABAY_API_KEY` | Yes* | — | Pixabay API key (*unless REAL=static) |
| `HF_TOKEN` | Yes* | — | Hugging Face token (*unless AI=static/replicate) |
| `REPLICATE_API_KEY` | Yes* | — | Replicate token (*unless AI=static/huggingface) |
| `PORT` | No | `3001` | Server port |
| `PUBLIC_SITE_URL` | For link previews | unset | Public HTTP(S) site origin, normally HTTPS in deployment; no path, query, fragment, or credentials |
| `IMAGE_POOL_SIZE` | No | `20` | Number of image pairs to pre-fetch |
| `USE_STATIC_FALLBACK` | No | `false` | Sets both providers to `static` |
| `ADMIN_TOKEN` | For admin | disabled | At least 32 characters; required for every admin API route |
| `DAILY_DATA_DIR` | No | `server/data/daily` | Persistent daily snapshots and attempts |
| `TRUSTED_PROXY_CIDRS` | No | unset | Comma-separated IP addresses or CIDR ranges of trusted reverse proxies; forwarding headers are ignored by default |

## How to Add a New Image Provider

The game uses a provider interface for image sourcing. To add a new AI image generator (e.g., Replicate, fal.ai):

1. Create `/server/providers/yourProvider.ts`
2. Implement the `PairProvider` interface from `/server/providers/imageProvider.ts`
3. Add any new env vars to `envValidator.ts`
4. Update `index.ts` to instantiate your provider based on an env flag
5. No game logic or UI changes needed

## Architecture

```
/shared          — Types shared between client and server
/client          — React + Vite frontend
/server
  /providers     — Image source abstractions (Pixabay, static, Replicate AI)
  /services      — Image pool, pair building, caching
  /routes        — Express API routes
  /lib           — Pure scoring engine, env validation
```

## Scoring

### Daily Five

The player interface uses a restrained photography layout: off-white backgrounds, charcoal type, a muted rust accent, straight image pairs, and plain instructions. An optional dark theme is available on home and daily screens. The home page has an interactive example pair, a primary daily entry, and expandable practice options. Daily play and results share the same visual system, including a compact photo layout for short phone screens. Theme preference is applied on direct page loads.

The daily entry reads the server's attempt state, including unfinished runs, rather than inferring completion from browser history. Local history is reconciled when a server run is unfinished. Browser identity uses cryptographic random bytes and works on HTTP LAN previews as well as HTTPS. Run manual answer-submission tests on an isolated preview origin: completing a run in the user's browser consumes their daily attempt.

The example images in `client/public/images/` are optimized WebP copies of the existing `easy/landscape/ela0001` dataset pair (about 85 KB combined). The real photo is credited to MonicaVolpin on Pixabay on the home page. They are a fixed practice example, independent of today's challenge.

The home page now opens a shared five-photo daily challenge at `/daily`. Players inspect each image, choose **Real photo** or **AI-generated**, and compare both images after answering. Results include a spoiler-free text share, browser-local completion streak, and unlimited practice afterward. There is no timer or sign-up.

- A new challenge starts at **midnight UTC**. Runs already open can finish the previous day's photos.
- Selection uses available generated pairs with a two-easy, two-medium, one-hard ramp (falling back when a tier is unavailable). Reviewed difficulty overrides replace generation-setting labels where available. Missing files, placeholder AI pairs, and editorial exclusions are omitted.
- The selector prefers source photos not used in the previous seven stored daily challenges, then different subjects, then visually inspected pairs. Source IDs prevent duplicate originals appearing as different generated variants within a daily. The seven-day avoidance is a preference, so small datasets remain playable. Every new daily includes both real and AI images, with no fixed ratio.
- `server/content/dailyReviews.ts` contains the first 20 visually inspected pairs: 12 included and 8 excluded from future selection. Thirteen pairs (including an existing daily pair held from future use) have specific comparison notes. This is an initial assistant-reviewed set, not verification of photographic provenance or a fully reviewed dataset. Unreviewed fallback pairs keep the general comparison guidance.
- New snapshots freeze comparison notes alongside the photos. Earlier snapshots can receive notes without changing their photos, answers, or scores. Notes are sent only after an answer. Results let players revisit the photos and notes; clipboard sharing still contains only score squares.
- Each day's snapshot and first answers persist in `server/data/daily/`. Keep this directory and `server/data/dataset/` on persistent storage when deploying. Snapshots stay unchanged if the dataset grows.
- Daily scoring happens on the server; duplicate requests return the first recorded answer. Unanswered daily responses do not include the answer key or original image filenames.
- Browser storage holds an anonymous player ID and local history. Clearing it or using another browser starts a separate identity; this is not account-based competition or cheat-proof ranking.
- Persistence currently supports one server process. Use shared transactional storage before running multiple server instances. The practice and admin issues in the historical UX audit have been addressed; see the release verification notes.

Verification: `npm test`, `npm run build`, and `npm run lint`. Daily tests cover deterministic selection, immutable snapshots, restart recovery, concurrent answer retries, invalid requests, UTC rollover, browser stats, and client submission/review behavior.

| Mode | Correct | Wrong | Notes |
|---|---|---|---|
| Single Guess | +100 | -25 | Streak multiplier: 1x / 1.5x / 2x / 3x |
| Side by Side | +150 | -50 | Streak multiplier applies |
| Grid Hunt | +50/correct | -30/false positive | +200 perfect bonus |

## Admin and server boundaries

Visit `/admin` and enter the configured `ADMIN_TOKEN`. The token remains in memory for that visit and is sent as a Bearer header. The API is disabled when the token is missing or shorter than 32 characters. Use HTTPS outside local previews. Static mode can browse/status-check the collection but cannot start generation.

The **Content review** section lists manifest pairs in pages of 24, including the bundled demo. Filter by review status or missing comparison notes, then open a pair. Shared zoom and horizontal/vertical controls move both images together. Set a review decision, optionally override the playing difficulty, and add a title and up to eight comparison observations. An internal reason is kept out of player-facing notes.

Choose **Check dataset health** inside Content review for a report of playable pairs, distinct original photos, unavailable images, placeholders, editorial holds, and playable pairs still needing review or notes. Expand a subject to see difficulty coverage and the additional distinct sources needed for Grid Hunt and 4×4, 5×5, or 6×6 boards. Difficulty totals can overlap when variants of one original have different ratings; unavailable and placeholder counts can also overlap. The report uses gameplay eligibility, not raw manifest totals, to assess board coverage.

Use **Review [subject] pairs** or **Add [subject] notes** to open the matching playable review queue. Subject and eligibility filters are also available directly in the collection. Check the report again after saving reviews. Image availability reflects startup and in-app generation; restart after changing dataset image files externally. Reporting is read-only and does not approve pairs, start generation, or alter daily challenges.

**Approved** pairs are eligible; **Excluded** and **Needs review** pairs are held out of new practice boards and future daily selections. Unreviewed pairs remain eligible as fallback content. Existing source-wide exclusions, missing-image checks, and placeholder checks still apply. Existing daily snapshots and completed practice recaps retain their original notes. Select “Original” to clear a difficulty override.

Edits are written atomically to `server/data/dataset/editorial-reviews.json`, alongside the dataset on its persistent volume. Back up this file with the images and daily data. It overrides the built-in reviews without modifying code or the dataset manifest. Saves detect stale revisions from another admin window; failed saves retain the draft. To resolve a conflict, copy any draft text you want to keep, return to the collection, reload, and reopen the pair. A corrupt saved review file stops startup rather than silently dropping editorial exclusions. This storage supports one server process, like the existing daily storage.

Image proxy requests allow only HTTPS on explicitly listed photo CDN hosts. Redirects are revalidated, requests time out after ten seconds, and image bodies are capped at 12 MB. Local image routes reject metadata and paths outside the dataset. Old public answer-key and client-reported result endpoints have been removed. API JSON bodies are limited to 16 KB. Writes are limited to 120 per minute per client IP. By default, the connecting IP is used and forwarding headers are ignored, so players behind a shared reverse proxy share that limit.

For a reverse-proxy deployment, set `TRUSTED_PROXY_CIDRS` to the actual proxy IP addresses or network ranges. Express then resolves the client through trusted peers, stopping at the nearest untrusted address. Configure only infrastructure you control that sanitizes forwarding headers; blanket trust, hop counts, and catch-all CIDRs are rejected. No proxy addresses are assumed in the supplied deployment configuration.

Dataset manifests and admin targets are written atomically. Generation targets do not evict existing dataset records from memory or truncate the manifest. Missing files, placeholder pairs, and editorially excluded sources are omitted from practice selection.

## Deployment and verification

`Dockerfile` builds with Node 22 and serves the client in production. Run one server instance with persistent storage. `fly.toml` keeps the existing dataset volume mount and stores daily state inside it via `DAILY_DATA_DIR=/app/server/data/dataset/daily`. If migrating a prior deployment, copy its existing daily directory to the configured persistent directory before replacing the old server. Back up both dataset and daily records. Never run two instances against the same flat-file store.

The Docker build excludes local secrets, test data, large source datasets, and unrelated archives. The starter dataset is included. Configure the full dataset on the persistent volume for a larger daily rotation. No live deployment is performed by the build or smoke commands.

Run `npm run lint`, `npm test`, `npm run build`, `npm run smoke`, and `npm audit`. The smoke command creates an isolated temporary deployment, exercises all six practice modes, checks API restrictions, completes a daily, restarts its server, verifies persistence, and cleans up its own temporary files. It does not use your ordinary daily identity or alter the project's dataset. GitHub Actions runs the same core checks.

See `RELEASE_VERIFICATION.md` for verified behavior and the remaining device/deployment limits. `UX_AUDIT_2026-09-26.md` is a historical audit, not the current status.

### Reading the Daily Five play counts

The server writes one aggregate JSON file per UTC cohort day under `DAILY_DATA_DIR/metrics` (default `server/data/daily/metrics`). Each file contains event names and counts. Browser storage deduplicates milestones. Blocked storage, dropped requests, and cleared browser data affect these approximate counts.

- Divide `home_first_answer` and `home_finish` by `home_visit` to see how many new homepage browsers answer and finish that UTC day's puzzle. `sample_guess` counts browsers in that cohort that tried the example.
- Divide `shared_finish` by `shared_open` to see how many shared-link players finish their first shared puzzle. The cohort starts when a browser opens its first valid scored link with an unfinished attempt. Finishes count through day eight.
- Divide `shared_return_7d` by `shared_open` to see how many of those browsers answer a fresh daily on one of the following seven UTC dates. Use cohorts at least seven full days old.
