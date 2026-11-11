# Dashti LLM — Project Context

## Goal
We are building a language model for **Dashti** (a low-resource Iranian language/dialect of Dashti County, Bushehr Province) that can **understand and answer questions in Dashti**. Purpose: preserve the language and make it usable in AI. This is a university project-course (Persian Gulf University, Bushehr), fall 2026 term, with weekly progress presentations.

Team: Ali (project manager, native Dashti speaker, final judge of Dashti quality) + 3 developers.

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
Single-page site where Dashti speakers translate Persian sentences into Dashti.
- `backend/app/` FastAPI + SQLAlchemy (SQLite locally, PostgreSQL in production via `DATABASE_URL`). Also serves the frontend.
- `frontend/` plain HTML/CSS/JS, RTL, mobile-first, Persian UI, self-hosted Vazirmatn font.
- `data/sentences.json` Persian sentence bank; `scripts/seed.py` loads it (idempotent).
- Task mix: 50% single statements, 35% Q&A pairs (translate both question and answer), 15% peer review (up/down/edit).
- `/api/export?key=ADMIN_KEY&format=pairs|chat` → JSONL for training.
- `scripts/smoke_test.py` runs an end-to-end test against a running server. Run it after backend changes.

Run locally:
    .venv/bin/python -m scripts.seed
    .venv/bin/uvicorn backend.app.main:app --reload --port 8000

## Hard constraints
- **Contributors are in Iran.** The site must work without a VPN: no Google Fonts, no external CDNs, no Firebase/Supabase/Vercel. Self-host all assets. Deployment target: an Iranian PaaS (Liara or ArvanCloud) with PostgreSQL.
- **Never invent Dashti text.** You don't reliably know Dashti. Do not write Dashti examples, translations or guide samples. Leave a clearly marked `TODO(Ali)` instead. Persian source sentences are fine.
- Collect no real names or contact info: nickname, region, native-speaker flag, age range and consent only.
- Keep the UI in colloquial, friendly Persian. Code, comments and docs in English.
- Python 3.12 (managed with `uv`). Don't upgrade to 3.14+ (dependency wheels lag).

## Roadmap
1. ✅ Data collection site (local MVP working)
2. Grow the sentence bank to ~1000 sentences and Q&A pairs (Ali reviews them)
3. Deploy to Liara + PostgreSQL, set a strong `ADMIN_KEY`, daily backups
4. Distribute to Dashti speakers; monitor quality via peer reviews
5. Base-model selection: fixed 30-prompt Dashti eval set, scored 0–2 by Ali
6. Continued pretraining → SFT → human evaluation (watch for drift back into Persian)

## How to work with me
- Be concise and iterative. Small, testable steps, and show results.
- Ask before destructive actions (dropping tables, deleting data, force-pushing).
- Data that contributors submitted is precious: never reset or migrate the production DB without a backup.