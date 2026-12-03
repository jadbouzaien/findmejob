import { sql } from "./db";

/**
 * Change le statut d'une offre et garde la trace des dates clés :
 * - applied_at : première fois où l'offre passe en "postulé" (ou directement en "entretien")
 * - rejected_at : date du refus (effacée si l'offre repasse en cours)
 */
export async function setJobStatus(id: number, status: string) {
  await sql`
    update jobs set
      status = ${status},
      status_updated_at = now(),
      applied_at = case when ${status} in ('applied', 'interview') then coalesce(applied_at, now()) else applied_at end,
      rejected_at = case when ${status} = 'rejected' then coalesce(rejected_at, now())
                         when ${status} in ('new', 'to_apply', 'applied', 'interview') then null
                         else rejected_at end
    where id = ${id}`;
}
