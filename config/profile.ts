import "../src/lib/env"; // charge .env avant de lire SALARY_*
/**
 * TON PROFIL DE RECHERCHE — c'est ici que tu règles tout le scoring.
 * Après modification : `npm run rescore` recalcule les scores des offres déjà en base.
 */

export type TrackId =
  | "fullstack"
  | "ai_integration"
  | "devops"
  | "deployment"
  | "project_product"
  | "nocode_ops";

export interface Track {
  id: TrackId;
  label: string;
  /** Fichier dans /cvs à envoyer pour ce type de poste (offre en français) */
  cv: string;
  /** CV pour une offre rédigée en anglais */
  cvEn: string;
  /** CV spécifiques selon le titre : [regex titre, cv FR, cv EN] (prioritaire) */
  cvByTitle?: Array<[RegExp, string, string]>;
  /**
   * Ton expérience réelle DANS CE MÉTIER : au-delà, les années demandées par l'offre sont pénalisées.
   * seniorTitle = pénalité si le titre dit "Senior / Confirmé / Expérimenté".
   */
  seniority: { years: number; seniorTitle: number; excludeSeniorIf?: RegExp; seniorWords?: RegExp };
  /** Titre très aligné → 45 pts */
  strongTitle: RegExp[];
  /** Titre compatible mais générique → 25 pts */
  weakTitle: RegExp[];
  /** Compétences recherchées dans titre + description (poids = points) */
  /** [regex, points, libellé affiché (facultatif, sinon tiré de la regex)] */
  skills: Array<[RegExp, number, string?]>;
  /** Pénalités spécifiques à la catégorie (ex: stack non maîtrisée) */
  penalties?: Array<[RegExp, number, string]>;
}

const w = (s: string) => new RegExp(`(^|[^a-z0-9])(${s})([^a-z0-9]|$)`, "i");

