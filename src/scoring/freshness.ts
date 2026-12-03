import { sql } from "../lib/db";
import { FRESHNESS, PRIORITY } from "../../config/profile";

/**
 * Recalcule fraîcheur, score final et priorité de toutes les offres en une requête.
 * Les seuils viennent de config/profile.ts (valeurs numériques de confiance → SQL généré).
 */
export async function refreshFreshness() {
  const age = "extract(epoch from (now() - coalesce(posted_at, first_seen_at))) / 3600";
  const adjCase =
    "case " + FRESHNESS.map(([h, pts]) => (Number.isFinite(h) ? `when ${age} < ${Number(h)} then ${Number(pts)}` : `else ${Number(pts)}`)).join(" ") + " end";
  const prio = (score: string) => `case
        when j.excluded then null
        when ${score} >= ${Number(PRIORITY.P1)} then 'P1'
        when ${score} >= ${Number(PRIORITY.P2)} then 'P2'
        when ${score} >= ${Number(PRIORITY.P3)} then 'P3'
        else null end`;
  // La priorité est aussi comparée : une offre exclue par un rescore perd sa priorité même si sa fraîcheur n'a pas bougé
  await sql.unsafe(`
    with f as (select j.id, ${adjCase} as adj from jobs j),
         n as (select j.id, f.adj, greatest(0, least(100, j.score + f.adj)) as fin, ${prio("j.score + f.adj")} as prio
               from jobs j join f on f.id = j.id)
    update jobs j set fresh_adj = n.adj, final_score = n.fin, priority = n.prio
    from n where n.id = j.id
      and (j.fresh_adj is distinct from n.adj or j.final_score is distinct from n.fin or j.priority is distinct from n.prio)`);
}
