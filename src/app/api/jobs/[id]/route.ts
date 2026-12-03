import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { JOB_STATUSES } from "@/lib/types";
import { setJobStatus } from "@/lib/status";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [job] = await sql`select description, salary_text from jobs where id = ${Number(id)}`;
  if (!job) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json(job);
}

/**
 * Suppression : l'offre est masquée partout et ses données lourdes effacées.
 * On garde source + external_id + dedup_key pour que le worker ne la réimporte pas au passage suivant.
 */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await sql`update jobs set status = 'deleted', status_updated_at = now(), description = null,
            score_details = null, salary_text = null where id = ${Number(id)}`;
  return NextResponse.json({ ok: true });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { status } = (await req.json()) as { status?: string };
  if (!status || !(JOB_STATUSES as readonly string[]).includes(status))
    return NextResponse.json({ error: "statut invalide" }, { status: 400 });
  await setJobStatus(Number(id), status);
  return NextResponse.json({ ok: true });
}