export const TRACKS: Track[] = [
  {
    id: "fullstack",
    seniority: { years: 7, seniorTitle: 0 },
    label: "Dev Fullstack JS",
    cv: "CV_Jad_Bouzaien_FR.pdf",
    cvEn: "CV_Jad_Bouzaien_EN.pdf",
    strongTitle: [
      w("full[- ]?stack"),
      w("fullstack"),
      w("node(\\.?js)?|nest(\\.?js)?|typescript|react|next\\.?js|javascript"),
      w("d[ée]veloppeur(se)? web|web developer|software engineer.*(node|typescript|react)"),
      // Front-end / back-end = même valeur que full stack (une techno hors profil dans le titre reste exclue)
      // (titre de dev uniquement : pas "Project Manager - Front End Studies")
      /^(?!.*\b(project|projet|manager|studies)\b).*\b(back|front)[- ]?end\b/i,
    ],
    weakTitle: [
      w("d[ée]veloppeu(r|se)|developer|software engineer|ing[ée]nieur (logiciel|d[ée]veloppement|d[ée]v)|product engineer"),
    ],
    skills: [
      [w("typescript|ts"), 5],
      [w("node(\\.?js)?"), 5],
      [w("nest\\.?js|nestjs"), 5],
      [w("react(\\.?js)?"), 4],
      [w("next\\.?js"), 4],
      [w("javascript|js"), 2],
      [w("postgres(ql)?|postgre|supabase"), 4],
      [w("sql|mysql"), 2],
      [w("docker"), 2],
      [w("aws|gcp|google cloud"), 2],
      [w("ci/cd|github actions"), 2],
      [w("api rest|rest api|restful|graphql"), 2],
      [w("figma"), 1],
      [w("saas"), 2],
      [w("llm|openai|claude|anthropic|ia g[ée]n[ée]rative|genai|ai agents?|agents? ia"), 3],
      [w("php"), 1], // PHP natif oui ; Laravel / Symfony non (voir pénalités)
    ],
    penalties: [
      [w("java(?!script)|spring|j2ee|jee"), 30, "Stack Java"],
      [w("\\.net|c#|dotnet|asp\\.net"), 30, "Stack .NET"],
      [w("ruby|rails|scala|elixir|kotlin|swift|ios|android|flutter|golang|rust|c\\+\\+|embedded|embarqu[ée]"), 25, "Stack non maîtrisée"],
      [w("angular|vue\\.?js|vuejs|nuxt"), 6, "Front Angular/Vue (pas React)"],
      // Tu connais PHP mais pas ses frameworks : −24 dans le titre, −12 si cité dans l'annonce
      [w("laravel|symfony"), 24, "Framework PHP non maîtrisé (Laravel / Symfony)"],
      [w("salesforce|sap|abap|wordpress only|magento|shopify"), 15, "Écosystème éditeur"],
    ],
  },
  {
    id: "ai_integration",
    // IA : ~1 an réel (freelance depuis oct. 2025) → une offre "4+ ans" doit perdre des points
    seniority: { years: 2, seniorTitle: 5 },
    label: "Intégration IA / Automatisation",
    cv: "CV_Jad_Bouzaien_IA_FR.pdf",
    cvEn: "CV_Jad_Bouzaien_AI_EN.pdf",
    strongTitle: [
      w("ai (automation|integration|solutions?|application|product|implementation|workflow|agents?) (engineer|developer|specialist|consultant)"),
      w("(applied|genai|gen ai|llm|generative ai) engineer"),
      w("ai engineer|ai developer|agentic|ai agents?"),
      w("forward[- ]deployed (engineer|software engineer|deployment)"),
      w("automation engineer|workflow automation"),
      w("(d[ée]veloppeur|ing[ée]nieur|int[ée]grateur|consultant)( \\w+)? (ia|intelligence artificielle|ia g[ée]n[ée]rative)"),
      w("prompt engineer"),
    ],
    weakTitle: [w("ai|ia|llm|genai|automation|automatisation")],
    skills: [
      [w("llms?|large language models?"), 5],
      [w("openai|gpt-?\\d?|chatgpt"), 4],
      [w("claude|anthropic"), 5],
      [w("agents?|agentic|multi-agents?|agentique"), 4],
      [w("rag|retrieval|vector (db|database)|embeddings?|pgvector"), 3],
      [w("langchain|langgraph|llamaindex|mcp|model context protocol"), 3],
      [w("n8n|make\\.com|zapier"), 4],
      [w("prompt(ing| engineering)?"), 2],
      [w("api integrations?|int[ée]grations? api|webhooks?"), 3],
      [w("typescript|node(\\.?js)?|python"), 3],
      [w("workflows?|orchestration"), 3],
      [w("saas|b2b"), 2],
    ],
    penalties: [
      [w("phd|doctorat|research scientist|ml researcher"), 25, "Profil recherche / PhD"],
      [w("pytorch|tensorflow|jax|cuda|model training|fine-?tuning|pre-?training|computer vision|mlops"), 12, "ML pur (entraînement de modèles)"],
    ],
  },
  {
    id: "devops",
    // DevOps : CI/CD et déploiements en tant que dev (~3 ans), jamais le titre DevOps à temps plein.
    // Un poste DevOps / SRE / Platform SENIOR n'est pas ton profil → offre masquée.
    seniority: {
      years: 3,
      seniorTitle: 20,
      excludeSeniorIf: w("devops|dev ops|devsecops|sre|site reliability|platform|cloud|infrastructure|infra|syst[eè]mes?|production|release|build"),
      // En DevOps tu vises un poste junior : ces intitulés de niveau supérieur masquent aussi l'offre
      seniorWords: w("leader|tech ?lead|team ?lead|responsable|manager|architecte?|expert|r[ée]f[ée]rent|chef|superviseur|coordinat(eur|rice|or)"),
    },
    label: "DevOps / Cloud / Production",
    cv: "CV_Jad_Bouzaien_DevOps.pdf",
    cvEn: "CV_Jad_Bouzaien_DevOps_EN.pdf",
    strongTitle: [
      w("devops|dev ops|devsecops"),
      w("sre|site reliability"),
      w("platform engineer|cloud engineer|infrastructure engineer|ing[ée]nieur (cloud|infrastructure|production|d'exploitation|exploitation)"),
      w("build (and|&) release|release engineer|ci/cd engineer"),
    ],
    weakTitle: [w("cloud|infrastructure|syst[eè]mes?|sysadmin|administrateur|exploitation|production")],
    skills: [
      [w("docker|containers?|conteneurs?"), 5],
      [w("kubernetes|k8s|helm"), 4],
      [w("ci/cd|ci-cd|github actions|gitlab[- ]ci|jenkins"), 5],
      [w("aws"), 4],
      [w("gcp|google cloud"), 3],
      [w("linux|bash|shell"), 3],
      [w("python"), 2],
      [w("postgres(ql)?|mysql|sql"), 2],
      [w("terraform|ansible|iac|infrastructure as code"), 2],
      [w("prometheus|grafana|datadog|monitoring|observability"), 2],
      [w("node(\\.?js)?|typescript"), 2],
    ],
    penalties: [
      [w("azure"), 6, "Azure (non maîtrisé)"],
      [w("windows server|active directory|vmware|citrix|r[ée]seau|cisco|t[ée]l[ée]com"), 12, "Infra système/réseau classique"],
      [w("habilitation|secret d[ée]fense|clearance|security clearance"), 30, "Habilitation requise"],
    ],
  },
  {
    id: "deployment",
    // Postes de compte client SENIORS (TAM / CSM / account manager) : conseil au niveau direction, pas ton profil → masqués.
    // Les postes déploiement / intégration seniors restent seulement pénalisés (~5 ans d'expérience).
    seniority: {
      years: 5,
      seniorTitle: 5,
      excludeSeniorIf: w("technical account manager|tam|customer success( manager| architect| lead)?|csm|account manager|key account manager"),
    },
    label: "Déploiement SaaS / Solutions / Intégration",
    cv: "CV_Jad_Bouzaien_Chef_de_projet_deploiement.pdf",
    cvEn: "CV_Jad_Bouzaien_AI_EN.pdf", // solutions / FDE en anglais : profil technique IA
    strongTitle: [
      w("chef(fe)? de projet (d[ée]ploiement|int[ée]gration|implementation|impl[ée]mentation|onboarding)"),
      w("(implementation|integration|onboarding|deployment) (manager|consultant|engineer|specialist|lead)"),
      w("solutions? (engineer|architect|consultant)|sales engineer|presales|avant[- ]vente"),
      w("customer (success )?engineer|technical account manager|technical customer success"),
      w("consultant(e)? (fonctionnel|technique|technico[- ]fonctionnel|saas|int[ée]gration)"),
      w("int[ée]grateur|integrator"),
    ],
    weakTitle: [w("d[ée]ploiement|deployment|onboarding|implementation|impl[ée]mentation|customer success|support (engineer|technique)")],
    skills: [
      [w("saas"), 5],
      [w("b2b"), 3],
      [w("api|apis|rest api|restful"), 4],
      [w("sql|postgres(ql)?"), 4],
      [w("int[ée]grations?|integrations?"), 3],
      [w("recette|uat|tests? fonctionnels?"), 3],
      [w("onboarding|d[ée]ploiement|deployment|implementation|go[- ]live|mise en production"), 3],
      [w("crm|hubspot|zoho"), 3],
      [w("facturation|e-?invoicing|factur-x|comptabilit[ée]|accounting|erp"), 4],
      [w("flottes?|fleet|mobilit[ée]|ev|v[ée]hicules? [ée]lectriques?|bornes?"), 4],
      [w("json|csv|webhooks?|etl"), 2],
      [w("client|customers?"), 1],
    ],
  },
  {
    id: "project_product",
    // PO/PM : ~1 an (freelance 2025-2026), jamais en poste à temps plein.
    // Un poste Product Manager / Owner SENIOR n'est pas ton profil → offre masquée (pas juste pénalisée).
    // Le senior est cherché dans le titre ET dans le profil recherché de la description ("Are you an experienced Senior Scrum Master").
    seniority: {
      years: 1,
      seniorTitle: 20,
      excludeSeniorIf: w(
        "product (manager|owner|lead)|pm|po|proxy po|scrum ?master|agile coach|coach agile|release train engineer|rte|delivery manager|program(me)? manager",
      ),
    },
    label: "Chef de projet / PO / PM technique",
    cv: "CV_Jad_Bouzaien_Chef_de_projet.pdf",
    cvEn: "CV_Jad_Bouzaien_PO_PM_EN.pdf",
    cvByTitle: [
      // pas de version anglaise du CV ERP : CV PO / PM en anglais
      [w("erp"), "CV_Jad_Bouzaien_Chef_de_projet_ERP.pdf", "CV_Jad_Bouzaien_PO_PM_EN.pdf"],
      [w("product|produit|po|owner|pm"), "CV_Jad_Bouzaien_PO_PM_FR.pdf", "CV_Jad_Bouzaien_PO_PM_EN.pdf"],
    ],
    strongTitle: [
      w("chef(fe)? de projet( (informatique|technique|digital|num[ée]rique|web|si|it|moa|amoa|moe))?"),
      w("(technical |it |digital )?project manager"),
      w("product owner|po technique|proxy po"),
      w("(technical )?product manager"),
      w("delivery manager|program manager|scrum master"),
    ],
    weakTitle: [w("projet|project|product|produit|amoa|moa|coordinat(eur|rice|or)")],
    skills: [
      [w("agile|scrum|kanban"), 3],
      [w("jira|confluence|notion|linear|figma"), 2],
      [w("sp[ée]cifications?|cahier des charges|user stories|backlog"), 4],
      [w("recette|uat|qa"), 3],
      [w("saas|b2b"), 3],
      [w("api|int[ée]grations?|integrations?"), 3],
      [w("roadmap|discovery|priorisation|prioritization"), 3],
      [w("technique|technical|d[ée]veloppeurs?|developers?"), 2],
      [w("refonte|syst[eè]mes? d'information|migration"), 3],
      [w("ia|ai|llm"), 2],
    ],
    penalties: [
      [w("pmp|prince2"), 5, "Certification PM demandée"],
      [w("btp|construction|g[ée]nie civil|industriel|usine|pharma|clinique|marketing digital|[ée]v[ée]nementiel"), 20, "Projet hors IT"],
    ],
  },
  {
    id: "nocode_ops",
    seniority: { years: 5, seniorTitle: 5 },
    label: "Ops / No-code / RevOps",
    cv: "CV_Jad_Bouzaien_IA_FR.pdf", // n8n, Make, Zapier, HubSpot, Airtable y figurent
    cvEn: "CV_Jad_Bouzaien_AI_EN.pdf",
    strongTitle: [
      w("no[- ]?code|low[- ]?code"),
      w("rev ?ops|revenue operations|biz ?ops|business operations|sales ops|marketing ops|growth ops|gtm (ops|engineer)|gtm engineer"),
      w("automation (specialist|manager|lead|consultant)|ops automation"),
      w("(operations|ops) (engineer|manager|lead).*(automation|tools|systems)"),
      w("(make|zapier|n8n|airtable|bubble|hubspot|zoho) (developer|expert|specialist|consultant|admin)"),
      w("business systems|internal tools"),
    ],
    weakTitle: [w("ops|operations|op[ée]rations|outils internes")],
    skills: [
      [w("zapier"), 4],
      [w("make\\.com|integromat"), 3],
      [w("n8n"), 5],
      [w("airtable|notion"), 3],
      [w("bubble|softr|glide|retool|webflow"), 3],
      [w("hubspot|zoho|salesforce|pipedrive|crm"), 4],
      [w("api|webhooks?"), 4],
      [w("sql"), 3],
      [w("ia|ai|llm|gpt|claude"), 3],
      [w("automati(on|sation)s?|workflows?"), 4],
      [w("javascript|python|scripts?"), 2],
    ],
  },
];

