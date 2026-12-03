/**
 * Welcome to the Jungle via ses sitemaps publics (le canal prévu pour les robots, cf. robots.txt).
 * La recherche du site (`/jobs?query=…`) est interdite aux robots : on ne l'utilise pas.
 *
 * 1. Les 9 sitemaps "job-listings" (~90 000 offres, régénérés une fois par jour) donnent l'URL et la date de modif.
 *    L'URL contient le titre et la ville : `/fr/companies/<boîte>/jobs/<titre>_<ville>[_<réf>]`.
 * 2. Tri sans rien télécharger : titre pertinent + modifiée récemment + ville dans ta région.
 * 3. Page de chaque nouvelle offre : JSON-LD JobPosting (titre, entreprise, lieu, date, description)
 *    + mentions "Télétravail : …" et "Salaire : …".
 * WTTJ a un anti-bot (réponse 202 + page de vérification) qui se déclenche vite : rythme lent (~1 page / 20 s),
 * pages de ta région seulement (le télétravail total est couvert par LinkedIn et les boards remote),
 * et pause de 3 h dès qu'il se déclenche.
 */
import { gunzipSync } from "node:zlib";
import type { RawJob, Source, SourceContext, WorkMode } from "../lib/types";
import { BROWSER_UA, HttpError, htmlToText, decodeEntities, jitter } from "../lib/text";
import { isTitleRelevant, scoreJob } from "../scoring/score";

const BASE = "https://www.welcometothejungle.com";
const SITEMAP_INDEX = `${BASE}/sitemaps/index.xml.gz`;

/** Villes de ta zone, par département (slug de l'URL WTTJ) : seules leurs pages sont chargées */
const DEPARTMENTS: Record<string, string[]> = {
  "Bouches-du-Rhône": [
    "marseille", "aix-en-provence", "aix", "aubagne", "la-ciotat", "vitrolles", "marignane", "salon-de-provence", "martigues",
    "istres", "arles", "gardanne", "gemenos", "rousset", "meyreuil", "cassis", "allauch", "plan-de-cuques", "les-pennes-mirabeau",
    "cabries", "bouc-bel-air", "venelles", "fos-sur-mer", "chateaurenard", "tarascon", "septemes-les-vallons", "simiane-collongue",
  ],
  Var: [
    "toulon", "la-seyne-sur-mer", "hyeres", "la-garde", "six-fours-les-plages", "frejus", "draguignan", "brignoles", "saint-raphael",
    "ollioules", "la-valette-du-var", "sanary-sur-mer",
  ],
  "Hérault": [
    "montpellier", "lattes", "perols", "castelnau-le-lez", "mauguio", "saint-jean-de-vedas", "beziers", "sete", "lunel",
    "baillargues", "juvignac", "grabels", "saint-clement-de-riviere", "clapiers", "jacou", "le-cres",
  ],
  Vaucluse: ["avignon", "pertuis", "carpentras", "cavaillon", "orange", "le-pontet"],
};
const CITY_DEPT = new Map(Object.entries(DEPARTMENTS).flatMap(([d, cities]) => cities.map((c) => [c, d] as const)));
/** "marseille-8e-arrondissement" → Bouches-du-Rhône */
const deptOf = (city: string) => CITY_DEPT.get(city) ?? (/^marseille/.test(city) ? "Bouches-du-Rhône" : null);
const pretty = (slug: string) => slug.replace(/-/g, " ").replace(/(^|\s)\S/g, (c) => c.toUpperCase());

/** Pages chargées au maximum par passage (le reste passe au tour suivant) */
const MAX_PAGES = 60;
/** Pause après un blocage anti-bot */
const BACKOFF_MS = 3 * 3600_000;
let backoffUntil = 0;

interface Entry {
  path: string; // "<boîte>/jobs/<slug>"
  lang: "fr" | "en";
  lastmod: number;
  title: string;
  city: string;
  company: string;
  /** département si la ville est dans ta zone, sinon null */
  dept: string | null;
}

// ── Sitemaps (avec cache ETag : un sitemap inchangé n'est pas re-téléchargé) ──

const cache = new Map<string, { etag: string; entries: Entry[] }>();

