/**
 * Passerelle APEC : l'extension navigateur (extension/apec) fait les requêtes à apec.fr depuis ton vrai navigateur
 * (DataDome y voit un vrai Chrome, avec son JavaScript et ton cookie), puis envoie les offres ici.
 *
 * - Deux fois par jour (APEC_SLOTS), le worker ouvre la page APEC dans ton navigateur et marque une collecte "due".
 * - Sur apec.fr, l'extension demande /apec/plan : si une collecte est due (ou si tu cliques sur son icône),
 *   elle lance les recherches, demande /apec/filter quelles offres il faut détailler, puis envoie tout à /apec/ingest.
 * - Si la page n'a pas été ouverte au bout de 20 min, un message Telegram te donne le lien.
 * - `npm run apec` déclenche une collecte tout de suite.
 *
 * Le serveur n'écoute que sur 127.0.0.1 et refuse les requêtes venant d'une page web (seule l'extension est acceptée).
 */
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { execFile } from "node:child_process";
import { sql, getSetting, setSetting } from "../lib/db";
import { env } from "../lib/env";
import { sendText } from "../notify/telegram";
import type { Source } from "../lib/types";
import { isKnown, runSource } from "./pipeline";
import {
  KEYWORDS,
  PAGE_SIZE,
  SEARCH_URL,
  detailPath,
  detailText,
  keepResult,
  searchBody,
  searchWindow,
  toRawJob,
  type ApecDetail,
  type ApecResult,
} from "../sources/apec";

export const BRIDGE_PORT = 3101;
/** Heures de collecte (heure de Paris) */
const APEC_SLOTS: Array<[number, number]> = [
  [9, 30],
  [18, 0],
];
/** Pas de nouvelle collecte si la dernière date de moins de 2 h (ex : lancée à la main juste avant) */
const MIN_GAP_MS = 2 * 3600_000;
const REMIND_AFTER_MS = 20 * 60_000;
const MAX_BODY = 5 * 1024 * 1024;

const log = (msg: string) => console.log(`[${new Date().toLocaleTimeString("fr-FR")}] ${msg}`);

async function isSeeding() {
  const [r] = await sql<{ seeded: boolean }[]>`select seeded from source_runs where source = 'apec'`;
  return !r?.seeded;
}

const isDue = async () => Boolean(await getSetting("apec_due_since"));

// ── Requêtes de l'extension ────────────────────────────────────────────────────

async function plan() {
  const seeding = await isSeeding();
  const { since, maxPages } = searchWindow(seeding);
  return {
    due: await isDue(),
    since,
    maxPages,
    pageSize: PAGE_SIZE,
    detailPrefix: detailPath(""),
    searches: KEYWORDS.map((kw) => ({ label: kw, body: searchBody(kw, 0) })),
  };
}

function cleanResults(v: unknown): ApecResult[] {
  if (!Array.isArray(v)) return [];
  return v.filter(
    (r): r is ApecResult => r && typeof r === "object" && typeof r.numeroOffre === "string" && typeof r.intitule === "string",
  );
}

/** Offres pertinentes pas encore en base (ou sans description) : celles dont l'extension doit charger le détail */
async function filter(body: { results?: unknown }) {
  const { since } = searchWindow(await isSeeding());
  const needDetail: string[] = [];
  for (const r of cleanResults(body.results)) {
    if (keepResult(r, since) && !(await isKnown("apec", r.numeroOffre))) needDetail.push(r.numeroOffre);
  }
  return { needDetail };
}

async function ingest(body: { results?: unknown; details?: unknown }) {
  const results = cleanResults(body.results);
  const details = (body.details && typeof body.details === "object" ? body.details : {}) as Record<string, ApecDetail>;
  const source: Source = {
    id: "apec",
    label: "APEC (navigateur)",
    intervalMin: 0,
    enabled: () => true,
    async fetch(ctx) {
      const { since } = searchWindow(ctx.seeding);
      return results
        .filter((r) => keepResult(r, since))
        .map((r) => toRawJob(r, details[r.numeroOffre] ? detailText(details[r.numeroOffre]) : null));
    },
  };
  const r = await runSource(source);
  if (r.error) throw new Error(r.error);
  await setSetting("apec_due_since", "");
  await setSetting("apec_last_collect", new Date().toISOString());
  return { relevant: r.count, inserted: r.inserted };
}

// ── Serveur HTTP ───────────────────────────────────────────────────────────────

function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => {
      size += c.length;
      if (size > MAX_BODY) {
        reject(new Error("corps trop gros"));
        req.destroy();
      } else chunks.push(c);
    });
    req.on("end", () => {
      try {
        resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {});
      } catch {
        reject(new Error("JSON invalide"));
      }
    });
    req.on("error", reject);
  });
}

