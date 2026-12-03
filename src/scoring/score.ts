/**
 * Scoring déterministe (sans LLM), sur 100 :
 *   Titre        45  (titre très aligné 45 / compatible 25)
 *   Compétences  25  (somme des poids des compétences trouvées, plafonnée)
 *   Localisation 20  (Bouches-du-Rhône, hybride Toulon/Montpellier, remote Europe/monde)
 *   Salaire      10  (inconnu 5, ≥ plancher 7, ≥ bon salaire 10)
 *   − pénalités (stack non maîtrisée, niveau direction, expérience demandée, langue…)
 * Chaque offre est scorée pour chaque catégorie ; on garde la meilleure.
 */
import {
  TRACKS,
  LOCATIONS,
  REMOTE_OK_REGIONS,
  REMOTE_RESTRICTED,
  REMOTE_RESTRICTED_DESC,
  REMOTE_RESTRICTED_ALLOWS_ME,
  REMOTE_RESTRICTED_COMPANIES,
  SALARY,
  GLOBAL_PENALTIES,
  EMPLOYER_TYPE,
  UNPAID_DESC,
  TECH_DICT,
  TITLE_OFF_TECH_PTS,
  UNKNOWN_LANGUAGES,
  UNKNOWN_LANGUAGE_MENTION_PTS,
  MY_LANGUAGES,
  HARD_EXCLUDE_TITLE,
  BANNED_COMPANIES,
  CORE_TOOLS_NOT_MASTERED,
  PORTUGUESE_OFFER,
  EXPERIENCE,
  SENIOR_TITLE,
  VERY_SENIOR_TITLE,
  LEAD_EXPERIENCE,
  PRESALES_EXPERIENCE,
  COMMERCIAL_ACCOUNT,
  VENDOR_ECOSYSTEMS,
  VENDOR_MENTION_PTS,
  EDUCATION,
  FRESHNESS,
  PRIORITY,
  type TrackId,
} from "../../config/profile";
import type { RawJob, WorkMode, Zone, SalaryPeriod } from "../lib/types";
import { stripAccents } from "../lib/text";
import { MY_SKILLS } from "../../config/letters";

export interface ScoreDetails {
  titlePts: number;
  skillsPts: number;
  matchedSkills: string[];
  /** compétences du métier trouvées dans l'offre, avec leurs points */
  skillHits?: Array<{ label: string; pts: number }>;
  /** compétences du métier absentes de l'offre (points non obtenus) */
  skillMisses?: Array<{ label: string; pts: number }>;
  /** technologies demandées par l'offre qui ne sont pas dans ton profil */
  offTechs?: string[];
  locationPts: number;
  locationNote: string;
  salaryPts: number;
  salaryNote: string;
  penalties: Array<{ label: string; pts: number }>;
  experienceYears: number | null;
  alternatives: Array<{ track: TrackId; score: number }>;
  partialDescription: boolean;
}

export interface ScoreResult {
  score: number;
  track: TrackId | null;
  trackLabel: string | null;
  cv: string | null;
  priority: "P1" | "P2" | "P3" | null;
  excluded: boolean;
  exclusionReason: string | null;
  workMode: WorkMode;
  zone: Zone;
  salaryMinEur: number | null;
  salaryMaxEur: number | null;
  details: ScoreDetails;
}

const anyRe = (list: readonly string[]) =>
  new RegExp(list.map((x) => `(?:^|[^a-z\u00e0-\u00ff])(?:${x})(?:[^a-z\u00e0-\u00ff]|$)`).join("|"), "i");
const STRICT_REMOTE_OK = /(worldwide|anywhere|global|europe|european|emea|\beu\b|france|\bcet\b|international)/i;
const HOME_RE = anyRe(LOCATIONS.home);
const NEAR_RE = anyRe(LOCATIONS.near);
const FRANCE_RE =
  /france|paris|lyon|lille|bordeaux|nantes|toulouse|nice|sophia|rennes|strasbourg|grenoble|[iî]le[- ]de[- ]france|hauts[- ]de[- ]seine|^\d{2} ?- |\b(75|92|93|94|69|33|31|44|59|06)\d{3}\b|provence|occitanie|auvergne|bretagne|normandie|nouvelle[- ]aquitaine/i;
const FOREIGN_RE =
  /united states|usa|\bus\b|u\.s\.|canada|united kingdom|\buk\b|england|london|germany|deutschland|berlin|munich|spain|madrid|barcelona|netherlands|amsterdam|ireland|dublin|poland|portugal|lisbon|india|bangalore|brazil|mexico|australia|japan|tokyo|singapore|sweden|stockholm|italy|milan|switzerland|zurich|belgium|brussels|austria|denmark|norway|finland|israel|tel aviv|korea|china|philippines|argentina|colombia|new york|san francisco|seattle|austin|boston|chicago|los angeles|denver|toronto|vancouver|\b(ca|ny|wa|tx|ma|co|il|ga|fl)\b(,|$)/i;

/** Région étrangère citée dans le TITRE ("TCSM - Americas", "Federal Solutions Architect"…) */
const TITLE_FOREIGN_REGION =
  /(^|[^a-z])(americas|amer|namer|north america|us|usa|united states|canada|latam|apac|anz|uk|united kingdom|japan|india|australia|singapore|brazil|mexico|germany|dach|nordics|benelux|spain|italy|portugal|poland|romania|bulgaria|serbia|croatia|greece|hungary|czechia|czech republic|ukraine|turkey|baltics|estonia|latvia|lithuania|south africa|nigeria|kenya|egypt|pakistan|philippines|vietnam|indonesia|malaysia|argentina|colombia|chile|costa rica|new zealand|federal|fedramp|public sector|us gov(ernment)?)([^a-z]|$)/i;

/** "Remote Eligible in Bulgaria", "Remote only in Spain" : le remote est limité à ce pays, même si la source affiche "Anywhere" */
const TITLE_REMOTE_IN = /remote(?:[- ]eligible)?(?: only)? in ([^)\]|,;–—]+)/i;

const REMOTE_RE =
  /\b(full[- ]?remote|fully remote|100 ?% (remote|t[ée]l[ée]travail)|remote[- ]first|work from anywhere|t[ée]l[ée]travail (total|complet|int[ée]gral|100)|en remote|remote)\b/i;
