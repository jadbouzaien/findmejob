# Find Me Job: agent guide

A personal job-alert tool. It collects offers from job boards, scores each one against **one person's** profile (0–100, deterministic rules, no LLM), stores them in Postgres, shows them on a Next.js dashboard and sends P1 offers to Telegram. Read `README.md` for the product overview.

The repository was built for its first owner. Anyone who forks it must replace that owner's profile, CVs and letters with their own; see the `onboard-profile` skill.

## Map

| Path | What it holds |
|---|---|
| `config/profile.ts` | **The scoring brain.** Tracks (target role families, with title regexes, skills, seniority, CV per track), locations, salary floor, penalties, hard exclusions, thresholds. Comments and labels are in French. |
| `config/letters.ts` | Cover-letter content bank: `PROOFS` (real achievements triggered by offer keywords), `HOOKS`, `AMBITIONS`, `STORY`, `SECTORS`, `MY_SKILLS` (whitelist: a letter never claims a skill outside it). |
| `config/links.ts`, `config/companies.ts` | Links printed on letters; companies polled via their ATS (Greenhouse, Lever, Ashby). |
| `src/sources/` | One connector per source. Search keywords live here (`linkedin.ts` `QUERIES`, `apec.ts` `KEYWORDS`, etc.). |
| `src/scoring/score.ts` | Scoring engine that applies `config/profile.ts`. Change rules in the config first; touch the engine only for new kinds of rules. |
| `src/worker/` | Polling loops, ingestion, dedup (`pipeline.ts`), APEC bridge (port 3101). |
| `src/notify/telegram.ts` | Alerts, digests, bot commands. |
| `src/letters/generate.ts` | Cover letter HTML → PDF (headless Chrome). Contains the owner's name in a few places. |
| `src/app/` | Dashboard + API (Next.js 16, App Router). |
| `src/db/schema.sql` | Schema. Main table: `jobs` (`score_details` JSON explains every point). |
| `cvs/src/` | CV generator: `template.mjs` (versioned), `data.mjs` + `photo.jpg` (personal, git-ignored), `build.mjs` → `npm run cv`. |
| `extension/apec/` | Chrome extension: APEC is behind DataDome, so it is collected from the real browser and posted to the worker. |

## Commands

```bash
docker compose up -d db          # Postgres on 127.0.0.1:5433
npm run worker                   # collection + scoring + Telegram (long-running)
npm run dev                      # dashboard on http://localhost:3100
npm run once [-- <source>]       # single pass, then exit
npm run rescore                  # recompute every score after a config change
npm run add-job -- --url … --title … --company … [--location …] [--salary …] [--desc file.txt] [--dry-run]
npm run cv                       # rebuild CV PDFs from cvs/src/data.mjs
npm run typecheck
```

DB shell: `docker compose exec db psql -U findmejob -d findmejob` (user/db come from `.env`).

## Rules that bite

- **The worker reads the config only at startup.** After editing `config/*.ts`: `npm run typecheck`, `npm run rescore`, then restart the worker. Otherwise new offers are still scored with the old rules.
  ```bash
  pkill -f "tsx src/worker/index.ts"; mkdir -p logs; nohup npm run worker >> logs/worker.log 2>&1 &
  ```
- **Explain before you change.** When the user says an offer is ranked wrongly, read its `score_details` and `exclusion_reason` in the DB first, then change the narrowest rule that fixes it, rescore, and re-check that offer plus a few similar ones (no collateral exclusions).
- **Regex word boundaries and accents.** `\b` does not work next to accented letters (`é`, `ç`…). Use the `w()` helper in `profile.ts` or explicit `(^|[^a-z])…([^a-z]|$)` guards.
- **First run of a source seeds silently** (no alerts). `npm run add-job` also never alerts, and manual offers are never merged as duplicates.
- **Personal data never goes into git**: `.env` (contacts, salary floor, tokens, DB password), `cvs/*.pdf`, `cvs/src/data.mjs`, `cvs/src/photo.jpg`, `cvs/letters`, and `FACTS.md`. Check `git status` before committing.
- Salary floor and "good salary" come from `.env` (`SALARY_MIN_EUR`, `SALARY_GOOD_EUR`), not from code.
- Several copies of the tool can run on one machine only with distinct ports: DB 5433 (`docker-compose.yml` + `DATABASE_URL`), dashboard 3100 (`package.json` + `DASHBOARD_URL`), APEC bridge 3101 (`src/worker/apecBridge.ts`, `extension/apec/background.js`, `extension/apec/manifest.json`, `npm run apec`).

## Writing for the user (letters, messages, forms)

Use only facts the user has confirmed: their CV, `FACTS.md` (git-ignored, one confirmed fact per line, with date), or what they say in the conversation. Never invent figures, tools, clients or responsibilities. When an offer asks for something not confirmed, leave it out and tell the user, so they can confirm it or not. See the `write-application` skill.

## Conventions

- TypeScript, ESM, `tsx`. No test suite: verify with `npm run typecheck` plus a real check (rescore and query the DB, `add-job --dry-run`, or open the dashboard).
- Code comments and UI strings are in French; keep that style when editing existing files.
- Talk to the user in their language.
