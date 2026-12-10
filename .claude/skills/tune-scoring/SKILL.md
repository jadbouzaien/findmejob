---
name: tune-scoring
description: Fix how Find Me Job ranks or filters offers - an offer is shown that should be hidden, hidden that should be shown, wrong priority, wrong CV, a filter that "didn't work", or a whole category to skip. Use whenever the user complains about a specific offer or asks for a new filter.
---

# Tune the scoring

## 1. Find the offer and read why it scored that way

```bash
docker compose exec -T db psql -U findmejob -d findmejob -c "
  select id, source, title, company, location, final_score, priority, track, cv, excluded, exclusion_reason
  from jobs where title ilike '%<words>%' or company ilike '%<company>%' order by id desc limit 10;"
docker compose exec -T db psql -U findmejob -d findmejob -At -c "select score_details from jobs where id = <id>;"
```

`score_details` lists title points, skill hits/misses, location, salary and every penalty. Read the description too (`select description …`).

Common causes:
- **Rule exists but did not apply**: the worker was started before the config change. Restart it (AGENTS.md) and rescore.
- **Regex missed**: accents with `\b`, plural/feminine forms, "F/H", word order.
- **Offer is a duplicate** (`duplicate_of` set) or **not in the DB at all** (source keywords didn't match, or the title was filtered by `isTitleRelevant`). For an offer that never arrived, `npm run add-job` adds it by hand.

## 2. Change the narrowest rule

All rules live in `config/profile.ts`. Pick the smallest lever:
- Penalty (points) when the offer is acceptable but worse → track `penalties`, `CORE_TOOLS_NOT_MASTERED`, `GLOBAL_PENALTIES`.
- Hide it → `HARD_EXCLUDE_TITLE` (title-based, with a readable French reason), `BANNED_COMPANIES`, or a counted-signal rule like `PRESALES_ROLE` (needs N signals in the description, avoids false positives).
- Wrong track/CV → track `strongTitle`/`weakTitle`, `cvByTitle`.

Before saving, test the regex against the offer **and** against offers that must stay visible:

```bash
docker compose exec -T db psql -U findmejob -d findmejob -c "
  select id, title, final_score from jobs where not excluded and title ~* '<pattern>' order by final_score desc limit 30;"
```

If the rule would hide good offers, add a counter-condition or use a penalty instead. Ask the user when the trade-off is theirs.

## 3. Apply and verify

```bash
npm run typecheck && npm run rescore
pkill -f "tsx src/worker/index.ts"; mkdir -p logs; nohup npm run worker >> logs/worker.log 2>&1 &
```

Re-query the offer and report: old score/priority → new, and how many other offers changed status (count excluded before/after with the same reason).