/** Zones géographiques */
export const LOCATIONS = {
  // Sur site OK
  home: [
    "marseille", "bouches[- ]du[- ]rh[oô]ne", "aix[- ]en[- ]provence", "aubagne", "la ciotat", "vitrolles",
    "marignane", "martigues", "istres", "salon[- ]de[- ]provence", "g[ée]menos", "rousset", "meyreuil",
    "gardanne", "les milles", "cassis", "allauch", "plan[- ]de[- ]cuques", "(^|\\D)13\\d{3}(\\D|$)", "^13 ?-",
    // Autres communes des Bouches-du-Rhône (LinkedIn donne souvent la ville seule, sans département)
    "berre", "rognac", "velaux", "septèmes", "septemes", "pennes[- ]mirabeau", "fos[- ]sur[- ]mer", "port[- ]de[- ]bouc",
    "miramas", "ch[aâ]teauneuf[- ]les[- ]martigues", "carry[- ]le[- ]rouet", "sausset", "saint[- ]chamas", "trets", "fuveau",
    "peynier", "bouc[- ]bel[- ]air", "cabri[eè]s", "simiane", "venelles", "[ée]guilles", "puyricard", "lambesc", "auriol",
    "roquevaire", "la penne[- ]sur[- ]huveaune", "carnoux", "ceyreste", "port[- ]saint[- ]louis", "tarascon", "ch[aâ]teaurenard",
    "pélissanne", "pelissanne", "la fare[- ]les[- ]oliviers", "saint[- ]victoret", "gignac[- ]la[- ]nerthe", "ensu[eè]s", "le rove",
    "plan[- ]de[- ]campagne", "saint[- ]mitre", "eygui[eè]res", "mallemort", "saint[- ]r[ée]my[- ]de[- ]provence",
  ],
  // Hybride OK, sur site 100% = moins bien
  near: [
    "toulon", "la seyne", "hy[eè]res", "la garde", "six[- ]fours", "var", "(^|\\D)83\\d{3}(\\D|$)", "^83 ?-",
    "montpellier", "h[ée]rault", "(^|\\D)34\\d{3}(\\D|$)", "^34 ?-",
    "avignon", "(^|\\D)84\\d{3}(\\D|$)", "^84 ?-", "n[iî]mes", "arles",
    // Var autour de Toulon
    "ollioules", "sanary", "bandol", "la valette", "le pradet", "saint[- ]cyr[- ]sur[- ]mer", "le beausset", "le castellet",
    "signes", "cuers", "solli[eè]s", "brignoles", "saint[- ]maximin", "carqueiranne",
    // Autour de Montpellier / Avignon
    "lattes", "castelnau[- ]le[- ]lez", "p[ée]rols", "mauguio", "saint[- ]jean[- ]de[- ]v[ée]das", "s[eè]te", "juvignac",
    "pertuis", "cavaillon", "carpentras", "le pontet", "beaucaire",
  ],
} as const;

