/**
 * APEC (offres cadres) via le service web qu'utilise le site apec.fr.
 *
 * Mode recommandé : l'extension navigateur (extension/apec + src/worker/apecBridge.ts) fait les requêtes
 * depuis ton vrai navigateur, deux fois par jour. Ce fichier fournit la logique commune (recherches, filtre, format).
 *
 * Mode cookie (ci-dessous, activé seulement si APEC_COOKIE est renseigné) : le worker interroge APEC lui-même.
 * Le site est protégé par DataDome : il faut le cookie `datadome` de ton navigateur.
 *   1. Ouvre apec.fr dans ton navigateur et fais une recherche d'offres.
 *   2. Outils de dev → Réseau → requête "rechercheOffre" → copie la valeur du cookie `datadome`.
 *   3. Mets-la dans .env : APEC_COOKIE=datadome=xxxx (ou l'en-tête Cookie complet, seul `datadome` est gardé).
 *   4. APEC_USER_AGENT doit être celui du navigateur d'où vient le cookie (DataDome vérifie la cohérence).
 * APEC renouvelle le cookie à chaque réponse : le worker garde la dernière version en base.
 * Quand il finit par expirer (403), une alerte Telegram te demande d'en recoller un.
 */
import type { RawJob, Source, SourceContext } from "../lib/types";
import { env } from "../lib/env";
import { getSetting, setSetting } from "../lib/db";
import { sendText } from "../notify/telegram";
import { HttpError, htmlToText, jitter } from "../lib/text";
import { isTitleRelevant } from "../scoring/score";

export const BASE = "https://www.apec.fr";
export const SEARCH_URL = `${BASE}/candidat/recherche-emploi.html/emploi`;
const LIEUX = ["13", "83", "34", "84"];
// Une recherche par mot-clé (la recherche sans mot-clé ne renvoie rien)
export const KEYWORDS = [
  "développeur",
  "fullstack",
  "devops",
  "chef de projet",
  "product owner",
  "intelligence artificielle",
  "automatisation",
  "no-code",
];
export const PAGE_SIZE = 50;

export interface ApecResult {
  numeroOffre: string;
  intitule: string;
  nomCommercial?: string;
  lieuTexte?: string;
  salaireTexte?: string;
  texteOffre?: string;
  datePublication?: string;
}

export interface ApecDetail {
  texteHtml?: string;
  texteHtmlProfil?: string;
  texteHtmlEntreprise?: string;
  competences?: Array<{ libelle?: string }>;
  enseigne?: string;
}

// ── Cookie DataDome ────────────────────────────────────────────────────────────

/** Ne garde que `datadome=…` (jamais la session de ton compte APEC) */
function datadomeFrom(raw: string): string | null {
  const m = raw.match(/(?:^|;\s*)datadome=([^;\s]+)/i);
  if (m) return `datadome=${m[1]}`;
  const v = raw.trim();
  return v && !v.includes("=") ? `datadome=${v}` : null;
}

let cookie: string | null = null;

async function loadCookie() {
  if (cookie) return cookie;
  const fromEnv = datadomeFrom(env.apecCookie);
  // Cookie renouvelé en base, tant que tu n'as pas collé un nouveau cookie dans .env
  const stored = (await getSetting("apec_cookie_src")) === fromEnv ? await getSetting("apec_cookie") : null;
  cookie = stored || fromEnv;
  return cookie;
}

async function rememberCookie(res: Response) {
  for (const c of res.headers.getSetCookie()) {
    const dd = datadomeFrom(c.split(";")[0]);
    if (dd && dd !== cookie) {
      cookie = dd;
      await setSetting("apec_cookie", dd);
      await setSetting("apec_cookie_src", datadomeFrom(env.apecCookie) ?? "");
    }
  }
}

async function apec<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method: body ? "POST" : "GET",
    headers: {
      "User-Agent": env.apecUserAgent,
      Accept: "application/json, text/plain, */*",
      "Accept-Language": "fr-FR,fr;q=0.9,en-US;q=0.8,en;q=0.7",
      Referer: SEARCH_URL,
      Cookie: (await loadCookie()) ?? "",
      ...(body ? { "Content-Type": "application/json", Origin: BASE } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(30_000),
  });
  // Sur un 403, DataDome renvoie un cookie de "challenge" : ne pas l'enregistrer à la place du tien
  if (res.ok) await rememberCookie(res);
  if (res.status === 403) throw new HttpError(403, "APEC 403 : cookie DataDome expiré ou refusé → recolle APEC_COOKIE dans .env");
  if (!res.ok) throw new HttpError(res.status, `APEC ${res.status} — ${path}`);
  return (await res.json()) as T;
}