function send(res: ServerResponse, status: number, data: unknown, origin?: string) {
  res.writeHead(status, {
    "Content-Type": "application/json",
    ...(origin ? { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Headers": "Content-Type" } : {}),
  });
  res.end(JSON.stringify(data));
}

async function handle(req: IncomingMessage, res: ServerResponse) {
  const origin = req.headers.origin;
  // Une page web (n'importe quel site ouvert dans ton navigateur) ne doit pas pouvoir écrire dans ta base
  if (origin && !origin.startsWith("chrome-extension://")) return send(res, 403, { error: "origine refusée" });
  if (req.method === "OPTIONS") return send(res, 204, {}, origin);

  const path = (req.url ?? "").split("?")[0];
  try {
    if (req.method === "GET" && path === "/apec/plan") return send(res, 200, await plan(), origin);
    if (req.method === "POST" && path === "/apec/filter") return send(res, 200, await filter(await readJson(req)), origin);
    if (req.method === "POST" && path === "/apec/ingest") return send(res, 200, await ingest(await readJson(req)), origin);
    // Collecte immédiate (npm run apec)
    if (req.method === "POST" && path === "/apec/request") {
      await requestApecCollect(true);
      return send(res, 200, { ok: true }, origin);
    }
    if (req.method === "POST" && path === "/apec/log") {
      const { message } = await readJson(req);
      log(`⚠️ APEC (navigateur) : ${String(message).slice(0, 200)}`);
      return send(res, 200, {}, origin);
    }
    return send(res, 404, { error: "introuvable" }, origin);
  } catch (e) {
    return send(res, 500, { error: (e as Error).message }, origin);
  }
}

// ── Planification ──────────────────────────────────────────────────────────────

function openInBrowser() {
  if (process.platform !== "darwin") return false;
  const args = env.apecBrowser ? ["-a", env.apecBrowser, SEARCH_URL] : [SEARCH_URL];
  execFile("open", args, (e) => e && log(`⚠️ APEC : impossible d'ouvrir le navigateur (${e.message})`));
  return true;
}

async function remind() {
  await sendText(
    "🔎 <b>Collecte APEC en attente</b>\nOuvre la page APEC <b>sur ton Mac</b> (là où l'extension est installée) : " +
      "la collecte se lance toute seule, passe juste la vérification si elle s'affiche.",
    { reply_markup: { inline_keyboard: [[{ text: "Ouvrir APEC", url: SEARCH_URL }]] } },
  ).catch(() => {});
}

/** Demande une collecte : la page APEC s'ouvre dans le navigateur, l'extension fait le reste. `force` ignore l'écart minimal. */
export async function requestApecCollect(force = false) {
  const last = await getSetting("apec_last_collect");
  if (!force && last && Date.now() - new Date(last).getTime() < MIN_GAP_MS) {
    log("APEC : collecte récente, créneau ignoré");
    return;
  }
  await setSetting("apec_due_since", new Date().toISOString());
  log("🔎 APEC : collecte demandée, ouverture de la page dans le navigateur");
  if (!openInBrowser()) return void (await remind());
  setTimeout(async () => {
    if (await isDue()) await remind();
  }, REMIND_AFTER_MS);
}

function parisNow() {
  return new Date(new Date().toLocaleString("en-US", { timeZone: "Europe/Paris" }));
}

export function startApecBridge() {
  const server = createServer((req, res) => void handle(req, res));
  server.on("error", (e) => log(`✗ Passerelle APEC : ${e.message} (port ${BRIDGE_PORT} déjà pris ?)`));
  server.listen(BRIDGE_PORT, "127.0.0.1", () =>
    log(`🌐 Passerelle APEC : http://127.0.0.1:${BRIDGE_PORT} — collectes à ${APEC_SLOTS.map(([h, m]) => `${h}h${m ? m : ""}`).join(" et ")}`),
  );

  setInterval(async () => {
    const now = parisNow();
    const minutes = now.getHours() * 60 + now.getMinutes();
    // créneau rattrapé pendant 1 h (worker redémarré, Mac sorti de veille…)
    const slot = APEC_SLOTS.find(([h, m]) => minutes >= h * 60 + m && minutes < h * 60 + m + 60);
    if (!slot) return;
    const key = `${now.toDateString()}-${slot[0]}:${slot[1]}`;
    if ((await getSetting("apec_last_slot")) === key) return;
    await setSetting("apec_last_slot", key);
    await requestApecCollect().catch((e) => log(`✗ APEC : ${(e as Error).message}`));
  }, 60_000);
}