/** Remote accepté */
export const REMOTE_OK_REGIONS =
  /(worldwide|anywhere|global|world|europe|european|emea|eu\b|france|cet|cest|gmt\+[0-2]|utc[+ ]?[0-2]|remote$|^remote\b|international|europa)/i;

/**
 * Restriction explicite dans la DESCRIPTION, vérifiée même si la localisation dit "Anywhere"
 * ("fully remote position open to candidates who are based in the US"). Ignorée si la même phrase ouvre aussi l'Europe / la France.
 */
const OTHER_REGION = "(the )?(us|u\\.s\\.?|usa|united states|canada|uk|united kingdom|latam|latin america|south america|india|brazil|philippines|australia|new zealand|north america|the americas|americas|apac|asia)\\b";
export const REMOTE_RESTRICTED_DESC = new RegExp(
  [
    `\\b(open|available|limited|restricted)( only)? to (candidates|applicants|residents|people|those|individuals)( who are| currently)? (based|located|residing|living|resident) in ${OTHER_REGION}`,
    `\\b(candidates|applicants|you) (must|need to|should) (be )?(currently )?(based|located|reside|residing|live|living) in ${OTHER_REGION}`,
    `\\b(remote|position|role)[^.]{0,30}\\b(within|in) ${OTHER_REGION}( only)?\\b[^.]{0,20}\\b(only|residents)\\b`,
    `\\b(us|u\\.s\\.|usa|canada|uk|latam)[- ]based (candidates|applicants|residents)( only)?\\b`,
    // "can be based in the US or Canada", "Work from home (or wherever in US / Canada)"
    `\\b(position|role|job|you|candidates?|applicants?)\\b[^.]{0,40}\\b(can|must|should) be (based|located) (in|within|anywhere in) ${OTHER_REGION}`,
    `\\b(anywhere|wherever) (in|within|across) ${OTHER_REGION}`,
    // We Work Remotely : "Headquarters: Remote, US" / "Remote - United States" (avec "remote", c'est la zone du poste ; seul, c'est le siège)
    `\\bheadquarters\\s*:[^\\n]*\\bremote\\b[^\\n]*\\b${OTHER_REGION}`,
    `\\bheadquarters\\s*:[^\\n]*\\b${OTHER_REGION}[^\\n]*\\bremote\\b`,
    // "Location: US-based, remote", "Location: United States"
    `\\blocation\\s*:\\s*${OTHER_REGION}`,
    `\\b(us|u\\.s\\.|usa|canada|uk|latam)[- ]based,? (remote|role|position)\\b`,
    // "depending on which US state you live in", "remote in eligible US states"
    `\\b(which|what|the|certain|select|eligible|approved|permitted) (us |u\\.s\\. )?states? (you )?(live|reside|are located|are based)`,
    `\\b(remote|work)[^.]{0,40}\\b(in|from) (certain|select|eligible|approved|permitted|most|any of the 50|all 50) (us |u\\.s\\. )?states\\b`,
    // environnements fédéraux US (FedRAMP, GovCloud) : nationalité / statut US exigé
    `\\bus[- ]persons?\\b`,
    `\\b(active |current )?(security|secret|top secret|public trust) clearance\\b`,
  ].join("|"),
  "i",
);
export const REMOTE_RESTRICTED_ALLOWS_ME = /\b(europe|european|eu|emea|france|worldwide|anywhere in the world|cet|international)\b/i;

/**
 * Entreprises dont le remote est toujours réservé à d'autres pays, même quand la source affiche "Anywhere"
 * (l'annonce ne le dit pas clairement). Clé = nom d'entreprise (regex), valeur = zone réelle.
 */
export const REMOTE_RESTRICTED_COMPANIES: Array<[RegExp, string]> = [
  [/^affirm\b/i, "US / Canada"],
];

/** Remote mais réservé à un autre pays → exclu */
export const REMOTE_RESTRICTED =
  /(france non incluse|us[- ]only|usa only|u\.s\. only|united states only|must (be|reside|live)[^.]{0,40}(united states|u\.s\.|usa|us\b|canada|uk)|authorized to work in the (united states|us|u\.s\.)|work authorization in the (us|united states)|us citizens?|green card|latam only|apac only|canada only|uk only|india only|philippines|pakistan|brazil only|north america only|americas only|us time ?zones? (only|required)|(pst|est|cst|pt|et) (hours|time ?zone) required)/i;

/** Les montants restent dans .env (SALARY_MIN_EUR / SALARY_GOOD_EUR) pour ne pas être publiés */
export const SALARY = {
  /** Plancher annuel brut en € */
  minEur: Number(process.env.SALARY_MIN_EUR ?? 0),
  /** Bonus si au-dessus */
  goodEur: Number(process.env.SALARY_GOOD_EUR ?? Infinity),
  usdToEur: 0.92,
  gbpToEur: 1.17,
  chfToEur: 1.05,
};

/**
 * Pénalités globales (toutes catégories).
 * scope "title" = seulement si le TITRE matche (évite "vous reporterez au Head of Engineering").
 */
export const GLOBAL_PENALTIES: Array<{ re: RegExp; pts: number; label: string; scope: "title" | "all" }> = [
  { re: w("staff|principal|distinguished"), pts: 25, label: "Niveau Staff/Principal", scope: "title" },
  { re: w("head of|director|directeur|directrice|vp|vice president|cto|chief"), pts: 30, label: "Poste de direction", scope: "title" },
  {
    re: w("tech lead|lead tech(nique)?|lead dev(eloper|elopment)?|lead d[ée]v(eloppeur|eloppeuse)?|lead (software|full ?-?stack|front ?-?end|back ?-?end|ai|ia|sofe|web|mobile|platform)( engineer| developer| d[ée]veloppeur)?|lead engineer|(engineer(ing)?|developer|d[ée]veloppeur|full ?-?stack|software|front ?-?end|back ?-?end|ai|ia) (team )?lead|team lead|squad lead|engineering manager|(engineer|ing[ée]nieur|developer|d[ée]veloppeur)s? manager|manager d'[ée]quipe|team manager|people manager|responsable d'[ée]quipe"),
    pts: 5,
    label: "Poste de lead (toi : ~1 an de gestion de projet)",
    scope: "title",
  },
  {
    re: w("fluent (german|dutch|spanish|italian|portuguese|polish|swedish|japanese)|(german|dutch|spanish|italian|portuguese|japanese) (is )?required|native (german|dutch|spanish)|allemand courant|deutsch|flie(ss|ß)end"),
    pts: 30,
    label: "Autre langue requise",
    scope: "all",
  },
];

