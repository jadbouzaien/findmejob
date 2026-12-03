import { sql } from "../lib/db";
import type { RawJob, Source } from "../lib/types";
import { dedupKey } from "../lib/text";
import { scoreJob, freshnessAdjust, finalScore, priorityFor } from "../scoring/score";
import { notifyJob, isQuietHours } from "../notify/telegram";

const log = (msg: string) => console.log(`[${new Date().toLocaleTimeString("fr-FR")}] ${msg}`);

/** Notifier seulement les offres récentes (évite d'alerter sur une vieille offre découverte tard) */
const MAX_NOTIFY_AGE_H = 72;

/** "Connue" = déjà en base AVEC sa description (sinon on retente de la récupérer) */
export async function isKnown(src: string, id: string) {
  return (
    (await sql`select 1 from jobs where source = ${src} and external_id = ${id}
               and (description is not null or status = 'deleted')`).length > 0
  );
}

export async function runSource(source: Source) {
  const [run] = await sql<{ seeded: boolean }[]>`
    insert into source_runs (source) values (${source.id})
    on conflict (source) do update set last_run_at = now()
    returning seeded`;
  const seeding = !run.seeded;
  const started = Date.now();
  try {
    const raws = await source.fetch({
      seeding,
      log,
      isKnown,
    });
    const { inserted, notified } = await ingest(raws, seeding);
    await sql`update source_runs set last_ok_at = now(), last_error = null, last_count = ${raws.length}, seeded = true,
              last_run_at = now() where source = ${source.id}`;
    log(
      `✓ ${source.label}: ${raws.length} pertinentes, ${inserted} nouvelles${notified ? `, ${notified} alertes` : ""}` +
        `${seeding ? " (initialisation, pas d'alerte)" : ""} — ${((Date.now() - started) / 1000).toFixed(1)}s`,
    );
    return { inserted, seeding, count: raws.length, error: null };
  } catch (e) {
    const msg = (e as Error).message;
    await sql`update source_runs set last_error = ${msg.slice(0, 500)}, last_run_at = now() where source = ${source.id}`;
    log(`✗ ${source.label}: ${msg}`);
    return { inserted: 0, seeding, count: 0, error: msg };
  }
}

/** Statuts où l'offre a déjà été traitée : une republication ne doit pas la faire réapparaître */
const HANDLED = ["applied", "interview", "rejected", "ignored", "deleted"];

type Previous = { id: number; status: string; notified_at: Date | null; also_on: string[]; kind: "handled" | "repost" | "cross" };

/**
 * Offre déjà en base sous le même couple entreprise + titre ?
 * - "handled" : déjà postulé / refusé / ignoré → la nouvelle est masquée (doublon), sans limite de durée
 * - "repost"  : même source et même lieu (LinkedIn republie pour remonter dans le feed), pas encore traitée → la nouvelle la remplace
 * - "cross"   : même offre vue sur une autre source depuis moins de 45 jours → la nouvelle est masquée
 */
async function findPrevious(key: string, source: string, location: string | null): Promise<Previous | null> {
  if (key.startsWith("|")) return null; // entreprise inconnue : trop de titres génériques identiques
  const rows = await sql<Omit<Previous, "kind">[]>`
    select id, status, notified_at, also_on, source, location, first_seen_at > now() - interval '45 days' as recent
    from jobs where dedup_key = ${key} and duplicate_of is null
    order by (status = any(${HANDLED})) desc, id desc`;
  const r = rows[0] as (Omit<Previous, "kind"> & { source: string; location: string | null; recent: boolean }) | undefined;
  if (!r) return null;
  if (HANDLED.includes(r.status)) return { ...r, kind: "handled" };
  // même lieu exigé : un même titre publié dans plusieurs villes n'est pas une republication
  if (r.source === source && sameLocation(r.location, location)) return { ...r, kind: "repost" };
  if (r.recent) return { ...r, kind: "cross" };
  return null;
}

/**
 * Même entreprise, même lieu, même description mais titre différent : une seule offre publiée deux fois
 * ("Responsable DevOps F/H" et "Responsable DevOps (F/H) - Aix-en-Provence" chez Alstom).
 * Le titre seul ne suffit pas : un même poste publié dans plusieurs villes reste plusieurs offres.
 */
const ATS_SOURCES = ["greenhouse", "lever", "ashby"];

async function findSameText(raw: RawJob): Promise<Previous | null> {
  // Pages carrières (ATS) : chaque annonce est un recrutement distinct, même avec un modèle de description commun
  // ("Customer Success Architect - West" / "- East")
  if (ATS_SOURCES.includes(raw.source)) return null;
  if (!raw.company || !raw.description || raw.description.length < 300) return null;
  const rows = await sql<(Omit<Previous, "kind"> & { source: string; location: string | null })[]>`
    select id, status, notified_at, also_on, source, location from jobs
    where lower(company) = lower(${raw.company}) and duplicate_of is null
      and md5(description) = md5(${raw.description}) and source <> all(${ATS_SOURCES})
      and first_seen_at > now() - interval '45 days'
    order by (status = any(${HANDLED})) desc, id desc`;
  const r = rows.find((x) => sameLocation(x.location, raw.location));
  if (!r) return null;
  if (HANDLED.includes(r.status)) return { ...r, kind: "handled" };
  return { ...r, kind: r.source === raw.source ? "repost" : "cross" };
}

