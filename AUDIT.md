# SpotSlop / IsItAI — Product & Code Audit

*Audit date: 2026-07-02 · Scope: full client + server source review focused on gameplay clarity, technical quality, accessibility, mobile usability, and control design.*

> Guiding principle: controls should feel natural within 10 seconds of play, without reading instructions. Prioritize responsiveness, predictability, and avoiding accidental inputs over adding advanced mechanics.

---

## Executive Summary

The game concept is strong and the input foundation (touch/mouse split in `useTouchGesture`, sticky `ControlHints` action bar, pinch-zoom in `ZoomModal`) is genuinely good. The biggest opportunities are:

1. **Fix the Mixed Pair mode** — it is fully broken by a server-side mode validation gap (two-line fix).
2. **Turn the 1.5s reveal flash into a "study" state** — the current overlay destroys the learning payoff of the game.
3. **Restore the score HUD on mobile** — phone players currently never see score, streak, or round.
4. **Unify controls across modes** — zoom is `↑` in three modes and `Z` in one; tap commits in one mode and inspects in the rest; Single Guess advertises arrow keys that do nothing.

---

## Project Understanding

**What it is:** A web game about telling real photos from AI-generated ones. An Express server pairs Pixabay photos with local ComfyUI Flux img2img re-renders of the same photo (three denoise-strength difficulty tiers). The React client offers 7 modes: Single Guess, Same Scene (paired), Mixed Pair, Grid Hunt, AI Puzzle (Picross-style row/column count hints), image Minesweeper, and Endless.

**Main flows:** Home → pick difficulty/mode/board size → play rounds → per-round reveal flash → Results page with letter grade. Plus an unauthenticated `/admin` for dataset generation.

**Target users/devices:** Casual players on desktop and phones (deployed publicly at spotslop.art). `ControlHints`, `useTouchGesture`, and haptics show mobile is a first-class target.

**Unclear product assumptions:**
- Brand is split — Home says **SpotSlop**, all game pages say **IsItAI**.
- The hero leaderboard is fake data styled like a real one ("coming soon" is a small footnote).
- "Endless" appears both as a mode name and as the meta label of two other modes.

---

## Critical Issues

### 1. Mixed Pair mode is broken end-to-end
`server/routes/session.ts:16` validates mode against `['single-guess', 'side-by-side', 'grid-hunt', 'grid-puzzle', 'minesweeper']` — no `side-by-side-mixed`. `startSession('side-by-side-mixed')` returns 400, `startGame` throws inside the un-caught `useEffect` in `client/src/pages/Game.tsx:37`, and the page hangs on "LOADING…" forever. Even once fixed, `session.ts:52` would score it via `calculateSingleGuess` (100 pts) instead of the side-by-side calculator (150 pts).

### 2. Single Guess shows arrow keys that don't work
The verdict buttons render `←` / `→` glyphs (`GameBoard.tsx:188,195`), but the keyboard handler only maps ArrowLeft/Right in side-by-side and grid-hunt modes (`GameBoard.tsx:120-129`). The most common mode advertises keys that do nothing.

### 3. Score is invisible on mobile during play
Every game page hides the HUD under 720px (`.game-topbar-center { display: none; }` in `Game.tsx`, `Puzzle.tsx`, `MinesweeperPage.tsx`). Phone players never see score, streak, or round number — the core feedback loop.

### 4. The reveal auto-dismisses in 1.5 seconds and covers the board
`ResultOverlay.tsx:10` (`FLASH_MS = 1500`) plus a full-screen overlay means you never get to study *which* image was AI or why. Grid/puzzle breakdown strings ("2 AI found (+200). 1 false positive (−40). 1 missed") cannot be read in 1.5s, and a stray tap skips instantly.

### 5. Accuracy/correctness accounting is wrong for partial credit
`session.ts:66` counts any round with `delta.points > 0` as "correct". Losing at Minesweeper with a few safe reveals earns partial points (`scoringEngine.ts:83`) → counted correct. Flagging 1 of 5 AI puzzle images → counted correct. Results-page accuracy and the client-side `answerGrid` correct flag (`useGame.ts:79`) are both inflated. Also, Results labels `score.streak` "BEST STREAK" (`Results.tsx:56`) but it's the *current* streak; best streak is never tracked.

