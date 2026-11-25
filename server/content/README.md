# Daily photo review

Add reviews in `dailyReviews.ts`, keyed by the exact manifest pair ID. Inspect both local image files before writing notes. `include` means the pair is usable for this game's first content pass; it does not certify authenticity or imply human review.

Each included pair needs a short title and one or two concrete observations visible in that pair. Describe a location and a change the player can compare. Avoid invented defects, universal AI-detection rules, judgments about a person's appearance, or attributing a specific generation process from appearance alone. Use source metadata only for attribution, not as a substitute for inspecting the files.

Set a gameplay `difficulty` based on the visible pair, rather than copying the generation tier. Use `exclude` and an internal `reason` for near-identical pairs, distracting defects, or uncertain sources. An excluded review with `sourceId` holds every variant of that Pixabay original. Otherwise, only that generated pair is excluded.

The initial review was performed by the coding assistant on 2026-09-27. Twelve pairs were included and eight held out. The storm-house source is held pending provenance review; its existing daily snapshot stays unchanged. Expanding the reviewed pool and testing difficulty with first-time players remain content work.

On 2026-11-24 the coding assistant inspected a further batch of local pairs and added eleven distinct source photos to the full-dataset reserve. All eleven have a Pixabay photo listing, a pair-specific observation, and a guided crop. Each reveal was checked through daily scoring with isolated snapshots. The full dataset now has 23 distinct source photos with built-in approvals. The bundled offline starter contains the original twelve.

Selection and persistence tests live in `server/services/dailyChallenge.test.ts`. Preserve published challenge snapshots. Test submitted answers on an isolated preview origin; never consume the user's daily run for UI verification.