const normLoc = (l: string | null) => (l ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const sameLocation = (a: string | null, b: string | null) => normLoc(a) === normLoc(b);

export async function ingest(raws: RawJob[], seeding: boolean) {
  let inserted = 0;
  let notified = 0;
  const seen = new Set<string>();
  for (const raw of raws) {
    const k = `${raw.source}:${raw.externalId}`;
    if (seen.has(k)) continue;
    seen.add(k);

    const existing = await sql<{ id: number; missing_desc: boolean }[]>`
      update jobs set last_seen_at = now(), declared_work_mode = coalesce(declared_work_mode, ${raw.workMode ?? "unknown"}),
        -- lien et localisation suivent la source (ex : page ATS déplacée) ; la localisation compte au prochain rescore
        url = ${raw.url}, location = coalesce(${raw.location}, location)
        where source = ${raw.source} and external_id = ${raw.externalId}
      returning id, description is null and status <> 'deleted' as missing_desc`;
    if (existing.length) {
      // Description récupérée après coup (ex : LinkedIn bloqué au 1er passage) → on complète et on rescore
      if (existing[0].missing_desc && raw.description) {
        const s = scoreJob(raw);
        await sql`update jobs set description = ${raw.description}, score = ${s.score}, track = ${s.track}, cv = ${s.cv},
                  priority = ${priorityFor(finalScore(s.score, freshnessAdjust(raw.postedAt)), s.excluded)},
                  final_score = ${finalScore(s.score, freshnessAdjust(raw.postedAt))},
                  excluded = ${s.excluded}, exclusion_reason = ${s.exclusionReason},
                  work_mode = ${s.workMode}, salary_min_eur = ${s.salaryMinEur}, salary_max_eur = ${s.salaryMaxEur},
                  score_details = ${sql.json(s.details as never)} where id = ${existing[0].id}`;
      }
      continue;
    }

    const s = scoreJob(raw);
    const posted = raw.postedAt && !isNaN(raw.postedAt.getTime()) ? raw.postedAt : null;
    const adj = freshnessAdjust(posted ?? new Date());
    const final = finalScore(s.score, adj);
    const priority = priorityFor(final, s.excluded);
    const key = dedupKey(raw.company, raw.title);
    // Ajout manuel (npm run add-job) : choix volontaire, jamais rangé comme doublon d'une autre annonce
    // (ex. KLANIK "Ingénieur IA" 1-5 ans ajouté à la main ≠ "Ingénieur IA" 5-10 ans vu sur LinkedIn)
    const match =
      raw.source === "manual" ? null : ((await findPrevious(key, raw.source, raw.location)) ?? (await findSameText(raw)));
    // Republication d'une offre jamais traitée : la nouvelle remplace l'ancienne (qui passe en doublon)
    const replaces = match?.kind === "repost" ? match : null;
    const canonical = match && match.kind !== "repost" ? match : null;

    const [row] = await sql<{ id: number }[]>`
      insert into jobs ${sql({
        source: raw.source,
        external_id: raw.externalId,
        url: raw.url,
        title: raw.title,
        company: raw.company,
        location: raw.location,
        work_mode: s.workMode,
        declared_work_mode: raw.workMode ?? "unknown",
        zone: s.zone,
        description: raw.description,
        salary_min_eur: s.salaryMinEur,
        salary_max_eur: s.salaryMaxEur,
        salary_text: raw.salaryText ?? null,
        posted_at: posted,
        dedup_key: key,
        duplicate_of: canonical?.id ?? null,
        score: s.score,
        fresh_adj: adj,
        final_score: final,
        track: s.track,
        cv: s.cv,
        priority,
        excluded: s.excluded,
        exclusion_reason: s.exclusionReason,
        score_details: sql.json(s.details as never),
        from_seed: seeding,
        // on garde le suivi de l'ancienne ("à postuler", déjà notifiée)
        status: replaces?.status === "to_apply" ? "to_apply" : "new",
        notified_at: replaces?.notified_at ?? null,
      })}
      on conflict (source, external_id) do nothing
      returning id`;
    if (!row) continue;
    inserted++;

    if (replaces) {
      await sql`update jobs set duplicate_of = ${row.id} where id = ${replaces.id} or duplicate_of = ${replaces.id}`;
      await sql`update jobs set also_on = ${replaces.also_on}::text[] where id = ${row.id}`;
      log(`  ↻ republiée : ${raw.title} (${raw.company}) remplace #${replaces.id}`);
      continue; // déjà vue : pas de nouvelle alerte
    }

    if (canonical) {
      await sql`update jobs set also_on = array(select distinct unnest(also_on || ${raw.source}::text)) where id = ${canonical.id}`;
      continue;
    }

    const fresh = !raw.postedAt || Date.now() - raw.postedAt.getTime() < MAX_NOTIFY_AGE_H * 3600_000;
    if (!seeding && priority === "P1" && fresh) {
      // plage de silence : l'alerte attend la fin de la nuit (flushHeldAlerts)
      if (isQuietHours()) await sql`update jobs set notify_held_at = now() where id = ${row.id}`;
      else if (await notifyJob(row.id)) notified++;
    }
  }
  return { inserted, notified };
}