/**
 * Écosystèmes d'éditeurs que tu ne maîtrises pas (ERP, CRM, plateformes propriétaires).
 * Dans le TITRE → offre masquée (c'est le cœur du poste). Dans la description seulement → −vendorMentionPts.
 * HubSpot et Zoho n'y sont pas : tu les connais.
 */
export const VENDOR_ECOSYSTEMS =
  /(^|[^a-z])(microsoft dynamics|dynamics 365|d365|business central|navision|sap|s\/4 ?hana|abap|salesforce|servicenow|oracle|sage x3|sage 100|cegid|odoo|workday (hcm|integrations?|financials|studio|adaptive|extend|prism|developer|consultant|admin\\w*|analyst|specialist|engineer)|guidewire|pega|sharepoint|power ?platform|microsoft fabric|ms fabric|data fabric|power apps|power automate|magento|shopify|sitecore|adobe experience manager|aem|mulesoft|netsuite|infor|ifs|plm|3d ?experience|3dx|enovia|catia|delmia|teamcenter|windchill|aras innovator)([^a-z]|$)/i;
export const VENDOR_MENTION_PTS = 5;

/**
 * Expérience d'avant-vente (pre-sales, solution selling, sales engineering) exigée. Tu n'en as pas.
 * - "N years pre-sales experience", "proven pre-sales track record", "pre-sales experience required" → offre masquée
 * - "experience in pre-sales" sans exigence ferme, ou "a plus" → −mentionPts
 * Une simple mention de l'équipe avant-vente ("work with our pre-sales team") ne compte pas.
 */
const PRESALES = "(?:pre-?sales?|presales?|avant-?vente|solution selling|sales engineering|technical sales|solutions? consulting|solutions? engineering)";
export const PRESALES_EXPERIENCE = {
  myYears: 0,
  mentionPts: 8,
  yearsRe: new RegExp(`(\\d+)\\s*\\+?\\s*(?:years?|yrs?|ans|années)\\s+(?:of\\s+|d['’]\\s*)?(?:[a-zA-Z'’-]+\\s+){0,4}?${PRESALES}`, "i"),
  strongRe: new RegExp(`proven (?:track record (?:in|of) )?${PRESALES}|${PRESALES}(?: engineering)? (?:experience|background) (?:is )?(?:required|essential|must|mandatory)|(?:solid|strong|significant|extensive|demonstrated) (?:experience|background|track record) (?:in|with) ${PRESALES}|exp[ée]rience (?:significative |confirm[ée]e |r[ée]ussie )?(?:en|dans l'|de l')\\s?${PRESALES}`, "i"),
  mentionRe: new RegExp(`(?:experience|background) (?:in|with) ${PRESALES}|${PRESALES} experience|exp[ée]rience (?:en|dans l'|de l')\\s?${PRESALES}`, "i"),
  /** "3+ years in solutions engineering, forward deployed engineering, or implementation" : une alternative que tu as → simple mention */
  alternativesRe: /\b(forward[- ]deployed|deployment engineering|implementation|int[ée]gration|integrations? engineering|software (engineering|development)|d[ée]veloppement|full[- ]?stack|technical consulting|technical account management|customer success engineering)\b/i,
};

/**
 * Expérience de lead / management exigée par l'offre. Tu as ~1 an (gestion de projet en freelance).
 * - "N ans à encadrer / en tant que lead" avec N > myYears, ou "proven lead" → offre masquée
 * - mention vague ("management experience", "expérience en encadrement") → −mentionPts
 */
export const LEAD_EXPERIENCE = {
  myYears: 1,
  mentionPts: 8,
  /** capture le nombre d'années */
  yearsRe:
    /(\d+)\s*\+?\s*(?:years?|yrs?|ans|années)\s+(?:of\s+|d['’]\s*)?(?:experience\s+|exp[ée]rience\s+)?(?:(?:as\s+(?:a\s+)?|en\s+tant\s+que\s+|comme\s+|in\s+(?:a\s+)?)?(?:tech(?:nical)?\s+lead|team\s+lead|lead\s+dev(?:eloper)?|engineering\s+manager|lead|manager)\b|(?:leading|managing|mentoring\s+and\s+managing)\s+(?:a\s+team|teams|engineers|developers|people|a\s+squad|squads)|(?:de\s+|en\s+|du\s+)?(?:management|encadrement|people\s+management)\b(?!\s+(?:de\s+|des\s+|du\s+|d['’]\s*)?(?:projets?|programmes?|produits?|delivery|portefeuille)))/i,
  strongRe: w("proven lead|proven track record (of )?(leading|managing) (engineers|developers|teams?|people)|(already|previously) (led|managed) (a team|teams|engineers|developers)"),
  mentionRe: w("people management|management experience|(experience|track record) (leading|managing) (a team|teams|engineers|developers|people|a squad)|exp[ée]rience (r[ée]ussie |significative |confirm[ée]e )?(de|en|du|dans le) (management|encadrement)|encadrement d'(une )?[ée]quipe|d[ée]j[àa] (encadr[ée]|manag[ée])"),
};

/**
 * Langages que tu ne pratiques pas.
 * - dans le titre, ou exigé dans la description ("proficiency in Go", "Go-based", "written in Go") → offre masquée
 * - simple mention, "a plus", ou alternative avec un de tes langages ("Go or Python") → −mentionPts
 * `token` est sensible à la casse ("Go" ≠ "go live").
 */
export const UNKNOWN_LANGUAGES: Array<{ name: string; token: string }> = [
  { name: "Go", token: "(?:[Gg]olang|GoLang|GOLANG|Go(?![- ](?:[Tt]o|[Ll]ive|[Bb]eyond|[Ff]urther|[Dd]eep|[Aa]bove|[Aa]head|[Bb]ack|[Aa]fter|[Ff]or|[Gg]et|[Tt]he|[Tt]hrough|[Ww]ith|[Ff]rom|[Oo]ver|[Oo]ut|[Ii]n|[Oo]n)\\b))" },
];
export const UNKNOWN_LANGUAGE_MENTION_PTS = 8;
/** Tes langages : une alternative "X or Python" ne rend pas X obligatoire */
export const MY_LANGUAGES = /\b(python|typescript|javascript|node(\.?js)?|php|ts|js|(an)?other (backend |modern |programming )?languages?|un autre langage)\b/i;

