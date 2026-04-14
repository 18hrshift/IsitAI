# AI or Not?

A forensic image analysis game where you guess which images are AI-generated vs real photos.

## Setup

```bash
npm install
cp .env.example .env
# Fill in your PIXABAY_API_KEY
```

Get a free Pixabay API key at https://pixabay.com/api/docs/ (requires a free account).

### Demo / Static Mode

To run without a Pixabay key, set `USE_STATIC_FALLBACK=true` in your `.env` file. This uses a curated set of 15 image pairs.

## Development

```bash
npm run dev          # Starts client (Vite, port 5173) and server (port 3001) concurrently
npm run test         # Runs scoring engine unit tests via Vitest
npm run lint         # ESLint
npm run format       # Prettier
```

## Game Modes

- **Single Guess** — One image. Decide: real or AI?
- **Side by Side** — Two images. Pick the fake.
- **Grid Hunt** — Grid of 6-9 images. Tag every AI image. Scored on precision and recall.

## Environment Variables

| Variable | Required | Default | Description |
|---|---|---|---|
| `AI_IMAGE_PROVIDER` | No | `huggingface` | Which AI to use (`huggingface`, `replicate`, or `static`) |
| `REAL_IMAGE_PROVIDER` | No | `pixabay` | Which source for real photos (`pixabay` or `static`) |
| `PIXABAY_API_KEY` | Yes* | — | Pixabay API key (*unless REAL=static) |
| `HF_TOKEN` | Yes* | — | Hugging Face token (*unless AI=static/replicate) |
| `REPLICATE_API_KEY` | Yes* | — | Replicate token (*unless AI=static/huggingface) |
| `PORT` | No | `3001` | Server port |
| `IMAGE_POOL_SIZE` | No | `20` | Number of image pairs to pre-fetch |
| `USE_STATIC_FALLBACK` | No | `false` | Sets both providers to `static` |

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

| Mode | Correct | Wrong | Notes |
|---|---|---|---|
| Single Guess | +100 | -25 | Streak multiplier: 1x / 1.5x / 2x / 3x |
| Side by Side | +150 | -50 | Streak multiplier applies |
| Grid Hunt | +50/correct | -30/false positive | +200 perfect bonus |