### 6. Endless mode is a dead end
`isGameOver` is never set in endless, Results is only reachable through game-over, and the exit button navigates home — an endless run's score is silently discarded. The HUD also labels the round "Board" in endless single-guess (`ScorePanel.tsx:57`).

### 7. Answers are exposed to the client and scoring trusts the client
`isAi` ships in grid/puzzle/minesweeper responses (`server/routes/images.ts`), and the client *sends the answer key back* (`actualAiIds`, `won`, `cellsRevealed`) for grading (`client/src/lib/api.ts:58-101`). Trivially cheatable via devtools. Fine for a private beta; fatal for "Global rankings — coming soon."

### 8. `/admin` is linked from the public homepage with no auth
`Home.tsx:96`, on a publicly deployed site, and it can start GPU generation jobs and rewrite dataset targets.

---

## High-Impact Improvements

1. **Make the reveal a "study" state.** Replace the full-screen overlay with a compact banner (verdict + points + Continue) and keep the revealed board visible and zoomable (`photo--revealed` already keeps the zoom button interactive). Auto-advance after ~4s or on explicit Continue/Space.
2. **Unify reveal color semantics.** In side-by-side, `revealCorrect={aiIsLeft}` (`GameBoard.tsx:235`) makes the AI image green and the real image red regardless of your pick — red "REAL" over the photo you correctly picked reads as an error. In grid-hunt the same prop means "you judged this tile correctly." Pick one meaning: green/red = your judgment per tile, plus a neutral "AI" tag.
3. **Keep the HUD on mobile.** Shrink `ScorePanel` (it already hides labels under 600px) instead of hiding it, or move score+streak into the sticky bottom `ControlHints` bar.
4. **Fix labels that lie:** Grid Hunt says "5 rounds" (`Home.tsx:21`) but plays 10 (`ROUNDS_PER_GAME`); grid-hunt is always exactly 50% AI (`images.ts:104`) which players will exploit — randomize the count and hint the range; mark the leaderboard "Sample data".
5. **Consolidate the four copies of the page scaffold.** `Game.tsx`, `Puzzle.tsx`, `MinesweeperPage.tsx` duplicate the topbar, brand, icon-btn, prompt, and loading CSS almost verbatim. Extract a `GameShell` component; fix the SpotSlop/IsItAI brand split while there.
6. **Stop injecting `<style>` per component instance.** `ImageCard` renders its full stylesheet inside every card — a 6×6 Minesweeper board mounts 36 identical `<style>` tags. Move CSS-in-string blocks to real `.css` files or hoist to module-level singletons rendered once.
7. **Server hygiene:** the `sessions` Map (`session.ts:7`) grows forever — evict old sessions; `sort(() => Math.random() - 0.5)` (3 routes) is a biased shuffle — use Fisher–Yates; `roundNumber: Date.now()` is a confusing placeholder; the image proxy (`images.ts:16`) will fetch any URL a visitor passes (SSRF) — allowlist the Pixabay CDN hosts.
8. **Dead code & repo cruft:** `TimerBar`, `TIMER_DURATION_MS`, `timeRemaining`, `ModeSelector`, and `HoverPreview` (redundant with ZoomModal) deserve a cull; `rustdesk-1.4.6-x86_64.deb.1` is sitting untracked in the repo root — delete and gitignore.
9. **Minesweeper first click can be a mine.** Classic minesweeper relocates the mine on first reveal; here a fresh board can end instantly. Reassign the mine (and recompute `adjacentAi`) if the first reveal hits one.

---

## Control Scheme Proposal

The foundation is good; the problem is **inconsistency between modes**. One rule everywhere:

- **Desktop:** *click acts, right-click/hover inspects, arrows move, F flags, Enter confirms.*
- **Mobile:** *tap inspects, buttons act.* No exceptions.

### Desktop controls (per mode)