/**
 * Technologies courantes repérées dans les offres. Affichées "hors de ton profil" quand elles ne sont pas
 * dans tes compétences réelles (MY_SKILLS des lettres).
 * Dans la description : simple affichage. Dans le TITRE : c'est la techno principale du poste → −TITLE_OFF_TECH_PTS
 * (sauf si une pénalité de la catégorie vise déjà le titre, ex. "Stack Java").
 */
export const TITLE_OFF_TECH_PTS = 30;
export const TECH_DICT: Array<[RegExp, string]> = [
  [/\bjava\b(?!\s*script)/i, "Java"], [/\bspring( boot)?\b/i, "Spring"], [/\bkotlin\b/i, "Kotlin"], [/\bscala\b/i, "Scala"],
  [/\bgolang\b|(?<![A-Za-z])Go(?=[,/)]| (?:and|or|et|ou) |-based| services?\b| developer| engineer)/, "Go"],
  [/\brust\b/i, "Rust"], [/\bruby\b|\brails\b/i, "Ruby / Rails"], [/\belixir\b/i, "Elixir"], [/\bc#|\.net\b|\bdotnet\b/i, "C# / .NET"],
  [/\bc\+\+/i, "C++"], [/\bswift\b/i, "Swift"], [/\bflutter\b/i, "Flutter"], [/\breact native\b/i, "React Native"],
  [/\bangular\b/i, "Angular"], [/\bvue(\.?js)?\b/i, "Vue"], [/\bsvelte\b/i, "Svelte"], [/\bdjango\b/i, "Django"], [/\bfastapi\b/i, "FastAPI"],
  [/\blaravel\b/i, "Laravel"], [/\bsymfony\b/i, "Symfony"], [/\bgraphql\b/i, "GraphQL"],
  [/\bterraform\b/i, "Terraform"], [/\bansible\b/i, "Ansible"], [/\bhelm\b/i, "Helm"], [/\bazure\b/i, "Azure"],
  [/\bargo ?cd\b/i, "ArgoCD"], [/\bjenkins\b/i, "Jenkins"], [/\bgitlab[- ]ci\b/i, "GitLab CI"],
  [/\bprometheus\b/i, "Prometheus"], [/\bgrafana\b/i, "Grafana"], [/\bdatadog\b/i, "Datadog"], [/\belk\b|\belasticsearch\b/i, "Elasticsearch"],
  [/\bkafka\b/i, "Kafka"], [/\brabbitmq\b/i, "RabbitMQ"], [/\bredis\b/i, "Redis"], [/\bmongo(db)?\b/i, "MongoDB"],
  [/\bsnowflake\b/i, "Snowflake"], [/\bspark\b/i, "Spark"], [/\bairflow\b/i, "Airflow"], [/\bdbt\b/i, "dbt"], [/\bbigquery\b/i, "BigQuery"],
  [/\blangchain\b/i, "LangChain"], [/\blangraph\b|\blanggraph\b/i, "LangGraph"], [/\bllama ?index\b/i, "LlamaIndex"],
  [/\bpytorch\b/i, "PyTorch"], [/\btensorflow\b/i, "TensorFlow"], [/\bfine[- ]tun(e|ing)\b/i, "fine-tuning"],
  [/\bcopilot\b/i, "Copilot"], [/\bvercel\b/i, "Vercel"], [/\bsupabase\b/i, "Supabase"], [/\bfirebase\b/i, "Firebase"],
  [/\bclay(gent)?\b/i, "Clay"],
];

/**
 * Outils que tu ne maîtrises pas et qui, cités plusieurs fois dans la DESCRIPTION, sont le cœur du poste → offre masquée.
 * Liste ciblée (une règle générale "techno répétée" masquait trop d'offres à tort, ex. Supabase qui recrute chez Supabase).
 * [regex, libellé, nombre minimal de mentions]
 */
export const CORE_TOOLS_NOT_MASTERED: Array<[RegExp, string, number]> = [
  [/\bclay(gent)?\b/gi, "Clay", 2], // GTM engineering : workflows Clay, Claygent, enrichment waterfalls
  // "Consultant fonctionnel H/F" dont l'annonce est un projet SIRH. 3 mentions : "connecteurs ERP/SIRH" ou
  // "ERP ou SIRH est un plus" (2 mentions) ne suffisent pas, le SIRH n'y est qu'un système voisin
  [/\b(sirh|hris|hrms)\b/gi, "SIRH", 3],
  // Framework PHP non maîtrisé. Compté séparément : « Laravel ou Symfony apprécié » (1 + 1) ne masque pas,
  // « API Laravel… montées de version PHP et Laravel » (2) oui : c'est la stack du poste
  [/\blaravel\b/gi, "Laravel", 2],
  [/\bsymfony\b/gi, "Symfony", 2],
];

/**
 * Offres rédigées en portugais (Brésil) : Himalayas les marque "Remote - Worldwide", mais ce sont des postes
 * brésiliens (CLT / PJ, salaires en reais hors de ta marge, portugais requis). Masquées tant que `enabled`.
 * Marqueurs propres au portugais, absents du français, de l'anglais et de l'espagnol ;
 * `min` occurrences évitent qu'un simple "São Paulo" dans une annonce anglaise suffise.
 */
export const PORTUGUESE_OFFER = {
  enabled: true,
  re: /ç[ãa]o\b|ções\b|\bnão\b|\bvocês?\b|\bsão\b|\btambém\b|\bvagas?\b|\bdesenvolvedor|\bengenheir[oa]|\bsênior\b|\bpleno\b|\bclt\b|\bexperiência\b|\bconhecimentos?\b/gi,
  min: 5,
  label: "Offre brésilienne (annonce en portugais, salaires hors de ta marge)",
  // Le Portugal reste visible : une annonce en portugais localisée au Portugal n'est pas masquée.
  // "Porto Alegre", "Porto Seguro", "Porto Velho" sont au Brésil.
  portugalLocation:
    /portugal|lisbo[an]|lisbonne|\bporto\b(?!\s+(alegre|seguro|velho))|aveiro|braga|coimbra|\bfaro\b|set[uú]bal|madeira|a[çc]ores|azores/i,
};