/** Une seule alerte Telegram par cookie bloqué */
async function warnBlocked() {
  const src = datadomeFrom(env.apecCookie) ?? "";
  if ((await getSetting("apec_blocked_for")) === src) return;
  await setSetting("apec_blocked_for", src);
  await sendText(
    "🍪 <b>APEC bloqué</b> : le cookie DataDome a expiré.\n" +
      "Fais une recherche sur apec.fr, copie le cookie <code>datadome</code> de la requête <i>rechercheOffre</i> " +
      "dans <code>APEC_COOKIE</code> (.env), puis redémarre le worker.",
  ).catch(() => {});
}

// ── Recherche ──────────────────────────────────────────────────────────────────

export function searchBody(motsCles: string, startIndex: number) {
  return {
    lieux: LIEUX,
    fonctions: [],
    statutPoste: [],
    typesContrat: [],
    typesConvention: ["143684", "143685", "143686", "143687"],
    niveauxExperience: [],
    idsEtablissement: [],
    secteursActivite: [],
    typesTeletravail: [],
    idNomZonesDeplacement: [],
    positionNumbersExcluded: [],
    typeClient: "CADRE",
    sorts: [{ type: "DATE", direction: "DESCENDING" }],
    pagination: { range: PAGE_SIZE, startIndex },
    activeFiltre: true,
    pointGeolocDeReference: { distance: 0 },
    motsCles,
  };
}

export const detailPath = (numero: string) => `/cms/webservices/offre/public?numeroOffre=${encodeURIComponent(numero)}`;

/** Fenêtre de recherche : 7 jours au 1er passage, puis 3 (recouvrement volontaire, les doublons sont ignorés) */
export const searchWindow = (seeding: boolean) => ({
  since: Date.now() - (seeding ? 7 : 3) * 86400_000,
  maxPages: seeding ? 3 : 1,
});

/** Offre à garder : assez récente et titre pertinent */
export function keepResult(r: ApecResult, since: number) {
  const posted = r.datePublication ? new Date(r.datePublication) : null;
  return !(posted && posted.getTime() < since) && isTitleRelevant(r.intitule);
}

export function detailText(d: ApecDetail): string | null {
  const skills = (d.competences ?? []).map((c) => c.libelle).filter(Boolean).join(", ");
  return (
    [htmlToText(d.texteHtml), htmlToText(d.texteHtmlProfil), skills && `Compétences : ${skills}`, htmlToText(d.texteHtmlEntreprise)]
      .filter(Boolean)
      .join("\n\n") || null
  );
}

export function toRawJob(r: ApecResult, description: string | null): RawJob {
  return {
    source: "apec",
    externalId: r.numeroOffre,
    url: `${BASE}/candidat/recherche-emploi.html/emploi/detail-offre/${r.numeroOffre}`,
    title: r.intitule,
    company: r.nomCommercial ?? null,
    location: r.lieuTexte ?? null,
    description,
    salaryText: r.salaireTexte ?? null,
    postedAt: r.datePublication ? new Date(r.datePublication) : null,
  };
}

async function fetchDetail(numero: string): Promise<string | null> {
  return detailText(await apec<ApecDetail>(detailPath(numero)));
}

export const apecSource: Source = {
  id: "apec",
  label: "APEC",
  // 60 min : moins de requêtes, pour que le cookie DataDome tienne plus longtemps
  intervalMin: 60,
  enabled: () => Boolean(env.apecCookie),
  async fetch(ctx: SourceContext) {
    const { since, maxPages } = searchWindow(ctx.seeding);
    const found = new Map<string, ApecResult>();
    try {
      for (const kw of KEYWORDS) {
        for (let page = 0; page < maxPages; page++) {
          const { resultats = [] } = await apec<{ resultats?: ApecResult[] }>(
            "/cms/webservices/rechercheOffre",
            searchBody(kw, page * PAGE_SIZE),
          );
          for (const r of resultats) if (!found.has(r.numeroOffre)) found.set(r.numeroOffre, r);
          await jitter(1500, 3500);
          const last = resultats.at(-1)?.datePublication;
          if (resultats.length < PAGE_SIZE || (last && new Date(last).getTime() < since)) break;
        }
      }
    } catch (e) {
      if (e instanceof HttpError && e.status === 403) await warnBlocked();
      throw e;
    }
    await setSetting("apec_blocked_for", ""); // cookie OK → une prochaine expiration sera signalée

    const out: RawJob[] = [];
    for (const r of found.values()) {
      if (!keepResult(r, since)) continue;
      let description: string | null = null;
      if (!(await ctx.isKnown("apec", r.numeroOffre))) {
        try {
          description = await fetchDetail(r.numeroOffre);
        } catch (e) {
          ctx.log(`  ⚠️ APEC détail ${r.numeroOffre} : ${(e as Error).message}`);
          if (e instanceof HttpError && e.status === 403) {
            await warnBlocked();
            break; // bloqué : on garde ce qui est déjà récupéré, le reste reviendra au prochain passage
          }
        }
        await jitter(1500, 3000);
      }
      out.push(toRawJob(r, description));
    }
    return out;
  },
};
