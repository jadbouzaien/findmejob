/**
 * Ajoute à la main une offre trouvée hors des sources (site carrières, jobposting.pro…).
 * Elle passe par le même pipeline que les autres : score, dédoublonnage, tableau de bord. Pas d'alerte Telegram.
 *
 *   npm run add-job -- --url <lien> --title "Ingénieur IA (H/F)" --company KLANIK --location "Marseille (13)" \
 *     --salary "45-50K EUR/an" --desc chemin/description.txt [--dry-run]
 */
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { createHash } from "node:crypto";
import { migrate, sql } from "../lib/db";
import { ingest } from "../worker/pipeline";
import { scoreJob, priorityFor, finalScore, freshnessAdjust } from "../scoring/score";
import type { RawJob } from "../lib/types";

const { values: a } = parseArgs({
  options: {
    url: { type: "string" },
    title: { type: "string" },
    company: { type: "string" },
    location: { type: "string" },
    salary: { type: "string" },
    desc: { type: "string" },
    "dry-run": { type: "boolean", default: false },
  },
});

if (!a.url || !a.title || !a.desc) {
  console.error("Requis : --url, --title et --desc (fichier texte de la description)");
  process.exit(1);
}

const raw: RawJob = {
  source: "manual",
  externalId: createHash("sha1").update(a.url).digest("hex").slice(0, 16),
  url: a.url,
  title: a.title,
  company: a.company ?? null,
  location: a.location ?? null,
  workMode: "unknown",
  description: readFileSync(a.desc, "utf8").trim(),
  salaryText: a.salary ?? null,
  salaryCurrency: "EUR",
  salaryPeriod: "year",
  postedAt: new Date(),
};

const s = scoreJob(raw);
const final = finalScore(s.score, freshnessAdjust(raw.postedAt));
console.log(`${raw.title} — ${raw.company ?? "?"}`);
console.log(`  score ${s.score} → final ${final}, ${priorityFor(final, s.excluded) ?? "sans priorité"}, piste ${s.track}`);
if (s.excluded) console.log(`  masquée : ${s.exclusionReason}`);
const d = s.details as { penalties?: { label: string; pts: number }[] };
for (const p of d.penalties ?? []) console.log(`  −${p.pts} ${p.label}`);

if (!a["dry-run"]) {
  await migrate();
  const r = await ingest([raw], true); // seeding = true : pas d'alerte Telegram pour une offre déjà connue
  console.log(r.inserted ? "  ✓ ajoutée au tableau de bord" : "  déjà en base (même lien)");
}
await sql.end();