const HYBRID_RE =
  /\b(hybrid|hybride|t[ée]l[ée]travail partiel|\d ?(jours?|j) ?(de )?(t[ée]l[ée]travail|tt)|t[ée]l[ée]travail \(?\d ?jours?|tt partiel|remote partiel|flex office|partial remote)\b/i;

/** Présence obligatoire au bureau mentionnée dans la description */
const N = "(\\d|one|two|three|un|une|deux|trois)";
/** Remote partiel / présence au bureau imposée → hybride */
export const OFFICE_DAYS_RE = new RegExp(
  [
    `\\b${N} ?(à ${N} )?(?:jours?|j\\b) ?(par semaine |\\/ ?semaine |\\/ ?sem\\.? )?(sur site|au bureau|en pr[ée]sentiel|dans nos locaux)`,
    // "3j/semaine Paris 9e", "2 jours par semaine à Lyon" (pas "disponibilité 4 jours par semaine")
    `\\b${N} ?(?:jours?|j\\b) ?(\\/|par) ?(semaine|sem\\b)\\.? ?(à |a |au |aux |dans |sur |en )?(nos |les |le |la |notre )?(bureaux?|locaux|site|pr[ée]sentiel|si[eè]ge|paris|lyon|marseille|aix|lille|nantes|bordeaux|toulouse|montpellier|nice|rennes|strasbourg|grenoble|sophia)`,
    `\\b${N} ?days? (a|per|each) week (in|at|from) (the |our )?office`,
    `\\b${N} (remote|wfh|home ?office) days?`,
    `\\b${N} days? (of )?(remote|wfh|work from home|home ?office)( work)?( per| a| each)? ?(week)?`,
    `\\b${N} ?(?:jours?|j\\b) ?(de )?(t[ée]l[ée]travail|tt\\b)`,
    `\\bt[ée]l[ée]travail ?[:(]? ?(de )?${N}( ?(à|-|ou) ?${N})? ?(?:jours?|j\\b)`,
    // "au bureau 3 jours par semaine", "présentiel : 2 à 3 jours"
    `\\b(sur site|au bureau|en pr[ée]sentiel|dans nos locaux|pr[ée]sentiel) ?[:(]? ?${N} ?(à ${N} )?(?:jours?|j\\b)`,
    `\\b${N} days? (at|in) (the |our )?office`,
    // "in the office at least three days per week", "hybrid working policy"
    `\\b(in|at|from) (the |our |an? )?(office|offices|hub)s? (at least |a minimum of |minimum |for )?${N} days?`,
    `\\bhybrid (working |work )?(policy|model|set-?up|schedule|environment|arrangement)\\b`,
    // "4 days on-site per week", "3 days a week on site", "2 days in-office"
    `\\b${N} days? (on[- ]?site|in[- ]office|in[- ]person)\\b`,
    `\\b${N} days? (a|per|each) week (on[- ]?site|in[- ]office|in[- ]person)\\b`,
    `\\bbased ${N} days? (at|in)`,
    `\\bt[ée]l[ée]travail (partiel|${N} ?jours?)`,
    `\\boffice[- ]first\\b`,
    // remote "accepté" mais pas la règle
    `\\bremote[- ]friendly\\b`,
    `\\b${N} (months?|weeks?|mois|semaines?) (per|a|par|each|chaque) (year|an|ann[ée]e)`,
    `\\bsome (positions|roles|jobs) (can|may) (even )?be (fully )?remote`,
    `\\bcertains postes (peuvent|sont) (m[eê]me )?(être )?(en )?(full|100 ?%)? ?(remote|t[ée]l[ée]travail)`,
    // remote "flexible / partiel / possible" = pas du full remote ("based in Paris with a flexible remote working policy")
    `\\b(flexible|partial|occasional) (remote|wfh|work from home|home ?office)\\b`,
    `\\bt[ée]l[ée]travail (flexible|possible|occasionnel|ponctuel|autoris[ée])`,
    `\\bpossibilit[ée] de t[ée]l[ée]travail`,
    `\\b(role|position|job|poste|team|[ée]quipe) (is |est )?(will be |sera )?bas(ed|[ée]e?) (in|at|à|a|dans|au sein de) (one of )?(our|the|nos|les|notre|le) (offices?|headquarters|hq|hub|locaux|bureaux?|si[èe]ge)\\b`,
    // "poste en CDI basé à Lyon", "This role is based in Paris"
    `\\b(role|position|job|poste|cdi|cdd)\\b[^.!?\\n]{0,30}\\bbas(ed|[ée]e?) (in|at|à|a|sur) (paris|lyon|london|londres|berlin|amsterdam|barcelona|madrid|munich|bordeaux|nantes|lille|toulouse|rennes|strasbourg|grenoble|nice|montpellier)\\b`,
    // "politique de télétravail" = télétravail partiel, pas full remote
    `\\bpolitique de t[ée]l[ée]travail\\b`,
    `\\bt[ée]l[ée]travail (partiel|hybride)\\b`,
    `\\bhybride\\b`,
    `\\bhybrid (work|model|role|position|setup|policy|organisation|organization)\\b`,
  ].join("|"),
  "i",
);
/** Présence au bureau à 100 % → sur site */
const ONSITE_STRONG_RE =
  /\b(100 ?% (on[- ]?site|in[- ]office|pr[ée]sentiel|sur site)|full[- ]time (in|on)[- ]?(the )?(office|site)|fully (on[- ]?site|in[- ]office)|(this|the) (role|position|job) is (fully )?(on[- ]?site|in[- ]office|in[- ]person)|no remote|pas de t[ée]l[ée]travail|poste en pr[ée]sentiel)\b/i;

/** Bureau mentionné MAIS remote explicitement ouvert ("based in Paris and may be considered for remote work") */
const REMOTE_OPEN_RE =
  /\b((may|can|could) be considered for (full[- ]?|fully )?remote|open to (fully |full[- ])?remote (candidates|work|applicants)|or (fully |full[- ])?remote\b|ou (en )?(full[- ]?)?remote\b|ou (en )?t[ée]l[ée]travail (complet|total|int[ée]gral))/i;

/**
 * Remote réellement ouvert dans l'annonce. Sert à confirmer le "remote" LinkedIn, qui ne vient que de notre requête :
 * "accord télétravail", "convaincus du télétravail", "télétravail jusqu'à 3 jours" ne suffisent pas (= hybride).
 */
const REMOTE_CONFIRMED_RE =
  /\b(full[- ]?remote|fully remote|100 ?% ?(en )?(remote|t[ée]l[ée]travail|[àa] distance)|full[- ]t[ée]l[ée]travail|t[ée]l[ée]travail (total|complet|int[ée]gral|[àa] 100 ?%)|remote[- ]first|work (remotely )?from anywhere|remote possible|remote (in|from|within|depuis|en) (france|europe|the eu|eu|anywhere)|(poste|mission|cdi|job|role|position) (est |is )?(en |a |100 ?% )?(full )?remote|en (full )?remote\b|remote (position|role|job|opportunity)|(totalement|enti[èe]rement) [àa] distance|(au bureau|sur site) ou [àa] distance, selon (vos|tes|ses) pr[ée]f[ée]rences)/i;
/** Localisation LinkedIn à l'échelle d'un pays / d'une région : le remote y est plausible sans être répété dans l'annonce */
const BROAD_LOCATION_RE = /^(france|eu|europe|european union|union europ[ée]enne|emea)$/i;

export function detectWorkMode(raw: RawJob): WorkMode {
  const descHead = (raw.description ?? "").slice(0, 10000);
  // Offre déclarée "remote" (filtre LinkedIn, ATS…) mais la description impose du bureau → on corrige
  if (raw.workMode === "remote") {
    if (ONSITE_STRONG_RE.test(descHead)) return "onsite";
    // "Hybrid Cloud Engineer" : le cloud, pas le télétravail
    const titleNoCloud = raw.title.replace(/hybrid[- ]cloud/gi, "");
    if (HYBRID_RE.test(titleNoCloud) || OFFICE_DAYS_RE.test(titleNoCloud)) return "hybrid";
    if (OFFICE_DAYS_RE.test(descHead) && !REMOTE_OPEN_RE.test(descHead)) return "hybrid";
    // LinkedIn : "remote" = hypothèse de la requête (f_WT ignoré). Rattachée à une ville sans remote confirmé
    // dans l'annonce, l'offre est en général hybride sur place (ex : Webnet Paris, "convaincus du télétravail")
    // → on lit le mode dans l'annonce comme pour une offre sans mode déclaré.
    if (raw.source === "linkedin" && raw.description && !BROAD_LOCATION_RE.test((raw.location ?? "").trim()) && !REMOTE_CONFIRMED_RE.test(descHead))
      return detectWorkMode({ ...raw, workMode: "unknown" });
  }
  // "hybride" LinkedIn = intention de notre requête (f_WT ignoré par l'API publique) : on lit l'annonce
  if (raw.workMode && raw.workMode !== "unknown" && !(raw.source === "linkedin" && raw.workMode === "hybrid")) return raw.workMode;
  const head = `${raw.title} ${raw.location ?? ""}`;
  if (HYBRID_RE.test(head)) return "hybrid";
  if (REMOTE_RE.test(head)) return "remote";
  const desc = (raw.description ?? "").slice(0, 6000);
  if (ONSITE_STRONG_RE.test(desc)) return "onsite";
  if (HYBRID_RE.test(desc) || OFFICE_DAYS_RE.test(desc)) return "hybrid";
  if (/\b(full[- ]?remote|fully remote|100 ?% (remote|t[ée]l[ée]travail)|t[ée]l[ée]travail (total|complet|int[ée]gral))\b/i.test(desc))
    return "remote";
  return "unknown";
}

/** Phrase de l'annonce qui réserve le remote à un autre pays (null si aucune, ou si la même phrase ouvre aussi l'Europe) */
function descRestriction(desc: string): string | null {
  for (const m of desc.matchAll(new RegExp(REMOTE_RESTRICTED_DESC, "gi"))) {
    const start = Math.max(desc.lastIndexOf(".", m.index!) + 1, desc.lastIndexOf("\n", m.index!) + 1);
    const endDot = desc.slice(m.index!).search(/[.\n]/);
    const sentence = desc.slice(start, endDot < 0 ? undefined : m.index! + endDot);
    if (!REMOTE_RESTRICTED_ALLOWS_ME.test(sentence)) return m[0].trim().slice(0, 80);
  }
  return null;
}

export function detectZone(location: string | null): Zone {
  if (!location || !location.trim()) return "unknown";
  if (HOME_RE.test(location)) return "home";
  if (NEAR_RE.test(location)) return "near";
  if (FRANCE_RE.test(location)) return "france";
  if (FOREIGN_RE.test(location)) return "foreign";
  // "Remote - Indonesia", "Remote (US)" : la région après "Remote" décide
  const region = location.trim().match(/^remote\s*[-–—:,(|/]\s*(.+?)\)?$/i);
  if (region && !/^remote\b/i.test(region[1])) return detectZone(region[1]);
  if (/^(remote|anywhere|worldwide|europe|emea|hybrid|hybride|t[ée]l[ée]travail)\b/i.test(location.trim())) return "unknown";
  return "foreign";
}

function scoreLocation(raw: RawJob, mode: WorkMode, zone: Zone): { pts: number; note: string; exclude?: string } {
  const loc = raw.location ?? "";
  const desc = (raw.description ?? "").slice(0, 8000);

  if (zone === "home") return { pts: 20, note: `Bouches-du-Rhône (${modeLabel(mode)})` };

  if (zone === "near") {
    if (mode === "hybrid" || mode === "remote") return { pts: 17, note: `Proche, ${modeLabel(mode)}` };
    return { pts: 8, note: "Proche mais sur site (pas d'hybride mentionné)" };
  }

  if (mode === "remote") {
    if (REMOTE_RESTRICTED.test(loc)) return { pts: 0, note: "", exclude: `Remote réservé à une autre zone (${loc})` };
    const companyZone = REMOTE_RESTRICTED_COMPANIES.find(([re]) => re.test((raw.company ?? "").trim()))?.[1];
    if (companyZone) return { pts: 0, note: "", exclude: `Remote ${raw.company} réservé à : ${companyZone}` };
    const remoteIn = raw.title.match(TITLE_REMOTE_IN)?.[1].trim();
    if (remoteIn && !STRICT_REMOTE_OK.test(remoteIn) && !FRANCE_RE.test(remoteIn))
      return { pts: 0, note: "", exclude: `Remote réservé à : ${remoteIn} (dans le titre)` };
    const titleRegion = raw.title.match(TITLE_FOREIGN_REGION);
    if (titleRegion && !STRICT_REMOTE_OK.test(raw.title))
      return { pts: 0, note: "", exclude: `Poste rattaché à une autre zone (${titleRegion[0].trim()})` };
    // Restriction explicite dans l'annonce, même si la source affiche "Anywhere"
    const restricted = descRestriction(desc);
    if (restricted) return { pts: 0, note: "", exclude: `Remote réservé à un autre pays (« ${restricted} »)` };
    const locOk = zone === "france" || STRICT_REMOTE_OK.test(loc) || (zone !== "foreign" && REMOTE_OK_REGIONS.test(loc));
    if (!locOk && REMOTE_RESTRICTED.test(`${loc} ${desc}`)) return { pts: 0, note: "", exclude: "Remote réservé à un autre pays" };
    if (!locOk && zone === "foreign") return { pts: 0, note: "", exclude: `Remote limité à : ${loc}` };
    // L'API publique LinkedIn ignore le filtre f_WT : le "remote" vient de notre requête, pas de l'offre.
    // Sans mention du remote dans l'annonce, une offre rattachée à une ville est en réalité sur site / hybride.
    if (raw.source === "linkedin" && !/(remote|t[ée]l[ée]travail|[àa] distance|home ?office|work from (home|anywhere))/i.test(desc)) {
      if (!/^(france|eu|europe|european union|union europ[ée]enne|emea)$/i.test(loc.trim()))
        return { pts: 0, note: "", exclude: `Remote non mentionné dans l'annonce : sans doute sur site / hybride (${loc})` };
      return { pts: 12, note: "Remote selon LinkedIn, non confirmé dans l'annonce" };
    }
    if (locOk) return { pts: 20, note: zone === "france" ? "Remote France" : `Remote (${loc || "monde"})` };
    return { pts: 12, note: "Remote, zone non précisée" };
  }

  if (zone === "france") return { pts: 0, note: "", exclude: `Sur site / hybride hors zone (${loc})` };
  if (zone === "foreign") return { pts: 0, note: "", exclude: `Étranger sur site (${loc})` };
  // Source "remote" (ex : We Work Remotely "Anywhere in the World") mais l'annonce impose du bureau, sans dire où :
  // ce bureau n'est pas dans ta zone, sauf si l'annonce cite Marseille / Aix
  if ((mode === "hybrid" || mode === "onsite") && /\b(remote|anywhere|worldwide)\b/i.test(loc) && !/\b(marseille|aix)\b/i.test(desc))
    return { pts: 0, note: "", exclude: `${mode === "hybrid" ? "Hybride" : "Sur site"} : bureau non précisé, hors de ta zone` };
  return { pts: 6, note: "Localisation inconnue" };
}

function modeLabel(m: WorkMode) {
  return { onsite: "sur site", hybrid: "hybride", remote: "remote", unknown: "mode non précisé" }[m];
}

// ───────────────────────── Salaire ─────────────────────────

const CURRENCY_TO_EUR: Record<string, number> = {
  EUR: 1,
  USD: SALARY.usdToEur,
  GBP: SALARY.gbpToEur,
  CHF: SALARY.chfToEur,
  CAD: 0.67,
};

function currencyCode(sym: string | null | undefined): string {
  if (!sym) return "EUR";
  const s = sym.toLowerCase();
  if (s.includes("$") || s.includes("usd")) return "USD";
  if (s.includes("£") || s.includes("gbp")) return "GBP";
  if (s.includes("chf")) return "CHF";
  if (s.includes("cad")) return "CAD";
  return "EUR";
}

function toAnnual(amount: number, period: SalaryPeriod): number {
  switch (period) {
    case "hour":
      return amount * 1600;
    case "day":
      return amount * 218;
    case "month":
      return amount * 12;
    default:
      return amount;
  }
}

/** Période explicite dans le contexte, sinon "year" si le montant est plausible en annuel, sinon null (montant ignoré) */
function guessPeriod(context: string, amount: number): SalaryPeriod | null {
  if (/(\/ ?h(ou)?r?\b|per hour|hourly|de l'heure|horaire|\/heure)/i.test(context)) return "hour";
  if (/(\/ ?day|per day|daily|par jour|\/jour|tjm|journalier)/i.test(context)) return "day";
  if (/(\/ ?mo(nth)?\b|per month|monthly|par mois|mensuel|\/mois)/i.test(context)) return "month";
  return amount >= 12000 ? "year" : null;
}

const MONEY_RE =
  /(?:(€|\$|£|usd|eur|gbp|chf|cad)\s?(\d{1,3}(?:[ ,. ]\d{3})+|\d+(?:[.,]\d+)?)(\s?k\b)?|(\d{1,3}(?:[ ,. ]\d{3})+|\d+(?:[.,]\d+)?)(\s?k)?\s?(k€|€|eur(?:os)?\b|usd\b|\$|£|gbp\b|chf\b))/gi;

function parseAmount(num: string, k: boolean): number {
  let n: number;
  if (/^\d+[.,]\d{1,2}$/.test(num)) n = parseFloat(num.replace(",", "."));
  else n = parseFloat(num.replace(/[ ,. ]/g, ""));
  return k ? n * 1000 : n;
}

/** Extrait une fourchette salariale annuelle en € depuis du texte libre */
const K_RANGE_RE = /(€|\$|£)?\s?(\d{2,3})\s?(?:k€?)?\s?(?:-|–|à|to)\s?(€|\$|£)?\s?(\d{2,3})\s?k\b\s?(€|eur|euros|\$|usd|£|gbp)?/i;
const NOT_SALARY_AFTER = /^\s?(m|mm|b|bn|million|billion|milliards?|millions?|users|clients|customers|employees)\b/i;

/** Extrait une fourchette salariale annuelle en € depuis du texte libre */
export function parseSalaryText(text: string | null | undefined): { min: number; max: number } | null {
  if (!text) return null;

  // "42-50k€", "$120k - $150k", "45 à 55K"
  const kr = text.match(K_RANGE_RE);
  if (kr) {
    const rate = CURRENCY_TO_EUR[currencyCode(kr[1] ?? kr[3] ?? kr[5])] ?? 1;
    const a = parseInt(kr[2], 10) * 1000 * rate;
    const b = parseInt(kr[4], 10) * 1000 * rate;
    if (a >= 15_000 && b <= 500_000 && a <= b) return { min: Math.round(a), max: Math.round(b) };
  }

  const found: Array<{ eur: number; idx: number }> = [];
  for (const m of text.matchAll(MONEY_RE)) {
    const idx = m.index ?? 0;
    if (NOT_SALARY_AFTER.test(text.slice(idx + m[0].length, idx + m[0].length + 12))) continue;
    const sym = m[1] ?? m[6];
    const num = m[2] ?? m[4];
    const isK = Boolean(m[3] ?? m[5]) || /k€/i.test(sym ?? "");
    if (!num) continue;
    const amount = parseAmount(num, isK);
    const ctx = text.slice(Math.max(0, idx - 40), idx + m[0].length + 40);
    const period = guessPeriod(ctx, amount);
    if (!period) continue;
    const annual = toAnnual(amount, period) * (CURRENCY_TO_EUR[currencyCode(sym)] ?? 1);
    if (annual >= 15_000 && annual <= 500_000) found.push({ eur: Math.round(annual), idx });
  }
  if (!found.length) return null;
  const first = found[0];
  const second = found.find((f) => f !== first && f.idx - first.idx < 60);
  const vals = second ? [first.eur, second.eur] : [first.eur];
  return { min: Math.min(...vals), max: Math.max(...vals) };
}

function resolveSalary(raw: RawJob): { min: number; max: number } | null {
  if (raw.salaryMin || raw.salaryMax) {
    const cur = CURRENCY_TO_EUR[(raw.salaryCurrency ?? "EUR").toUpperCase()] ?? 1;
    const lo = raw.salaryMin || raw.salaryMax!;
    const hi = raw.salaryMax || raw.salaryMin!;
    const period = raw.salaryPeriod ?? guessPeriod("", lo) ?? "year";
    const min = Math.round(toAnnual(lo, period) * cur);
    const max = Math.round(toAnnual(hi, period) * cur);
    if (max >= 15_000) return { min, max };
  }
  return parseSalaryText(raw.salaryText) ?? parseSalaryText((raw.description ?? "").slice(0, 15000));
}

function scoreSalary(sal: { min: number; max: number } | null): { pts: number; note: string; exclude?: string } {
  if (!sal) return { pts: 5, note: "Salaire non communiqué" };
  const k = (n: number) => `${Math.round(n / 1000)}k€`;
  const range = sal.min === sal.max ? k(sal.max) : `${k(sal.min)}–${k(sal.max)}`;
  if (sal.max < SALARY.minEur) return { pts: 0, note: range, exclude: `Salaire sous le plancher (${range})` };
  if (sal.max >= SALARY.goodEur) return { pts: 10, note: range };
  return { pts: 7, note: sal.min < SALARY.minEur ? `${range} (bas de fourchette < ${Math.round(SALARY.minEur / 1000)}k)` : range };
}

// ───────────────────────── Expérience ─────────────────────────

const EXP_RE =
  /(?:minimum|at least|au moins|min\.?)?\s*(?<!\d)(\d{1,2})\s*(?:\+|[-–—]\s*\d{1,2}|à\s*\d{1,2}|to\s*\d{1,2})?\s*\+?\s*(?:years?|yrs|ans|ann[ée]es)\b[^.\n]{0,40}?(?:exp[ée]rience|experience|exp\b|in |of |d'|de |dans|en |\bas |\bcomme |\ben tant qu)/gi;

/** "Fort de 55 ans d'expérience", "10 years of experience in the market" : l'âge de l'entreprise, pas une exigence */
const COMPANY_AGE = /\b(fort|forte|riche|depuis|nous avons|we have|founded|since)\s*(de\s*|plus de\s*|over\s*|more than\s*)?$/i;
/** Exigence en développement logiciel en général (et pas dans un domaine précis : IA, data, DevOps, produit…) */
const GENERAL_DEV = /\b(software|engineering|d[ée]veloppement|development|developer|d[ée]veloppeur|programming|programmation|full[- ]?stack|web|back[- ]?end|front[- ]?end|coding)\b/i;
const SPECIFIC_FIELD =
  /\b(ia|ai|ml|machine learning|genai|gen ai|llms?|data|devops|sre|cloud|infra\w*|product|produit|projets?|projects?|management|leadership|consulting|conseil|sales|pre-?sales|architect\w*)\b/i;

export type YearsRequirement = { years: number; general: boolean };

export function yearsRequirements(text: string): YearsRequirement[] {
  const out: YearsRequirement[] = [];
  for (const m of text.matchAll(EXP_RE)) {
    const n = parseInt(m[1], 10);
    if (n < 1 || n > 20) continue;
    if (COMPANY_AGE.test(text.slice(Math.max(0, m.index - 25), m.index + (m[0].length - m[0].trimStart().length)))) continue;
    const ctx = text.slice(m.index, m.index + m[0].length + 50);
    out.push({ years: n, general: GENERAL_DEV.test(ctx) && !SPECIFIC_FIELD.test(ctx) });
  }
  return out;
}

export function requiredYears(text: string): number | null {
  const all = yearsRequirements(text);
  return all.length ? Math.max(...all.map((r) => r.years)) : null;
}

/** Mots qui introduisent le profil recherché ("Are you an experienced…", "We are looking for a…", "Nous recherchons un…") */
const PROFILE_INTENT =
  /(looking for|seeking|searching for|hiring|are you|you are|you're|join us as|as an?|recherch\w*|recrut\w*|en tant que|poste de|profil)\W+(?:[\w'’-]+\W+){0,3}$/i;
const SENIOR_WORD = "senior|sr\\.?|confirm[ée]e?|exp[ée]riment[ée]e?";

/**
 * Poste senior demandé dans la description (pas seulement le titre) : "Are you an experienced Senior Scrum Master",
 * "nous recherchons un Product Owner senior". Seulement quand c'est le profil recherché,
 * pas "you'll work with senior product managers".
 */
export function seniorRoleInDescription(description: string, roleRe: RegExp): string | null {
  // avant le rôle : seulement senior / sr ("Expérience confirmée en production" n'est pas un poste senior)
  const before = new RegExp(`\\b(senior|sr\\.?)\\s+((?:[\\w/-]+\\s+){0,3}[\\w/-]+)`, "gi");
  for (const m of description.matchAll(before)) {
    if (roleRe.test(m[2]) && PROFILE_INTENT.test(description.slice(Math.max(0, m.index - 60), m.index))) return m[0];
  }
  const after = new RegExp(`((?:[\\w()/-]+\\s+){0,3}[\\w()/-]+)\\s+(${SENIOR_WORD})(?![a-z])`, "gi");
  for (const m of description.matchAll(after)) {
    const role = m[1].match(roleRe);
    if (!role) continue;
    const start = m.index + (role.index ?? 0);
    if (PROFILE_INTENT.test(description.slice(Math.max(0, start - 60), start) + " ")) return m[0];
  }
  return null;
}

/** Plus gros écart entre années demandées et ton expérience (devYears pour le dev en général, sinon celle du métier) */
function experienceGap(reqs: YearsRequirement[], trackYears: number): { gap: number; years: number; yours: number } | null {
  let worst: { gap: number; years: number; yours: number } | null = null;
  for (const r of reqs) {
    const yours = r.general ? Math.max(trackYears, EXPERIENCE.devYears) : trackYears;
    const gap = r.years - yours;
    if (gap > 0 && (!worst || gap > worst.gap)) worst = { gap, years: r.years, yours };
  }
  return worst;
}

// ───────────────────────── Langue de l'offre ─────────────────────────

const EN_WORDS = /\b(the|and|you|with|our|we|will|for|experience|team|are|your)\b/gi;
const FR_WORDS = /\b(le|la|les|et|vous|avec|nous|des|une|pour|équipe|expérience|est|sur)\b/gi;

export function offerLanguage(raw: RawJob): "fr" | "en" {
  const text = `${raw.title} ${(raw.description ?? "").slice(0, 3000)}`;
  const en = text.match(EN_WORDS)?.length ?? 0;
  const fr = text.match(FR_WORDS)?.length ?? 0;
  if (en === 0 && fr === 0) return /\b(h\/f|f\/h)\b|[éèàç]/i.test(raw.title) ? "fr" : "en";
  return en > fr ? "en" : "fr";
}

function pickCv(track: (typeof TRACKS)[number], title: string, lang: "fr" | "en"): string {
  const rule = track.cvByTitle?.find(([re]) => re.test(title));
  if (rule) return lang === "en" ? rule[2] : rule[1];
  return lang === "en" ? track.cvEn : track.cv;
}

// ───────────────────────── Diplôme ─────────────────────────

const DEGREE_RE =
  /(bac ?\+ ?5|\bmaster ?(2|ii)\b|\bm2\b|(?<!scrum )\bmaster(?:'?s)?(?! data)\b|\bmsc\b|\bms degree|[ée]cole d['’]ing[ée]nieurs?|dipl[oô]m[ée]e?s? d['’]ing[ée]nieur|grande [ée]cole|engineering degree)/gi;
const DEGREE_CONTEXT = /(formation|dipl[oô]m|degree|bac|[ée]tudes|education|universit|[ée]cole|cursus|graduate)/i;
const DEGREE_OK_RANGE = /bac ?\+ ?[234] ?(à|a|-|–|\/|ou|or|to) ?(bac ?\+ ?)?[345]|bac ?\+ ?[234] (minimum|min\b)|bachelor/i;
const DEGREE_EQUIV = /(ou [ée]quivalent|or equivalent|ou exp[ée]rience [ée]quivalente|equivalent (practical |professional |work )?experience)/i;
const DEGREE_SOFT = /(id[ée]alement|souhait[ée]|appr[ée]ci[ée]|un plus|serait un plus|preferred|ideally|a plus|nice to have|bonus|de pr[ée]f[ée]rence)/i;

function lastIndexOfAny(text: string, chars: string, before: number) {
  for (let i = before - 1; i >= 0; i--) if (chars.includes(text[i])) return i;
  return -1;
}
function firstIndexOfAny(text: string, chars: string, from: number) {
  for (let i = from; i < text.length; i++) if (chars.includes(text[i])) return i;
  return text.length;
}

/** Pénalité si l'offre demande un niveau au-dessus du tien (Bac+5, Master, ingénieur) */
export function educationPenalty(text: string): { label: string; pts: number } | null {
  let worst: { label: string; pts: number } | null = null;
  for (const m of text.matchAll(DEGREE_RE)) {
    const idx = m.index ?? 0;
    const ctx = text.slice(Math.max(0, idx - 90), idx + m[0].length + 90);
    if (/^master/i.test(m[0]) && !DEGREE_CONTEXT.test(ctx)) continue; // "master the craft", etc.
    if (DEGREE_OK_RANGE.test(ctx)) continue; // "Bac+3 à Bac+5" → ton niveau est accepté
    // "idéalement" ne compte que dans le même segment (entre virgules) :
    // "De formation Bac+5, idéalement école d'ingé" → le Bac+5 reste demandé
    const end = idx + m[0].length;
    const clause = text.slice(lastIndexOfAny(text, ",;.\n", idx) + 1, firstIndexOfAny(text, ",;.\n", end));
    const sentence = text.slice(lastIndexOfAny(text, ".\n", idx) + 1, firstIndexOfAny(text, ".\n", end));
    const p = DEGREE_EQUIV.test(sentence)
      ? { label: "Bac+5 demandé (équivalence possible)", pts: EDUCATION.equivalent }
      : DEGREE_SOFT.test(clause)
        ? { label: "Bac+5 / ingénieur souhaité", pts: EDUCATION.preferred }
        : { label: "Bac+5 / ingénieur demandé", pts: EDUCATION.required };
    if (!worst || p.pts > worst.pts) worst = p;
  }
  return worst;
}

// ───────────────────────── Fraîcheur & priorité ─────────────────────────

/** Bonus/malus selon l'âge de l'offre */
export function freshnessAdjust(publishedAt: Date | string | null | undefined, now = Date.now()): number {
  if (!publishedAt) return 0;
  const ageH = Math.max(0, (now - new Date(publishedAt).getTime()) / 3600_000);
  for (const [maxH, pts] of FRESHNESS) if (ageH < maxH) return pts;
  return 0;
}

export function priorityFor(score: number, excluded: boolean): "P1" | "P2" | "P3" | null {
  if (excluded) return null;
  return score >= PRIORITY.P1 ? "P1" : score >= PRIORITY.P2 ? "P2" : score >= PRIORITY.P3 ? "P3" : null;
}

export const finalScore = (fit: number, adj: number) => Math.max(0, Math.min(100, fit + adj));

// ───────────────────────── Score principal ─────────────────────────

export function isTitleRelevant(title: string): boolean {
  if (HARD_EXCLUDE_TITLE.some(([re]) => re.test(title))) return false;
  return TRACKS.some((t) => t.strongTitle.some((re) => re.test(title)) || t.weakTitle.some((re) => re.test(title)));
}

type ExperienceRule = { myYears: number; yearsRe: RegExp; strongRe: RegExp; mentionRe: RegExp; alternativesRe?: RegExp };
type Requirement = { kind: "exclude"; reason: string } | { kind: "mention" } | null;

/** Expérience exigée (N ans, "proven…") vs la tienne. `what` = libellé de l'exclusion */
function experienceRequirement(rule: ExperienceRule, text: string, what: string, mine: string): Requirement {
  // "souhaité / a plus / nice to have" autour de l'exigence → simple pénalité, pas d'exclusion
  const SOFT = /\b(plus|bonus|nice[- ]to[- ]have|preferred|ideally|id[ée]alement|souhait[ée]e?s?|appr[ée]ci[ée]e?s?|serait un atout|un atout|not required|optional)\b/i;
  const required: number[] = [];
  let soft = false;
  for (const m of text.matchAll(new RegExp(rule.yearsRe, "gi"))) {
    const n = Number(m[1]);
    if (!(n > rule.myYears && n < 20)) continue;
    const around = text.slice(Math.max(0, m.index! - 160), m.index! + m[0].length + 60);
    // suite de la phrase : "…, forward deployed engineering, or implementation" (une option que tu as)
    const rest = text.slice(m.index! + m[0].length).split(/[.\n]/)[0].slice(0, 200);
    if (SOFT.test(around) || rule.alternativesRe?.test(rest)) soft = true;
    else required.push(n);
  }
  const max = required.length ? Math.max(...required) : null;
  if (max !== null) return { kind: "exclude", reason: `${max} ans d'expérience ${what} exigés (toi : ${mine})` };
  const strong = text.match(rule.strongRe);
  if (strong) {
    const i = strong.index!;
    const around = text.slice(Math.max(0, i - 160), i + strong[0].length + 60);
    if (!SOFT.test(around)) return { kind: "exclude", reason: `Expérience ${what} confirmée exigée (toi : ${mine})` };
    soft = true;
  }
  if (soft || rule.mentionRe.test(text)) return { kind: "mention" };
  return null;
}

/** Expérience de lead exigée vs la tienne (LEAD_EXPERIENCE.myYears) */
export function leadRequirement(text: string): Requirement {
  return experienceRequirement(LEAD_EXPERIENCE, text, "de lead/management", `~${LEAD_EXPERIENCE.myYears} an`);
}

/** Expérience d'avant-vente exigée (tu n'en as pas) */
export function presalesRequirement(text: string): Requirement {
  return experienceRequirement(PRESALES_EXPERIENCE, text, "d'avant-vente (pre-sales)", "aucune");
}

/** Langage non pratiqué (UNKNOWN_LANGUAGES) : exigé → exclusion, mentionné → pénalité */
export function unknownLanguage(title: string, description: string): { kind: "exclude" | "mention"; name: string } | null {
  const SOFT = /\b(plus|bonus|nice[- ]to[- ]have|preferred|ideally|id[ée]alement|souhait[ée]e?s?|appr[ée]ci[ée]e?s?|atout|not required|optional|familiarity)\b/i;
  let found: { kind: "exclude" | "mention"; name: string } | null = null;
  for (const { name, token } of UNKNOWN_LANGUAGES) {
    const T = token;
    if (new RegExp(`(^|[^A-Za-z])${T}([^A-Za-z]|$)`).test(title)) return { kind: "exclude", name };
    const required = new RegExp(
      [
        `\\b(?:[Pp]roficien(?:t|cy)|[Ee]xpert(?:ise)?|[Ff]luen(?:t|cy)|[Ss]trong|[Ss]olid|[Dd]eep|[Hh]ands-on|[Pp]roduction|[Pp]rofessional|[Ee]xperience|[Ss]kills?|[Kk]nowledge|[Bb]ackground|[Mm]a[iî]trise)(?: [a-z-]+){0,3} (?:in|with|of|en|de|du) ${T}\\b`,
        `\\b(?:written|built|developed|coding|programming|code) in ${T}\\b`,
        `\\b${T}[- ](?:based|backend|services?|developer|engineer|programming|development|expertise|experience|codebase)\\b`,
      ].join("|"),
      "g",
    );
    for (const m of description.matchAll(required)) {
      const i = m.index!;
      const end = i + m[0].length;
      // phrase / puce contenant l'exigence
      const start = Math.max(description.lastIndexOf("\n", i), description.lastIndexOf(". ", i)) + 1;
      const endNl = description.indexOf("\n", end);
      const sentence = description.slice(start, endNl === -1 ? undefined : endNl);
      // "Go or Python" / "Node.js or Go" : alternative avec un de tes langages
      const after = description.slice(end, end + 70);
      const before = description.slice(Math.max(start, i - 30), i + m[0].search(/[Gg]o/));
      const alternative =
        (/^\s*(?:,|\/|or\b|ou\b)/i.test(after) && MY_LANGUAGES.test(after)) ||
        (/(?:,|\/|\bor|\bou)\s*$/i.test(before) && MY_LANGUAGES.test(before));
      // dernier intertitre au-dessus ("Preferred Qualifications", "Nice to have", "Bonus points")
      const heading = description
        .slice(Math.max(0, i - 1500), start)
        .split("\n")
        .map((l) => l.trim())
        .filter((l) => l && l.length <= 60 && !/[.!?]$/.test(l) && !/^[-•*]/.test(l))
        .pop();
      const soft = SOFT.test(sentence) || (heading !== undefined && SOFT.test(heading));
      // "Go services", "Go-based" dans une phrase qui cite aussi tes langages (poste mixte) → simple mention
      const weak = new RegExp(`^${T}[- ]`).test(m[0]) && MY_LANGUAGES.test(sentence);
      if (!soft && !alternative && !weak) return { kind: "exclude", name };
      found ??= { kind: "mention", name };
    }
    if (!found && new RegExp(`(?:[,/(]\\s*${T}\\b|\\b${T}\\s*[,/)])|[Gg]olang`).test(description)) found = { kind: "mention", name };
  }
  return found;
}

/** Libellé lisible d'une regex de compétence : w("php|symfony|laravel") → "php / symfony / laravel" */
export function skillLabel(re: RegExp): string {
  const inner = re.source.match(/^\(\^\|\[\^a-z0-9\]\)\((.*)\)\(\[\^a-z0-9\]\|\$\)$/)?.[1] ?? re.source;
  const alts: string[] = [];
  let depth = 0, cur = "";
  for (const ch of inner) {
    if (ch === "(" || ch === "[") depth++;
    if (ch === ")" || ch === "]") depth--;
    if (ch === "|" && depth === 0) { alts.push(cur); cur = ""; } else cur += ch;
  }
  alts.push(cur);
  const clean = (a: string) =>
    a.replace(/\[([^\]])[^\]]*\]/g, "$1").replace(/\(([^()|]*)\|[^()]*\)/g, "$1").replace(/\(\?[:!=][^)]*\)/g, "").replace(/\\[dwsb]/g, "").replace(/[()?*+^$]/g, "").replace(/\\(.)/g, "$1").replace(/\s+/g, " ").trim().replace(/-$/, "");
  const labels = [...new Set(alts.map(clean).filter(Boolean))];
  return labels.slice(0, 3).join(" / ") + (labels.length > 3 ? "…" : "");
}

/** Technologies citées par l'offre qui ne sont pas dans MY_SKILLS */
export function offProfileTechs(text: string, counted: RegExp[] = []): string[] {
  // "ton profil" = MY_SKILLS (liste réelle) ; `counted` = compétences déjà comptées en points (pas affichées deux fois)
  const mine = [...MY_SKILLS.map(([re]) => re), ...counted];
  const out: string[] = [];
  for (const [re, label] of TECH_DICT) {
    const m = text.match(re);
    if (m && !mine.some((r) => r.test(m[0]) || r.test(label))) out.push(label);
  }
  return out;
}

export function scoreJob(raw: RawJob): ScoreResult {
  const title = raw.title;
  const description = raw.description ?? "";
  const fullText = `${title}\n${description}`;
  const fullTextNoAccent = stripAccents(fullText);
  const partialDescription = description.length < 300;

  const mode = detectWorkMode(raw);
  const zone = detectZone(raw.location);
  const loc = scoreLocation(raw, mode, zone);
  const salary = resolveSalary(raw);
  const sal = scoreSalary(salary);

  const penalties: Array<{ label: string; pts: number }> = [];
  for (const p of GLOBAL_PENALTIES) {
    const target = p.scope === "title" ? title : fullText;
    if (p.re.test(target)) penalties.push({ label: p.label, pts: p.pts });
  }

  const yearsReqs = yearsRequirements(fullText);
  const years = yearsReqs.length ? Math.max(...yearsReqs.map((r) => r.years)) : null;
  const isSeniorTitle = SENIOR_TITLE.test(title);

  const vendor = description.match(VENDOR_ECOSYSTEMS);
  if (vendor && !VENDOR_ECOSYSTEMS.test(title)) penalties.push({ label: `${vendor[2]} mentionné (non maîtrisé)`, pts: VENDOR_MENTION_PTS });

  const lead = leadRequirement(fullText);
  if (lead?.kind === "mention") penalties.push({ label: "Expérience de management mentionnée", pts: LEAD_EXPERIENCE.mentionPts });
  // Type d'employeur : ESN pénalisée, startup bonifiée (bonus = pénalité négative)
  if (EMPLOYER_TYPE.esnRe.test(raw.company ?? "")) penalties.push({ label: "ESN / cabinet de conseil (Bac+5 et années en CDI souvent exigés)", pts: EMPLOYER_TYPE.esnPts });
  else if (EMPLOYER_TYPE.startupRe.test(description)) penalties.push({ label: "Startup / scale-up (parcours freelance valorisé)", pts: -EMPLOYER_TYPE.startupPts });
  const presales = presalesRequirement(fullText);
  if (presales?.kind === "mention") penalties.push({ label: "Expérience d'avant-vente mentionnée", pts: PRESALES_EXPERIENCE.mentionPts });

  const edu = educationPenalty(fullText);
  if (edu) penalties.push(edu);

  const lang = unknownLanguage(title, description);
  if (lang?.kind === "mention") penalties.push({ label: `${lang.name} mentionné (non pratiqué)`, pts: UNKNOWN_LANGUAGE_MENTION_PTS });

  const globalPenalty = penalties.reduce((s, p) => s + p.pts, 0);

  const perTrack = TRACKS.map((t) => {
    const titlePts = t.strongTitle.some((re) => re.test(title)) ? 45 : t.weakTitle.some((re) => re.test(title)) ? 25 : 0;
    const matched: string[] = [];
    const hits: Array<{ label: string; pts: number }> = [];
    const misses: Array<{ label: string; pts: number }> = [];
    let skillSum = 0;
    for (const [re, weight, label] of t.skills) {
      const m = fullText.match(re) ?? fullTextNoAccent.match(re);
      if (m) {
        skillSum += weight;
        matched.push(m[2] ?? m[0].trim());
        hits.push({ label: m[2] ?? m[0].trim(), pts: weight });
      } else misses.push({ label: label ?? skillLabel(re), pts: weight });
    }
    misses.sort((a, b) => b.pts - a.pts);
    let skillsPts = Math.min(25, skillSum);
    if (partialDescription) skillsPts = Math.max(skillsPts, 12);

    const trackPenalties: Array<{ label: string; pts: number }> = [];
    let titleStackPenalty = false;
    for (const [re, pts, label] of t.penalties ?? []) {
      if (re.test(title)) {
        trackPenalties.push({ label, pts });
        titleStackPenalty = true;
      } else if (re.test(description)) trackPenalties.push({ label: `${label} (mentionné)`, pts: Math.round(pts / 2) });
    }
    // Techno citée dans le titre, absente de ton profil et des compétences du métier (ex. "Fullstack Django") = cœur du poste non maîtrisé
    const titleOffTechs = titleStackPenalty ? [] : offProfileTechs(title, t.skills.map(([re]) => re));
    if (titleOffTechs.length)
      trackPenalties.push({ label: `Techno principale non maîtrisée (${titleOffTechs.join(", ")} dans le titre)`, pts: TITLE_OFF_TECH_PTS });
    // Séniorité évaluée par rapport à TON expérience dans ce métier précis
    if (isSeniorTitle && t.seniority.seniorTitle > 0)
      trackPenalties.push({ label: `Poste senior (${t.seniority.years} an${t.seniority.years > 1 ? "s" : ""} d'exp. dans ce métier)`, pts: t.seniority.seniorTitle });
    const exp = experienceGap(yearsReqs, t.seniority.years);
    if (exp) {
      trackPenalties.push({
        label: `${exp.years} ans d'exp. demandés (toi : ~${exp.yours}${exp.yours === t.seniority.years ? " dans ce métier" : " en dev"})`,
        pts: exp.gap > EXPERIENCE.bigGap ? EXPERIENCE.severe : EXPERIENCE.moderate,
      });
    }
    const tp = trackPenalties.reduce((s, p) => s + p.pts, 0);
    let score = titlePts + skillsPts + loc.pts + sal.pts - globalPenalty - tp;
    if (titlePts === 0) score = Math.min(score, 30);
    score = Math.max(0, Math.min(100, score));
    return { track: t, titlePts, skillsPts, matched, hits, misses, trackPenalties, score };
  }).sort((a, b) => b.score - a.score);

  const best = perTrack[0];
  let exclusionReason: string | null = null;
  let seniorAsked: string | null = null;
  let commercial: string[] = [];
  const hard = HARD_EXCLUDE_TITLE.find(([re]) => re.test(title));
  const company = (raw.company ?? "").trim();
  const bestExp = experienceGap(yearsReqs, best.track.seniority.years);
  // Techno citée dans le TITRE = cœur du poste : si elle n'est pas dans ton profil, l'offre est masquée
  const titleOff = offProfileTechs(title, best.track.skills.map(([re]) => re));
  const coreTool = CORE_TOOLS_NOT_MASTERED.map(([re, label, min]) => [re, label, min, (description.match(re) ?? []).length] as const).find(
    ([, , min, n]) => n >= min,
  );
  const portuguese =
    PORTUGUESE_OFFER.enabled &&
    !PORTUGUESE_OFFER.portugalLocation.test(raw.location ?? "") &&
    (`${title}\n${description}`.match(PORTUGUESE_OFFER.re) ?? []).length >= PORTUGUESE_OFFER.min;
  if (BANNED_COMPANIES.some((re) => re.test(company))) exclusionReason = `Entreprise bannie (${company})`;
  else if (portuguese) exclusionReason = PORTUGUESE_OFFER.label;
  else if (titleOff.length) exclusionReason = `Techno principale non maîtrisée (${titleOff.join(", ")} dans le titre)`;
  else if (coreTool) exclusionReason = `${coreTool[1]} au cœur du poste (cité ${coreTool[3]} fois, non maîtrisé)`;
  else if (hard) exclusionReason = hard[0] === VENDOR_ECOSYSTEMS ? `${hard[1]} (${title.match(VENDOR_ECOSYSTEMS)?.[2]})` : hard[1];
  else if (
    best.titlePts > 0 &&
    best.track.seniority.excludeSeniorIf?.test(title) &&
    (isSeniorTitle || VERY_SENIOR_TITLE.test(title) || !!best.track.seniority.seniorWords?.test(title))
  )
    exclusionReason = `Poste senior en ${best.track.label} : pas ton profil`;
  else if (best.titlePts > 0 && best.track.seniority.excludeSeniorIf && (seniorAsked = seniorRoleInDescription(description, best.track.seniority.excludeSeniorIf)))
    exclusionReason = `Poste senior en ${best.track.label} (« ${seniorAsked} » dans l'annonce) : pas ton profil`;
  else if (best.titlePts > 0 && (bestExp?.gap ?? 0) >= EXPERIENCE.excludeGap)
    exclusionReason = `${bestExp!.years} ans d'exp. demandés (toi : ~${bestExp!.yours} ${bestExp!.yours === best.track.seniority.years ? `en ${best.track.label}` : "en dev"}) : pas ton profil`;
  else if (UNPAID_DESC.test(description)) exclusionReason = `Bénévolat / non rémunéré (« ${description.match(UNPAID_DESC)?.[0]} »)`;
  else if (lead?.kind === "exclude") exclusionReason = lead.reason;
  else if (presales?.kind === "exclude") exclusionReason = presales.reason;
  else if (best.titlePts > 0 && COMMERCIAL_ACCOUNT.titleRe.test(title) && (commercial = COMMERCIAL_ACCOUNT.signals.filter(([, re]) => re.test(description)).map(([l]) => l)).length >= COMMERCIAL_ACCOUNT.minSignals)
    exclusionReason = `Gestion de compte orientée commercial (${commercial.join(", ")}) : non ciblé`;
  else if (lang?.kind === "exclude") exclusionReason = `${lang.name} exigé (langage non pratiqué)`;
  else if (loc.exclude) exclusionReason = loc.exclude;
  else if (sal.exclude) exclusionReason = sal.exclude;

  const score = best.score;
  const excluded = exclusionReason !== null;
  const priority = excluded
    ? null
    : score >= PRIORITY.P1
      ? "P1"
      : score >= PRIORITY.P2
        ? "P2"
        : score >= PRIORITY.P3
          ? "P3"
          : null;

  return {
    score,
    track: best.titlePts > 0 ? best.track.id : null,
    trackLabel: best.titlePts > 0 ? best.track.label : null,
    cv: best.titlePts > 0 ? pickCv(best.track, title, offerLanguage(raw)) : null,
    priority,
    excluded,
    exclusionReason,
    workMode: mode,
    zone,
    salaryMinEur: salary?.min ?? null,
    salaryMaxEur: salary?.max ?? null,
    details: {
      titlePts: best.titlePts,
      skillsPts: best.skillsPts,
      matchedSkills: best.matched,
      skillHits: best.hits,
      skillMisses: best.misses,
      offTechs: offProfileTechs(fullText, best.track.skills.filter(([re]) => re.test(fullText)).map(([re]) => re)),
      locationPts: loc.pts,
      locationNote: loc.note || loc.exclude || "",
      salaryPts: sal.pts,
      salaryNote: sal.note,
      penalties: [...penalties, ...best.trackPenalties],
      experienceYears: years,
      alternatives: perTrack.slice(1, 3).filter((p) => p.titlePts > 0).map((p) => ({ track: p.track.id, score: p.score })),
      partialDescription,
    },
  };
}