| Key | Single Guess | Same Scene / Mixed | Grid Hunt | Puzzle | Minesweeper |
|---|---|---|---|---|---|
| ← / → | **Real / AI verdict** (new) | focus A / B | move focus | move focus | move focus |
| ↑ / ↓ | — | — | move focus (make nav 2-D) | move focus (currently ↑ zooms; **can't move up** — `PuzzleBoard.tsx:136`) | move focus ✓ |
| **Z** | zoom | zoom focused | zoom focused | zoom focused | zoom ✓ |
| **F** | — | — | toggle mark ✓ | toggle flag ✓ | toggle flag ✓ |
| Space | — | pick focused | toggle mark | toggle flag | open cell |
| Enter | — | pick focused | **submit** | **submit** | open cell |
| A / B | — | pick A / B ✓ | — | — | — |
| Right-click | zoom | zoom | zoom | flag ✓ | flag ✓ |

Key changes: standardize zoom on **Z** everywhere (currently `↑` in three modes, `Z` in one — and `↑`-as-zoom stole vertical navigation from the puzzle); give grid-hunt 2-D arrow navigation; make ←/→ work in Single Guess; right-click = flag in flag-modes, zoom elsewhere.

**Feedback states** (mostly built — keep): focused = accent outline ✓, selected/flagged = accent ring + badge ✓, disabled submit greyed ✓, pressed = `translateY(1px)` ✓. Add a brief accent flash on the key-driven action's target so keyboard users see what their keystroke did.

### Mobile touch controls

- **Tap any image = open ZoomModal.** Already the default (`touchTapBehavior = 'zoom'`) — **remove the exception in Same Scene**, where `touchTapBehavior="click"` (`GameBoard.tsx:232`) makes one stray tap irrevocably answer the round. Worst accidental-input risk in the app.
- **All game actions live in the sticky bottom action bar** (`ControlHints`). Extend it to the two modes that lack actions: Single Guess (Real / AI) and Same Scene ("A is AI" / "B is AI").
- **Put verdict buttons inside ZoomModal.** Current loop: tap → zoom → inspect → close → find button → act. Pass the mode's actions into `ZoomModal` as a bottom bar so players inspect-then-judge in one gesture cycle. Highest-value mobile change.
- **Gestures kept:** pinch zoom ✓, drag pan ✓, swipe-down close ✓, swipe left/right navigation at 1× ✓ — all inside a fixed overlay, so no browser scroll/back-gesture conflicts. **Avoided:** long-press (iOS callout conflict), double-tap (latency), edge swipes.

**Appear/hide:** action bar visible only while `phase === 'playing'` (already done); during reveal, swap it for a single full-width **Continue** button instead of vanishing.

**Cooldown/disabled:** after submitting an answer, disable the bar until the reveal resolves — currently `onSideBySidePick` can fire twice on a slow network because `phase` only changes after the server responds.

**Handedness:** full-width centered button grid is neutral. Keep committing actions (Submit) rightmost, ≥8px from neighbors.

**Edge cases / failure modes:** network failure on load logs to console and leaves an infinite spinner (`usePuzzle.ts:36`, `useMinesweeper.ts:37`, `useRound.ts:54`) — show a retry button; pointer-cancel mid-gesture resets cleanly ✓; rotation mid-zoom is safe because scale resets on `src` change ✓.

**Accessibility:**
- Move focus management from window-keydown + `activeIdx` to real DOM focus (roving `tabIndex`) so screen readers track the focused cell.
- Add `aria-live="polite"` announcing verdicts and score deltas.
- Wrap animations (`streak-pulse`, `ms-shake`, `reveal-pop`) and `navigator.vibrate` in `prefers-reduced-motion` checks.
- Trap focus in `ZoomModal` and return it on close.
- Stop `preventDefault`-ing Space globally when no cell is focused (kills page scrolling for keyboard users).

---

## Mobile Touch Layout

Portrait phone (375–430px wide), thumb zone = bottom ~30%:

```
┌─────────────────────────────┐
│ ● IsItAI      [score·streak]│  ← keep HUD, compact
├─────────────────────────────┤
│  Prompt: "Which one is AI?" │
│                             │
│   ┌─────────┐ ┌─────────┐   │  Same Scene: 2-up side-by-side
│   │    A    │ │    B    │   │  (currently stacks vertically at
│   └─────────┘ └─────────┘   │  <900px → can't compare w/o scroll;
│                             │  use 2 portrait cols at ~48vw each)
│  grids: cells ≥ 48px; 6×6   │
│  at 4px gap fits 375px      │
├─────────────────────────────┤
│ tap any image to inspect    │  ← one-line hint (existing)
│ ┌─────────┐ ┌─────────────┐ │
│ │ A is AI │ │   B is AI   │ │  ← sticky bar, 48px tall,
│ └─────────┘ └─────────────┘ │    12px bottom inset (thumb zone)
└─────────────────────────────┘
```

- **Sizing:** action buttons `min-height: 48px` (bump from 44px), grid gap ≥4px, cells never below ~48px — 6×6 large board at 375px is ~56px ✓; 3-column grid-hunt is ~120px cells ✓.
- **Placement:** action bar sticky at bottom with `env(safe-area-inset-bottom)` padding (currently missing — buttons sit under the iPhone home indicator); board gets bottom padding equal to bar height so the last row is never covered.
- **Landscape:** move the action bar to a right-edge vertical column (thumb-reachable in two-handed grip).
- **Accidental touches:** 12px tap-slop filters scroll-taps ✓; `touch-action: manipulation` kills double-tap zoom ✓; tap-never-commits means the only committing surfaces are deliberate buttons.
- **Affordances:** buttons already look like buttons ✓; add a one-time "tap to inspect, buttons to answer" toast, dismissed forever via localStorage.
- All implementable with the existing pointer-event stack — no new event models.

---

## Implementation Notes

Ordered by impact, smallest-diff first:

1. `server/routes/session.ts:16` — add `'side-by-side-mixed'` to valid modes; at `:52` score it like `side-by-side`. Two lines, unbreaks a whole mode.
2. `GameBoard.tsx` keyboard handler — map ArrowLeft/Right to Real/AI in single-guess; standardize `z`/`Z` for zoom in all modes; in `PuzzleBoard.tsx:136` change ArrowUp from zoom to `setActiveIdx(i => Math.max(0, i - puzzle.cols))`.
3. `Game.tsx` / `Puzzle.tsx` / `MinesweeperPage.tsx` — delete `display: none` on `*-topbar-center` in the 720px media queries; let `ScorePanel`'s compact mode handle small screens.
4. `ResultOverlay.tsx` — raise `FLASH_MS` to ~4000, add an explicit Continue button, make the backdrop non-blocking (bottom banner, `pointer-events: none` on backdrop) so the revealed board stays inspectable.
5. `GameBoard.tsx:230-256` — set `touchTapBehavior="zoom"` on Same Scene cards; pass `actions` into `ControlHints` for single/SxS modes; thread an `actions` prop into `ZoomModal` and render inside the modal.
6. `session.ts` — track `bestStreak`; define per-mode "correct" (grid/puzzle: perfect or ≥50% found with no false positives; minesweeper: won); evict stale sessions.
7. New `components/GameShell.tsx` — topbar + brand + prompt + loading state; collapse the three page files to ~40 lines each.
8. Extract shared CSS strings into `styles/components.css`; at minimum hoist `cardStyles` etc. out of the per-instance render path.
9. `server/routes/images.ts` — Fisher–Yates shuffle helper; allowlist proxy hosts; randomize grid-hunt AI count (e.g. 2–4 of 6) and return `aiCount` so the UI can hint it.

---

## Nice-to-Have Improvements

- Restyle `Results.tsx` — it still uses legacy token names (`--color-accent`, `--font-mono`) and the old neon look; it only works because `tokens.css` aliases them.
- Persist best score / best streak in localStorage until real accounts exist; give Endless a "Cash out" button routing to Results.
- Category hint on reveal ("this was a *macro* shot — AI struggles with fine textures") using the manifest's category codes; cheap and on-theme for learning.
- `prefers-color-scheme` default for theme instead of hard-coded dark.
- Preload the next round's images during the reveal phase to hide latency.
- Rename either the Endless mode or the "Endless" meta on puzzle/minesweeper tiles ("No round limit") so the word means one thing.

---

## Questions / Unknowns

1. **Is the game meant to be competitive?** If the leaderboard is real roadmap, scoring must move server-side (server picks images, holds the answer key, grades by id) — an API reshape worth doing *before* adding more modes.
2. **Should `/admin` stay reachable in production?** If spotslop.art is public, it needs at least a shared-secret gate, and the homepage link should be dev-only.
3. **Is Mixed Pair's identical scoring to Same Scene intentional?** Mixed pairs are arguably easier (different scenes give more tells); if so it should score *less* than 150, not fall back to 100 by accident.

---

## Top 3 First Moves

1. Fix the Mixed Pair session bug (two lines).
2. Lengthen/unblock the reveal so players can learn from it.
3. Restore the mobile HUD.

Together these fix a broken mode, the learning loop, and the mobile feedback loop for roughly an hour of work.
