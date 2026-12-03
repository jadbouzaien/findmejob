/**
 * Génère une lettre de motivation spécifique à une offre (sans LLM) puis la rend en PDF via Chrome headless.
 */
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PROOFS, HOOKS, MY_SKILLS, AMBITIONS, STORY, SECTORS, ERP_HOOK, ERP_AMBITION } from "../../config/letters";
import type { TrackId } from "../../config/profile";
import { offerLanguage } from "../scoring/score";

const run = promisify(execFile);
const CHROME = process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

export interface LetterJob {
  title: string;
  company: string | null;
  location: string | null;
  work_mode: string | null;
  zone: string | null;
  description: string | null;
  track: string | null;
  source: string;
}

type Lang = "fr" | "en";

/** Coordonnées lues depuis .env (jamais dans le code versionné) */
function contactLine(fr: boolean) {
  const e = process.env;
  const parts = fr
    ? [e.ME_CITY_FR || "Marseille", e.ME_PHONE, e.ME_EMAIL, e.ME_LINKEDIN]
    : [e.ME_CITY_EN, e.ME_PHONE_INTL || e.ME_PHONE, e.ME_EMAIL, e.ME_LINKEDIN];
  return parts.filter(Boolean).join(" · ");
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** "Développeur Full Stack (H/F) - CDI - Marseille" → "Développeur Full Stack" */
export function cleanTitle(t: string) {
  return t
    // mentions de genre : (H/F), (H/F/NB), (F/H/X), (x/f/m), (m/w/d)…
    .replace(/\(\s*(?:h|f|m|w|d|x|nb|n)(?:\s*[/,·.-]\s*(?:h|f|m|w|d|x|nb|n))*\s*\)/gi, "")
    .replace(/(^|\s)(?:h|f|m|w|d|x|nb)(?:\s*\/\s*(?:h|f|m|w|d|x|nb)){1,3}(?=\s|$)/gi, " ")
    .replace(/\s[-–|]\s*(cdi|cdd|freelance|remote|hybride?|t[ée]l[ée]travail|paris|marseille|lyon|nantes|toulouse|aix[- ]en[- ]provence|full remote)\b.*$/i, "")
    .replace(/^(cdi|cdd)\s*[-–:]\s*/i, "")
    .replace(/\s{2,}/g, " ")
    .replace(/[\s\-–|,]+$/, "")
    .trim();
}

function city(location: string | null) {
  return (location ?? "").split(/[,/|(]/)[0].replace(/^\d{2}\s*-\s*/, "").trim();
}

/** "de" + mot : élision devant voyelle ou h muet ("d'Ingénieur", "d'ALTEN") */
const de = (word: string) => (/^[aeiouyhàâéèêëîïôûAEIOUYHÀÂÉÈÊËÎÏÔÛ]/.test(word) ? `d'${word}` : `de ${word}`);

function joinList(items: string[], lang: Lang) {
  if (items.length <= 1) return items.join("");
  const and = lang === "fr" ? " et " : " and ";
  return items.slice(0, -1).join(", ") + and + items[items.length - 1];
}

/** Les 4 preuves les plus pertinentes pour l'offre */
function pickProofs(text: string, track: TrackId | null) {
  return PROOFS.map((p) => {
    const hits = new Set((text.match(p.keywords) ?? []).map((m) => m.toLowerCase())).size;
    const inTrack = track !== null && p.tracks.includes(track);
    const trackBonus = inTrack ? 2 - p.tracks.indexOf(track!) * 0.5 : 0;
    // une preuve rattachée à d'autres catégories compte moitié (ex : infra dans une lettre de PO)
    const weight = p.tracks.length && !inTrack ? 0.5 : 1;
    return { p, score: hits * weight + trackBonus };
  })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.p)
    .filter((p, _, kept) => !kept.some((k) => k.supersedes?.includes(p.id)))
    .slice(0, 4);
}

/** Compétences que Jad maîtrise ET que l'offre mentionne, dans l'ordre où l'offre les cite */
function skillsFromOffer(text: string, lang: Lang) {
  return MY_SKILLS.map(([re, label]) => ({ label, idx: text.search(re) }))
    .filter((x) => x.idx >= 0)
    .sort((a, b) => a.idx - b.idx)
    .slice(0, 5)
    .map((x) => (lang === "en" ? x.label.replace("agents IA", "AI agents").replace("facturation électronique", "e-invoicing") : x.label));
}

function locationSentence(job: LetterJob, lang: Lang) {
  const c = city(job.location);
  if (job.work_mode === "remote")
    return lang === "fr"
      ? "Je travaille en remote depuis plusieurs années, chez Beev comme en freelance : je suis à l'aise avec une organisation asynchrone et une communication écrite claire."
      : "I have worked remotely for several years, at Beev as well as in freelance: I am comfortable with asynchronous collaboration and clear written communication.";
  if (job.zone === "near")
    return lang === "fr"
      ? `Basé à Marseille, le format hybride à ${c} me convient parfaitement.`
      : `Based in Marseille, a hybrid setup in ${c} suits me perfectly.`;
  if (job.zone === "home")
    return lang === "fr"
      ? `Basé à Marseille, je peux rejoindre vos équipes${c && !/marseille/i.test(c) ? ` à ${c}` : ""} sans délai.`
      : `Based in Marseille, I can join your team${c && !/marseille/i.test(c) ? ` in ${c}` : ""} right away.`;
  return lang === "fr" ? "Je suis basé à Marseille." : "I am based in Marseille, France.";
}

export function buildLetter(job: LetterJob) {
  const lang: Lang = offerLanguage({ ...job, externalId: "", url: "", postedAt: null });
  const fr = lang === "fr";
  const title = cleanTitle(job.title);
  const company = job.company?.trim() || (fr ? "votre entreprise" : "your company");
  const track = ((job.track as TrackId | null) ?? "fullstack") as TrackId;
  const text = `${job.title}\n${job.description ?? ""}`;
  // Poste ERP : accroche et ambition centrées sur l'ERP sur mesure conçu chez Beev
  const erp = /\berp\b/i.test(job.title);
  const hook = erp ? ERP_HOOK : HOOKS[track];

  const proofs = pickProofs(text, track).map((p) => ({ title: p.title[lang], text: p[lang] }));
  const skills = skillsFromOffer(text, lang);
  // secteur : au moins 2 mentions, pour ne pas se fier à un mot isolé ("formation" ≠ éducation)
  const sector = SECTORS.find((x) => (job.description ?? "").match(new RegExp(x.re.source, "gi"))?.length! >= 2);

  // 1. Accroche : le poste + ce que tu fais, sans formule toute faite
  const intro = fr
    ? `Je candidate au poste ${de(title)} chez ${company}. ${hook.fr}`
    : `I am applying for the ${title} role at ${company}. ${hook.en}`;
  // 2. Ce qui t'attire : secteur + stack en commun (seulement des compétences réelles)
  const why: string[] = [];
  if (sector) why.push(fr ? `Construire pour ${sector.fr} : c'est ce qui m'a donné envie de vous écrire.` : `Building for ${sector.en}: that is what made me want to write to you.`);
  if (skills.length >= 2)
    why.push(
      fr
        ? `Dans votre annonce, je retrouve ma stack : ${joinList(skills, lang)}.`
        : `Your job description reads like my stack: ${joinList(skills, lang)}.`,
    );
  // 3. Preuves : titres en gras + réalisations
  const proofsLead = fr ? "Ce que j'apporterais dès les premières semaines :" : "What I would bring from the first weeks:";
  // 4. Parcours raconté honnêtement, 5. ambition, 6. lieu + disponibilité + appel à l'action
  // anglais exigé dans une offre en français : tu es courant (vrai, cf. CV)
  const english = fr && /\banglais\b/i.test(job.description ?? "") ? " Je travaille couramment en anglais." : "";
  const closing = fr
    ? `${locationSentence(job, lang)}${english} Je suis disponible immédiatement. Le plus simple serait d'en parler de vive voix : vingt minutes suffisent pour voir si nous pouvons construire quelque chose ensemble.`
    : `${locationSentence(job, lang)} I am available immediately. The easiest next step would be a quick call: twenty minutes is enough to see whether we can build something together.`;

  return {
    lang,
    title,
    company,
    intro,
    why: why.join(" "),
    proofsLead,
    proofs,
    story: STORY[lang],
    ambition: (erp ? ERP_AMBITION : AMBITIONS[track])[lang],
    closing,
  };
}

function letterHtml(job: LetterJob) {
  const l = buildLetter(job);
  const fr = l.lang === "fr";
  const date = new Date().toLocaleDateString(fr ? "fr-FR" : "en-GB", { day: "numeric", month: "long", year: "numeric" });
  const docTitle = `${fr ? "Lettre de motivation" : "Cover letter"} – Jad Bouzaien – ${l.company} – ${l.title}`;
  return `<!doctype html><html lang="${l.lang}"><head><meta charset="utf-8"><title>${esc(docTitle)}</title><style>
  @page { size: A4; margin: 0; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { width: 210mm; min-height: 297mm; padding: 14mm 19mm 12mm; font-family: "Inter", "Helvetica Neue", Arial, sans-serif; color: #2b3440; font-size: 10pt; line-height: 1.45; }
  .head { border-bottom: 2px solid #2f4356; padding-bottom: 3mm; margin-bottom: 6mm; }
  .head h1 { font-size: 18pt; color: #2c3e50; }
  .head .sub { color: #e5533d; font-weight: 600; margin-top: 1mm; }
  .head .contact { color: #6b7684; font-size: 9pt; margin-top: 1.5mm; }
  .meta { display: flex; justify-content: space-between; margin-bottom: 5mm; }
  .to b { color: #2c3e50; }
  .date { color: #6b7684; }
  .obj { font-weight: 700; color: #2c3e50; margin-bottom: 4mm; }
  p { margin-bottom: 3mm; text-align: justify; }
  ul { margin: -1mm 0 4mm 5mm; }
  li { margin-bottom: 1.6mm; text-align: justify; }
  li b, h3 { color: #2c3e50; }
  h3 { font-size: 10.5pt; margin: 4mm 0 1.5mm; }
  .lead { font-weight: 600; color: #2c3e50; margin-bottom: 3mm; }
  .sign { margin-top: 2mm; font-weight: 600; color: #2c3e50; }
</style></head><body>
  <div class="head">
    <h1>Jad Bouzaien</h1>
    <div class="sub">${esc(l.title)}</div>
    <div class="contact">${esc(contactLine(fr))}</div>
  </div>
  <div class="meta">
    <div class="to"><b>${esc(l.company)}</b>${job.location ? `<br>${esc(job.location)}` : ""}</div>
    <div class="date">${fr ? `Marseille, le ${date}` : date}</div>
  </div>
  <div class="obj">${fr ? `Objet : candidature au poste ${esc(de(l.title))}` : `Re: application for the ${esc(l.title)} position`}</div>
  <p>${fr ? "Bonjour," : "Dear Hiring Team,"}</p>
  <p>${esc(l.intro)}${l.why ? ` ${esc(l.why)}` : ""}</p>
  <p class="lead">${esc(l.proofsLead)}</p>
  <ul>${l.proofs.map((p) => `<li><b>${esc(p.title)}.</b> ${esc(p.text)}</li>`).join("")}</ul>
  <h3>${fr ? "Mon parcours, en toute franchise" : "My path, honestly"}</h3>
  <p>${esc(l.story)}</p>
  <p>${esc(l.ambition)}</p>
  <p>${esc(l.closing)}</p>
  <p>${fr ? "Bien cordialement," : "Kind regards,"}</p>
  <div class="sign">Jad Bouzaien</div>
</body></html>`;
}

const slug = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 40);

export async function letterPdf(job: LetterJob): Promise<{ pdf: Buffer; filename: string; lang: Lang }> {
  const { lang, title, company } = buildLetter(job);
  const name = `${lang === "fr" ? "LM" : "Cover_Letter"}_Jad_Bouzaien_${slug(company)}_${slug(title)}`;
  const dir = await mkdtemp(join(tmpdir(), "letter-"));
  try {
    const html = join(dir, `${name}.html`);
    const pdf = join(dir, `${name}.pdf`);
    await writeFile(html, letterHtml(job));
    await run(CHROME, ["--headless", "--disable-gpu", "--no-sandbox", "--no-pdf-header-footer", `--print-to-pdf=${pdf}`, `file://${html}`], {
      timeout: 30_000,
    });
    return { pdf: await readFile(pdf), filename: `${name}.pdf`, lang };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
