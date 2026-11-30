# Dashti LLM — Project Context

## Goal
We are building a language model for **Dashti** (a low-resource Iranian language/dialect of Dashti County, Bushehr Province) that can **understand and answer questions in Dashti**. Purpose: preserve the language and make it usable in AI. This is a university project-course (Persian Gulf University, Bushehr), fall 2026 term, with weekly progress presentations.

Team: Ash (project manager, native Dashti speaker, final judge of Dashti quality) + 3 developers.

## Approach
- No training from scratch. Fine-tune an open-weight multilingual model that already handles Persian (Dashti is close to Persian).
- Stage 1: continued pretraining on raw Dashti text + Persian→Dashti parallel pairs.
- Stage 2: SFT on Dashti question/answer pairs (chat format).
- Method: LoRA/QLoRA (Hugging Face transformers + PEFT + TRL, or Unsloth).
- **Base model must be Apache 2.0 or MIT licensed** (free to fine-tune and redistribute). Excluded: Qwen2.5-3B (Qwen Research License), Gemma 1–3 (custom Gemma terms). Candidates: Qwen3-4B, Qwen2.5-7B, Ministral-3-3B, Gemma 4 (Apache 2.0, but heavy for our hardware).
- Text first; speech (ASR/TTS) is phase 2.

## Dialect scope
- The current dataset comes from **western Dashti: Shahniya village (شهنیا) and Bord Khun (بردخون)**.
- Do not assume it represents all Dashti varieties. Khormuj (خورموج) and other areas differ in vocabulary and pronunciation.
- Never describe the model as Khormuji or as covering all of Dashti unless verified data for those varieties has been collected and evaluated.
- Always keep `region` metadata attached to data so varieties can be separated.

## Current component: data collection site (this repo)
Site where Dashti speakers translate Persian sentences into Dashti and review each other. See README.md.
- `backend/` NestJS 11 + TypeORM + PostgreSQL, same layout as the aura-apps backends (`src/core`, `src/modules`, deny-by-default `x-admin-key` guard with `@Public()`). Schema changes only via migrations, never `synchronize`.
- `frontend/` Next.js 16, Persian, RTL, mobile-first, self-hosted Vazirmatn. The browser only calls same-origin `/api/*`; Next rewrites it to the API (target baked in at build time).
- `backend/data/sentences.json` Persian prompt bank; the seed adds only new prompts and runs on every deploy.
- Task mix: 50% statements, 35% Q&A, 15% review. Reviews only by native speakers of the same region.
- Admin exports (`/admin` or `/api/admin/export`): `pairs`/`chat` JSONL and `curated-*` CSVs matching `South-Dashti-dialect/data/curated/`.
- After backend changes run `npm run lint:check && npm test` and the e2e test against a throwaway DB (`DB_NAME=dashti_test npm run test:e2e`).
- Local dev: Postgres on 5433, API on 4100 (4000 is in a Windows reserved port range here), site on 3000.
- Docker: `cp .env.example .env` + `docker compose up -d --build` sets up everything; a one-shot `migrate` service runs migrations + seed before the API starts. Optional `--profile https` adds Caddy with automatic TLS.
- Deploy: push to `main` → `.github/workflows/deploy.yml` → vm-mini (Docker, images built in CI). Runbook: `docs/DEPLOY.md`.

## Hard constraints
- **Contributors are in Iran.** The site must work without a VPN: no Google Fonts, no external CDNs, no Firebase/Supabase/Vercel. Self-host all assets. Deployment is Docker on vm-mini (like the other aura apps); confirm it opens from Iranian connections without a VPN before distributing. If it doesn't, move the same compose stack to an Iranian host (Liara / ArvanCloud).
- **Never invent Dashti text.** You don't reliably know Dashti. Do not write Dashti examples, translations or guide samples. Leave a clearly marked `TODO(Ash)` instead. Persian source sentences are fine.
- Collect no real names or contact info: nickname, region, native-speaker flag, age range and consent only.
- Keep the UI in colloquial, friendly Persian. Code, comments and docs in English.
- Node 22, TypeScript. Backend code style: the Insect/Bird backends (prettier 4 spaces, single quotes).

## Roadmap
1. ✅ Data collection site (NestJS + Next.js + Postgres, Dockerized, CI/CD)
2. Grow the sentence bank to ~1000 sentences and Q&A pairs (Ash reviews them)
3. Deploy (docs/DEPLOY.md): strong `ADMIN_API_KEY`, daily backups, check access from Iran without VPN
4. Distribute to Dashti speakers; monitor quality via peer reviews
5. Base-model selection: fixed 30-prompt Dashti eval set, scored 0–2 by Ash
6. Continued pretraining → SFT → human evaluation (watch for drift back into Persian)

## How to work with me
- Be concise and iterative. Small, testable steps, and show results.
- Ask before destructive actions (dropping tables, deleting data, force-pushing).
- Data that contributors submitted is precious: never reset or migrate the production DB without a backup.