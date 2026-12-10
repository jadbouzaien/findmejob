---
name: onboard-profile
description: Adapt Find Me Job to a new person (fork or copy for someone else) - replace the previous owner's search profile, tracks, locations, salary, CVs, letters, links and search keywords, and set up .env, Telegram and ports. Use when someone sets up the tool for themselves or says "adapt it to my profile".
---

# Onboard a new profile

The repository ships with its first owner's profile. Goal: the tool scores offers for **the new user**, sends them **their** CV and writes letters from **their** real experience.

## 1. Interview first (no code yet)

Get the user's current CV(s) (PDF or text) and ask, in one batch:
- Target roles, grouped into 3–6 **tracks** (e.g. "Fullstack Java", "DevSecOps", "RSSI"). For each: real years of experience *in that role*, and whether senior titles should be hidden.
- Locations: on-site OK, hybrid OK, remote scope (country, EU, worldwide). Languages they work in.
- Salary floor and "good salary" (gross yearly €).
- Hard no's: technologies, sectors, companies, contract types.
- Which CV file goes with which track, FR and EN.

Write confirmed facts to `FACTS.md` (git-ignored) as you go.

## 2. Replace the profile

- `config/profile.ts`
  - `TrackId` + `TRACKS`: ids, labels, `cv`/`cvEn` file names, `cvByTitle`, `seniority`, `strongTitle`/`weakTitle` regexes, `skills` (weights), `penalties`.
  - `LOCATIONS` (home / near / remote regions), `REMOTE_RESTRICTED_ALLOWS_ME`, `MY_LANGUAGES`, `UNKNOWN_LANGUAGES`, `EDUCATION`, `EXPERIENCE`, `LEAD_EXPERIENCE`, `PRESALES_EXPERIENCE`.
  - Review every exclusion (`HARD_EXCLUDE_TITLE`, `CORE_TOOLS_NOT_MASTERED`, `VENDOR_ECOSYSTEMS`, `BANNED_COMPANIES`, `PORTUGUESE_OFFER`, `PRESALES_ROLE`, `COMMERCIAL_ACCOUNT`…): they encode the previous owner's gaps and may be the new user's strengths. A security profile must not keep a "cybersecurity: not targeted" exclusion.
- `config/letters.ts`: rewrite `PROOFS` from the new user's real achievements only, plus `HOOKS`, `AMBITIONS`, `STORY`, `SECTORS`, `MY_SKILLS`. `TrackId` keys must match the new tracks.
- `config/links.ts`, `config/companies.ts` (companies they'd like to work for, if they use Greenhouse/Lever/Ashby).
- Search keywords: `src/sources/linkedin.ts` (`QUERIES`), `src/sources/apec.ts` (`KEYWORDS`), the other sources, and `isTitleRelevant` in `src/scoring/score.ts`.
- Owner's name hard-coded in `src/letters/generate.ts` and `src/app/Dashboard.tsx` (CV name prefix): replace.

## 3. CVs

`cvs/src/data.mjs` (git-ignored) holds CV content; `template.mjs` renders it; `npm run cv` writes PDFs into `cvs/` (needs Chrome, or set `CHROME_PATH`). Build one variant per track and language from the user's real CV. Re-check that every file name in `TRACKS` exists in `cvs/`.

## 4. Environment

- `cp .env.example .env`, generate a DB password (`openssl rand -hex 24`), fill contact lines, salary.
- Telegram: create a bot with @BotFather → `TELEGRAM_BOT_TOKEN`; send `/start` to the bot once the worker runs.
- If another copy runs on the same machine, change ports (see AGENTS.md).
- Optional: France Travail API keys; APEC extension (README).

## 5. Verify

```bash
npm run typecheck
docker compose up -d db
npm run once            # first pass seeds without alerts
npm run dev
```

Open the dashboard, look at the top 20 and at a sample of excluded offers with the user. Fix rules (see `tune-scoring`), then start `npm run worker`.