/**
 * Poste non rémunéré annoncé dans la DESCRIPTION (le titre est couvert par HARD_EXCLUDE_TITLE).
 * Phrases précises seulement : "journée de bénévolat" offerte en avantage ne doit pas exclure.
 */
export const UNPAID_DESC =
  /\b((poste|mission|r[ôo]le|engagement|contrat|participation) (est )?(100 ?% )?b[ée]n[ée]vole|[àa] titre b[ée]n[ée]vole|(poste|mission|activit[ée]) non r[ée]mun[ée]r[ée]e?|sans r[ée]mun[ée]ration|(this|it) is an? (unpaid|volunteer)|unpaid (role|position|opportunity|work)|volunteer (role|position|opportunity|basis)|on a volunteer basis|pro bono (role|position|basis))\b/i;

/**
 * Type d'employeur. Les startups / scale-ups valorisent le freelance et le parcours atypique ;
 * les ESN et cabinets de conseil filtrent souvent sur le Bac+5 et les années en CDI.
 * - ESN : nom de l'entreprise → −esnPts
 * - Startup : signaux dans l'annonce (levée, série A, BSPCE…) → +startupPts
 */
export const EMPLOYER_TYPE = {
  esnPts: 8,
  esnRe:
    /\b(alten|atos|sopra ?steria|capgemini|accenture|cgi|inetum|sogeti|astek|devoteam|extia|keyrus|ey|ernst ?& ?young|deloitte|kpmg|pwc|alter solutions|act digital|akkodis|expleo|altran|modis|onepoint|wavestone|talan|sii|aubay|citech|scalian|sfeir|ippon|apside|ausy|groupe open|neurones|visian|klanik|amaris|magellan partners|magellan|davidson|eXalt|meritis|infeeny|smile|niji|umanis|viseo|consort|lincoln|cooptalis|ciril|groupe sii)\b/i,
  startupPts: 5,
  startupRe:
    /\b(start-?up|scale-?up|s[ée]rie [ab]\b|series [ab]\b|seed|pr[ée]-?seed|pre-?series|lev[ée]e de fonds|lev[ée] \d+ ?(m|millions?)|raised (\$|€|£)?\d|we(?:'ve| have)? raised|backed by|y ?combinator|bspce|stock options|founding (engineer|team)|early[- ]stage)\b/i,
};

/**
 * Entreprises bannies : toutes leurs offres sont masquées (comparaison sur le nom complet, sans tenir compte des majuscules).
 * Après modification : `npm run rescore` pour masquer aussi celles déjà en base.
 */
export const BANNED_COMPANIES: RegExp[] = [
  /^alan$/i, // pas "Alan Allman Associates" (autre entreprise)
];

/** Exclusions dures (offre masquée) */
/**
 * Gestion de compte orientée commercial : titre TAM / CSM / account manager ET description qui cumule
 * au moins COMMERCIAL_ACCOUNT.minSignals signaux commerciaux (ARR, renouvellements, upsell, C-suite…) → masquée.
 * Ex : Proofpoint TAM (conseil CISO, ARR, renewals). Les CSM opérationnels (onboarding, support) restent visibles.
 */
export const COMMERCIAL_ACCOUNT = {
  titleRe: w("technical account manager|tam|customer success( manager| architect| lead)?|csm|account manager|key account( manager)?"),
  minSignals: 3,
  signals: [
    ["ARR", /\b(arr|annual recurring revenue|mrr)\b/i],
    ["renouvellements", /\b(renewals?|renouvellements?)\b/i],
    ["upsell / expansion", /\b(up-?sell\w*|cross-?sell\w*|expansion (revenue|opportunit\w+)|account expansion|grow (the )?accounts?)\b/i],
    ["rétention / churn", /\b(nrr|ndr|grr|net (revenue|dollar) retention|gross retention|churn)\b/i],
    ["objectifs de CA", /\b(quota|revenue targets?|sales targets?|objectifs? commerciaux|chiffre d'affaires)\b/i],
    ["sens commercial", /\b(commercial acumen|business acumen|commercial (skills|mindset)|sens commercial)\b/i],
    ["C-suite / CISO", /\b(c-?suite|c-?level|ciso|cio|cxo|executive[- ]level|vp level)\b/i],
    ["QBR / EBR", /\b(qbrs?|ebrs?|(quarterly|executive) business reviews?)\b/i],
    ["portefeuille / LTV", /\b(book of business|portefeuille (de )?clients?|customer lifetime value|ltv|clv)\b/i],
  ] as Array<[string, RegExp]>,
};

export const HARD_EXCLUDE_TITLE: Array<[RegExp, string]> = [
  [w("stage|stagiaire|intern|internship|alternan(ce|t)|apprenti(ssage)?|apprentice|working student|werkstudent"), "Stage / alternance"],
  [w("b[ée]n[ée]vole|b[ée]n[ée]volat|volunteer|unpaid|non r[ée]mun[ée]r[ée]e?|pro bono"), "Bénévolat / non rémunéré"],
  // Missions "AI Training" (annotation / évaluation de modèles, Rise Data Labs, Invisible…) et postes de formateur
  // (mot entier : "Transformation" n'est pas concerné)
  [w("(ai|model) train(ing|ers?)|trainers?|training (specialist|expert)|formateur|formatrice"), "AI Training / formateur (non ciblé)"],
  // Chef de projet hors IT (immobilier, BTP, travaux, logistique physique…) : ex. "Chef de Projet Immobilier" COWOOL.
  // Gardé si le titre contient un mot tech ("Software Engineer - Construction Tech", "Chef de projet SI immobilier")
  [
    // "MOE" seul n'est pas visé : en IT, c'est aussi la maîtrise d'œuvre logicielle ("Chef de projet MOE WebServices")
    /^(?!.*\b(engineer|ing[ée]nieur (logiciel|d[ée]veloppement|syst[eè]mes?|informatique)|d[ée]veloppeu(r|se)|developer|software|logiciels?|it|si|syst[eè]mes? d'information|informatique|data|digital|num[ée]rique|tech|saas|erp|crm|cloud|web\w*|application|ia|ai|agents?|product|fonctionnel\w*|m[ée]decine)\b).*\b(immobili\w*|real estate|btp|construction|travaux|chantiers?|tce|g[ée]nie civil|cvc|[ée]conomiste|hydraulique|ferroviaire|nucl[ée]aire|fine art|(chef de projet|coordinat\w*|pmo) logistique|logistics coordinator|soutien logistique)\b/i,
    "Chef de projet hors IT (immobilier / BTP / logistique)",
  ],
  // Postes brevets / propriété intellectuelle : exigent un conseil en brevets qualifié (ex. DeepIP "Patent Solution Engineer")
  [w("patents?|brevets?|ip counsel|propri[ée]t[ée] intellectuelle|intellectual property"), "Brevets / propriété intellectuelle (non ciblé)"],
  [w("sales engineer(ing)?|pre-?sales|presales|avant-?vente|ing[ée]nieur commercial|ing[ée]nieur d'affaires"), "Avant-vente (pas ton expérience)"],
  [w("account executive|sales development|sdr|bdr|business developer|commercial(e)?|recruiter|recruteur|talent acquisition|paralegal|legal counsel|accountant|comptable|designer|copywriter"), "Métier non ciblé"],
  [/(^|[^a-z])marketing(?! ?op)/i, "Marketing (non ciblé)"],
  [w("sirh|hris|hrms|paie|payroll"), "SIRH / paie (non ciblé)"],
  // Cyber : en dehors des bonnes pratiques, pas de compétence sécurité → DevSecOps et postes sécurité masqués
  // ("Défense & Sécurité" = nom de division chez CS, pas un poste sécurité)
  [w("dev ?sec ?ops|sec ?ops|cyber\\w*|(?<!d[ée]fense (?:&|et) )s[ée]curit[ée]|security|soc|pentest\\w*|pen ?tester|appsec|grc|rssi|ciso"), "DevSecOps / cybersécurité (non ciblé)"],
  // IAM / IGA (gestion des identités et des accès) : niche cyber, la pratique du domaine est exigée même pour
  // un poste de chef de projet (ex. "Chef de Projet Customer IAM / IGA" CITECH)
  [
    w("c?iam|iga|idam|identity (and |& )?access management|identity governance|gestion des identit[ée]s"),
    "IAM / gestion des identités (cybersécurité, non ciblé)",
  ],
  // RevOps / Sales Ops côté business (deal desk, commissions, forecast) : pas ton métier.
  // Gardés : variantes techniques ("RevOps Engineer", "Sales Ops Automation", "Business Systems"…)
  [
    /^(?!.*\b(engineer|ing[ée]nieur|automation|automatisation|systems?|syst[èe]mes?|developer|d[ée]veloppeur|tools|outils|no[- ]?code|low[- ]?code|technical|technique|int[ée]grations?)\b).*\b(rev ?ops|revenue (op[ée]rations?|analyst)|sales (op[ée]rations?|ops|enablement)|marketing (op[ée]rations?|ops)|biz ?ops|business op[ée]rations?|growth ops|gtm (enablement|data|ops|operations|strategy)|deal desk)\b/i,
    "RevOps / Sales Ops côté business (non ciblé)",
  ],
  [VENDOR_ECOSYSTEMS, "Écosystème éditeur non maîtrisé"],
  [w("data scientist|data analyst|analytics engineer|research scientist|research engineer"), "Data science / analyse (non ciblé)"],
  // QA / test : pas ton métier (sauf poste mixte avec DevOps, ex : "QA/DevOps Engineer")
  [
    /^(?!.*dev ?ops).*(^|[^a-z])(qa|q\.a\.|quality assurance|quality engineer|test(ing)? (automation|engineer|analyst|lead|manager)|automation test(er|ing)?|tester|testeur|testeuse|sdet|(engineer|developer) in test|qualit[ée] logicielle)([^a-z]|$)/i,
    "QA / test (non ciblé)",
  ],
];

/**
 * Diplôme : tu as un Bac+4 (RNCP niveau 6, École 42) + Licence Pro.
 * Pénalités quand l'offre demande un Bac+5 / Master / diplôme d'ingénieur.
 */
export const EDUCATION = {
  required: 12, // "De formation Bac+5", "Master requis"
  preferred: 6, // "idéalement", "souhaité", "preferred"
  equivalent: 4, // "ou équivalent", "or equivalent experience"
};

/**
 * Expérience demandée par l'offre vs ton expérience dans le métier (seniority.years de la catégorie) :
 * à partir de +excludeGap ans → offre masquée (pas ton profil) ; en dessous de ce seuil : −moderate, au-delà de +bigGap → −severe.
 * Une exigence en développement logiciel en général ("5+ years of software engineering") se compare à devYears.
 */
export const EXPERIENCE = {
  moderate: 10,
  severe: 20,
  bigGap: 3,
  /** Plus d'années demandées que tu n'en as → offre masquée (tu ne remplis pas l'exigence) */
  excludeGap: 1,
  /** Ton expérience totale en développement logiciel : référence pour "N years of software engineering experience" */
  devYears: 7,
};

/** Mots du titre qui signalent un poste senior */
export const SENIOR_TITLE = /(^|[^a-z])(senior|sr\.?|confirm[ée]e?|exp[ée]riment[ée]e?|group product|group pm)([^a-z]|$)/i;

/** Titres encore plus hauts (utilisés pour les exclusions "pas ton profil") */
export const VERY_SENIOR_TITLE = /(^|[^a-z])(lead|principal|staff|head|director|directeur|directrice|vp|chief|group)([^a-z]|$)/i;

/**
 * Fraîcheur : ajustement ajouté au score de fit selon l'âge de l'offre (date de publication,
 * sinon date de détection). [âge max en heures, points]. Recalculé toutes les 15 min.
 */
export const FRESHNESS: Array<[number, number]> = [
  [24, 5],
  [72, 3],
  [7 * 24, 0],
  [14 * 24, -3],
  [30 * 24, -8],
  [Infinity, -15],
];

/** Seuils de priorité (appliqués au score final = fit + fraîcheur) */
export const PRIORITY = { P1: 75, P2: 60, P3: 45 };