async function fetchXml(url: string, etag?: string): Promise<{ xml: string | null; etag: string }> {
  const res = await fetch(url, {
    headers: { "User-Agent": BROWSER_UA, ...(etag ? { "If-None-Match": etag } : {}) },
    signal: AbortSignal.timeout(60_000),
  });
  if (res.status === 304) return { xml: null, etag: etag! };
  if (!res.ok) throw new HttpError(res.status, `WTTJ ${res.status} — ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  // selon le serveur, le .gz est déjà décompressé par fetch (Content-Encoding) ou non
  const xml = (buf[0] === 0x1f && buf[1] === 0x8b ? gunzipSync(buf) : buf).toString("utf8");
  return { xml, etag: res.headers.get("etag") ?? "" };
}

/** "developpeur-fullstack-h-f_marseille_ABC123" → titre "developpeur fullstack h f", ville "marseille" */
function parseSlug(slug: string) {
  const [t, city = ""] = slug.split("_");
  return { title: t.replace(/-/g, " "), city: city.toLowerCase() };
}

function parseSitemap(xml: string): Entry[] {
  const out: Entry[] = [];
  const re = /<loc>https:\/\/www\.welcometothejungle\.com\/(fr|en)\/companies\/([^<]+?)<\/loc>\s*<lastmod>([^<]+)<\/lastmod>/g;
  for (const [, lang, path, lastmod] of xml.matchAll(re)) {
    const slug = path.split("/jobs/")[1];
    if (!slug) continue;
    const { title, city } = parseSlug(slug);
    const company = path.split("/")[0].replace(/-\d+$/, "").replace(/-/g, " ");
    out.push({ path, lang: lang as "fr" | "en", lastmod: Date.parse(lastmod), title, city, company, dept: deptOf(city) });
  }
  return out;
}

/** Les sitemaps ne changent qu'une fois par jour : on les garde 6 h (moins de requêtes = moins d'anti-bot) */
const SITEMAP_TTL_MS = 6 * 3600_000;
let listed: { at: number; entries: Entry[] } | null = null;

async function listEntries(ctx: SourceContext): Promise<Entry[]> {
  if (listed && Date.now() - listed.at < SITEMAP_TTL_MS) return listed.entries;
  const { xml } = await fetchXml(SITEMAP_INDEX);
  const urls = [...(xml ?? "").matchAll(/<loc>([^<]*job-listings[^<]*)<\/loc>/g)].map((m) => m[1]);
  if (!urls.length) throw new Error("WTTJ : aucun sitemap d'offres dans l'index");
  const byPath = new Map<string, Entry>();
  for (const url of urls) {
    const cached = cache.get(url);
    const { xml: body, etag } = await fetchXml(url, cached?.etag);
    const entries = body === null ? cached!.entries : parseSitemap(body);
    if (body !== null) cache.set(url, { etag, entries });
    // même offre en fr et en en : on garde la version française
    for (const e of entries) {
      const prev = byPath.get(e.path);
      if (!prev || (prev.lang === "en" && e.lang === "fr")) byPath.set(e.path, e);
    }
    await jitter(300, 800);
  }
  ctx.log(`  WTTJ : ${byPath.size} offres dans les sitemaps`);
  listed = { at: Date.now(), entries: [...byPath.values()] };
  return listed.entries;
}

// ── Page d'une offre ──────────────────────────────────────────────────────────

interface JsonLdJob {
  "@type"?: string;
  title?: string;
  datePosted?: string;
  description?: string;
  hiringOrganization?: { name?: string };
  jobLocation?: Array<{ address?: { addressLocality?: string; addressRegion?: string; addressCountry?: string } }>;
  jobLocationType?: string;
  baseSalary?: { currency?: string; value?: { minValue?: number; maxValue?: number; value?: number; unitText?: string } };
}

function jsonLd(html: string): JsonLdJob | null {
  for (const m of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g)) {
    try {
      const d = JSON.parse(m[1]);
      for (const x of Array.isArray(d) ? d : [d]) if (x?.["@type"] === "JobPosting") return x as JsonLdJob;
    } catch {
      /* bloc JSON-LD invalide : on passe au suivant */
    }
  }
  return null;
}

/** Libellé visible sur la page : "Télétravail : total", "Salaire : 45K à 55K €"… */
function label(html: string, name: string): string | null {
  const m = html.match(new RegExp(`${name}\\s*(?:&nbsp;|\\u00a0)?:\\s*(?:&nbsp;|\\u00a0)?([^<]{1,80})`, "i"));
  const v = m ? decodeEntities(m[1]).replace(/\s+/g, " ").trim() : null;
  return v && !/non sp[ée]cifi[ée]/i.test(v) ? v : null;
}

function workModeFrom(remote: string | null, ld: JsonLdJob): WorkMode {
  if (ld.jobLocationType === "TELECOMMUTE") return "remote";
  if (!remote) return "unknown";
  if (/total|full/i.test(remote)) return "remote";
  if (/fr[ée]quent|partiel|hybrid/i.test(remote)) return "hybrid";
  if (/occasionnel|non autoris|aucun/i.test(remote)) return "onsite";
  return "unknown";
}

async function fetchJob(e: Entry): Promise<RawJob | null> {
  const url = `${BASE}/${e.lang}/companies/${e.path}`;
  const res = await fetch(url, {
    headers: { "User-Agent": BROWSER_UA, Accept: "text/html,application/xhtml+xml", "Accept-Language": "fr-FR,fr;q=0.9,en;q=0.8" },
    signal: AbortSignal.timeout(30_000),
  });
  if (res.status === 404 || res.status === 410) return null; // offre retirée
  // 202 = page de vérification anti-bot (pas l'offre)
  if (res.status !== 200) throw new HttpError(res.status, `WTTJ ${res.status} (anti-bot)`);
  const html = await res.text();
  const ld = jsonLd(html);
  if (!ld?.title) throw new HttpError(202, "WTTJ : page sans offre (anti-bot ?)");
  const place = ld.jobLocation?.[0]?.address;
  const remote = label(html, "T[ée]l[ée]travail");
  const mode = workModeFrom(remote, ld);
  const v = ld.baseSalary?.value;
  const min = v?.minValue ?? v?.value ?? null;
  const max = v?.maxValue ?? v?.value ?? null;
  const unit = (v?.unitText ?? "").toUpperCase();
  return {
    source: "wttj",
    externalId: e.path,
    url,
    title: decodeEntities(ld.title),
    company: ld.hiringOrganization?.name ?? null,
    location:
      [place?.addressLocality, place?.addressRegion, place?.addressCountry === "FR" ? "France" : place?.addressCountry]
        .filter(Boolean)
        .join(", ") || (mode === "remote" ? "Remote" : null),
    workMode: mode,
    description: [htmlToText(ld.description), remote && `Télétravail : ${remote}`].filter(Boolean).join("\n\n") || null,
    salaryMin: min,
    salaryMax: max,
    salaryCurrency: ld.baseSalary?.currency ?? null,
    salaryPeriod: min ? (unit === "MONTH" ? "month" : unit === "DAY" ? "day" : unit === "HOUR" ? "hour" : "year") : null,
    salaryText: label(html, "Salaire"),
    postedAt: ld.datePosted ? new Date(ld.datePosted) : null,
  };
}

/** Score provisoire à partir de l'URL seule (sans description) */
function preScore(e: Entry) {
  return scoreJob({
    source: "wttj",
    externalId: e.path,
    url: "",
    title: e.title,
    company: e.company,
    location: `${pretty(e.city)}, ${e.dept}, France`,
    description: null,
    postedAt: null,
  });
}

export const wttj: Source = {
  id: "wttj",
  label: "Welcome to the Jungle",
  // les sitemaps ne changent qu'une fois par jour ; passages horaires = rattrapage des offres au-delà du plafond
  intervalMin: 60,
  enabled: () => true,
  async fetch(ctx) {
    if (Date.now() < backoffUntil) {
      ctx.log("  ⏸ WTTJ en pause (anti-bot récent)");
      return [];
    }
    const since = Date.now() - (ctx.seeding ? 3 : 2) * 86400_000;
    const entries = await listEntries(ctx);
    // Pré-tri sans requête : le scoring tourne sur ce que dit l'URL (titre, entreprise, ville).
    // On écarte les exclusions (senior hors profil, stage, entreprise bannie…) et les titres hors de tes métiers,
    // puis on lit d'abord les meilleurs titres (le plafond par passage tombe sur les moins bons).
    const inZone = entries.filter((e) => e.dept && e.lastmod >= since && isTitleRelevant(e.title));
    const candidates = inZone
      .map((e) => ({ e, pre: preScore(e) }))
      .filter(({ pre }) => !pre.excluded && pre.details.titlePts > 0)
      .sort((a, b) => b.pre.score - a.pre.score || b.e.lastmod - a.e.lastmod)
      .map(({ e }) => e);

    const todo: Entry[] = [];
    for (const e of candidates) {
      if (todo.length >= MAX_PAGES) break;
      if (!(await ctx.isKnown("wttj", e.path))) todo.push(e);
    }
    ctx.log(`  WTTJ : ${inZone.length} titres pertinents dans ta zone, ${candidates.length} après pré-tri, ${todo.length} nouvelles pages à lire`);

    const out: RawJob[] = [];
    if (todo.length) await jitter(20_000, 40_000); // pas de page juste après les sitemaps
    for (const e of todo) {
      try {
        const job = await fetchJob(e);
        if (job && isTitleRelevant(job.title)) out.push(job);
      } catch (err) {
        if (err instanceof HttpError && [202, 403, 429].includes(err.status)) {
          // anti-bot : on s'arrête, ce qui est déjà lu est gardé
          backoffUntil = Date.now() + BACKOFF_MS;
          ctx.log(`  ⚠️ ${err.message} → pause de 3 h (${out.length} offres gardées)`);
          if (!out.length) throw err;
          break;
        }
        ctx.log(`  ⚠️ WTTJ ${e.path} : ${(err as Error).message}`);
      }
      await jitter(15_000, 25_000);
    }
    return out;
  },
};
