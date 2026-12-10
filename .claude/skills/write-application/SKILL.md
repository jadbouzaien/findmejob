---
name: write-application
description: Write a cover letter, short recruiter message, LinkedIn note, application-form answers or interview prep for a specific offer, from the user's confirmed facts only. Use when the user pastes an offer or a link and asks for a letter, "un message", "une lettre de motivation", form answers or which CV to send.
---

# Write an application

## 1. Get the offer

- If it is in the DB (search by URL fragment, title or company), read `description`, `salary_text`, `track`, `cv`, `final_score` and `score_details`.
- Otherwise fetch the page or ask the user to paste it. Offer it can be added with `npm run add-job`.

## 2. Gather facts: confirmed only

Sources, in order: `FACTS.md`, the user's CV content (`cvs/src/data.mjs`), `config/letters.ts` `PROOFS`, and what the user said in this conversation.

- Never invent numbers, team sizes, clients, tools, certifications, responsibilities or results.
- A fact attached to one employer must not be moved to another.
- If a requirement of the offer is not covered by a confirmed fact, leave it out of the text and list it after the draft so the user can confirm it.
- When the user confirms a new fact, add it to `FACTS.md` with the date.

## 3. Write

- Language of the offer (French offer → French; English offer → English), unless the user asks otherwise.
- Length to the channel: LinkedIn connection note ≤ 200 or 300 characters (count them); recruiter/APEC message ≈ 120–200 words; cover letter ≈ 250–350 words; form fields answer exactly the question asked.
- Structure: why this role → 2–3 concrete proofs that match the offer's main asks (what was done, how, result if confirmed) → practical info (location, availability) → short close.
- Plain, specific sentences. No buzzword lists, no flattery of the company beyond one true line.

## 4. Deliver

1. The text, ready to paste.
2. The CV to attach (`track` → `cv`/`cvEn` in `config/profile.ts`) and why, if you recommend a different one.
3. What you deliberately left out (unconfirmed requirements) and anything worth checking (salary under the floor, contract type, location, company red flags).

For a PDF letter, the dashboard's letter button (`src/letters/generate.ts`) produces one from `config/letters.ts`; a free-form letter can be rendered to PDF with headless Chrome into `cvs/letters/` (git-ignored).
