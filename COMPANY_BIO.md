# SpotSlop (AI or Not?) — Company & Project Bio

## Short Bio (1–2 sentences)

**SpotSlop** is a web and Android visual literacy game where players distinguish between real photographs and AI-generated images. It features a shared five-photo daily puzzle, side-by-side post-round comparisons with editorial notes on visual artifacts, and custom practice modes.

## Standard Bio (1 paragraph)

**SpotSlop** is an image analysis game built for the web and Android that tests how well people can tell real photography apart from AI-generated imagery. Each day, players get the same five images in the "Daily Five" challenge, inspect them closely, and decide whether each is a real photo or synthetic. After every guess, the app reveals both the original photo and its AI counterpart side by side, accompanied by comparison notes that point out specific visual tells and generation artifacts. Beyond the daily puzzle, it includes head-to-head friend challenges and several practice formats—such as side-by-side comparisons, grid searches, and logic puzzles—filterable by subject and difficulty. It runs without user accounts, timers, or tracking.

## Technical / Product Bio

**SpotSlop** is a full-stack web and native Android application centered on visual literacy and synthetic media detection. The platform pairs real source photographs with AI-generated variants and serves them through a daily five-image challenge, shareable friend challenges, and seven practice modes. Scoring, round state, and answer validation are handled server-side so answer keys are never exposed to the client before submission, while streaks and practice history are stored locally on the device so no sign-up is required. An internal editorial review system manages dataset health, difficulty overrides, and side-by-side comparison notes.

---

## Key Features

- **Daily Five Challenge:** A shared puzzle that resets at midnight UTC, giving every player the same five images across a calibrated difficulty ramp (two easy, two medium, one hard) with no timers or account sign-ups.
- **Side-by-Side Forensic Reveals:** After each answer, players can inspect the real source photo next to its AI-generated counterpart with zoom/pan controls and curated comparison notes explaining specific visual tells.
- **Multiple Practice Modes:** Seven distinct formats beyond the daily puzzle:
  - *Single Guess* & *Endless:* One image at a time, deciding whether it is real or AI.
  - *Side by Side* & *Mixed Pair:* Two images displayed together where players identify the synthetic one.
  - *Grid Hunt:* A 6-image grid scored on precision and recall for tagging all AI images.
  - *AI Puzzle:* A logic grid using row and column counts to deduce which photos are AI-generated.
  - *Minesweeper:* A board-clearing mode where AI photos act as mines and real photos reveal adjacency counts.
- **Focused Practice & Local History:** Players can filter practice runs by subject and difficulty, review up to 40 missed image pairs at the end of a run, and track accuracy trends across their last 100 runs locally in the browser.
- **Head-to-Head Friend Challenges:** Players can generate a link to a frozen five-photo set to challenge friends, then compare photo-by-photo results and share spoiler-free scorecards or downloadable result images.
- **Editorial Review & Dataset Management:** Built-in admin tools for side-by-side content inspection, difficulty calibration, writing comparison observations, and checking dataset coverage across subjects.
- **Cross-Platform & Privacy-Respecting:** Available as a responsive web application (with light and dark themes and full keyboard/touch accessibility) and a native Android app, using anonymous local storage rather than user accounts.
