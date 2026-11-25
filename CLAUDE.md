# IsitAi — Claude Notes

## Stack
- Node/Express server (port 3001) + React/Vite client
- No database — flat JSON manifest at `server/data/dataset/manifest.json`
- Start server: `npm run dev:server` | Start both: `npm run dev`

## Image pipeline
- Real photos: Pixabay API → `server/providers/pixabayProvider.ts`
- AI images: local ComfyUI Flux img2img → `server/providers/comfyuiProvider.ts`
- Ingestion + file saving: `server/services/databaseService.ts`
- Generation orchestration: `server/services/imagePool.ts`

## File naming
`{diff_letter}{category_code}{####}_real.jpg` — e.g. `hla0001_real.jpg`
- Difficulty: e / m / h
- Category codes: la po ar na fo an ur sp tr st we uw ae ni fa ma

## Denoise (Flux img2img)
- hard: 0.20, empty prompt (no text guidance)
- medium: 0.45, full prompt
- easy: 0.60, full prompt

## Categories (16)
landscape, portrait, architecture, nature, food, animals, urban,
sports, travel, street, weather, underwater, aerial, night, fashion, macro

## Key config (.env)
- PORT=3001
- DATASET_TARGET_SIZE=6000 (= 2000 per difficulty)
- GENERATION_COOLDOWN_MS=0
- COMFYUI_URL=http://localhost:8188

## Persistent state files
- `server/data/dataset/manifest.json` — all generated pairs
- `server/data/dataset/targets.json` — per-difficulty target overrides (set via admin UI)

## Admin UI
- Route: /admin
- Start All / Stop All for all difficulties simultaneously
- Per-difficulty target input — persists across restarts via targets.json
- Image browser with download buttons on detail overlay

## ComfyUI
- Install: `D:\ComfyUI` (Windows, `venv-windows`, see its WINDOWS_SETUP.md)
- Start: `D:\ComfyUI\start_comfyui.bat` → http://127.0.0.1:8188
- GPU: RTX 5070 Ti 16 GB, CUDA — Flux img2img ≈ 25 s per 1024² image
- Avoid running games while ComfyUI is generating — they compete for VRAM

## Common tasks
Reset dataset: `rm -rf server/data/dataset/easy server/data/dataset/medium server/data/dataset/hard && echo "[]" > server/data/dataset/manifest.json`
