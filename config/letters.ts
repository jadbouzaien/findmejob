/**
 * Banque de contenu des lettres de motivation.
 * Chaque "preuve" est un fait réel de ton parcours, déclenché par des mots-clés de l'offre.
 * Le générateur garde les 3 preuves qui matchent le plus l'offre (titre + description).
 */
import type { TrackId } from "./profile";

export interface Proof {
  id: string;
  /** Mots-clés de l'offre qui rendent cette preuve pertinente */
  keywords: RegExp;
  /** Catégories pour lesquelles cette preuve est mise en avant par défaut */
  tracks: TrackId[];
  /** Titre court de la puce (en gras) */
  title: { fr: string; en: string };
  /** Preuves qui racontent le même fait : écartées quand celle-ci est retenue (pas de doublon) */
  supersedes?: string[];
  fr: string;
  en: string;
}

export const PROOFS: Proof[] = [
  {
    // Processus de l'ERP confirmés par Jad le 2026-11-24. Pas de prestataires externes : ne pas l'ajouter.
    id: "erp",
    keywords: /\b(erp|pgi|progiciels?|param[ée]trage|stocks?|catalogue|commandes?|devis|processus m[ée]tiers?|cahiers? des charges)\b/gi,
    tracks: ["project_product", "deployment"],
    supersedes: ["requirements", "nocode_beev"],
    title: { fr: "Un ERP sur mesure, de la conception au déploiement", en: "A custom ERP, from design to rollout" },
    fr: "Chez Beev, l'ERP que j'ai construit a remplacé plus de 6 outils no-code : ventes (devis, commandes), catalogue et stocks, gestion du réseau d'installateurs IRVE et administration des clients SaaS. De bout en bout, j'ai recueilli les besoins des équipes, rédigé les spécifications, organisé la recette, mis en production et formé les utilisateurs.",
    en: "At Beev, the custom ERP I built replaced 6+ no-code tools: sales (quotes, orders), catalog and stock, management of the EV charger installer network, and SaaS client administration. End to end, I gathered the teams' requirements, wrote the specifications, ran acceptance testing, released to production and trained the users.",
  },
  {
    id: "ai_agents",
    keywords: /\b(agents?|agentic|agentique|rag|mcp|retrieval|llms?|genai|gen ai|ia g[ée]n[ée]rative|generative|ai|ia|openai|claude|anthropic|gpt)\b/gi,
    tracks: ["ai_integration", "deployment"],
    title: { fr: "De l'IA en production, pas en démo", en: "AI in production, not in a demo" },
    fr: "Pour Fleatch, SaaS de gestion de flottes, j'ai intégré des agents IA, du RAG et du MCP dans le produit, à côté du suivi temps réel des véhicules. J'ai appris à faire tenir l'IA dans un vrai produit : données, intégration, fiabilité.",
    en: "For Fleatch, a fleet management SaaS, I integrated AI agents, RAG and MCP into the product, alongside real-time vehicle tracking. I learned what it takes to make AI hold up inside a real product: data, integration, reliability.",
  },
  {
    id: "n8n_claude",
    keywords: /\b(n8n|workflows?|automati\w*|claude|anthropic|llms?|documents?|files?|fichiers?|extraction|ocr|orchestration)\b/gi,
    tracks: ["ai_integration", "nocode_ops"],
    title: { fr: "Du no-code au code, au bon moment", en: "From no-code to code, at the right time" },
    fr: "Chez Karrosserie.Pro, j'ai connecté des workflows n8n à Claude pour analyser automatiquement des fichiers. Quand ces flux sont devenus critiques, je les ai réintégrés dans le code pour les fiabiliser : aller vite d'abord, solidifier ensuite.",
    en: "At Karrosserie.Pro, I connected n8n workflows to Claude to analyze files automatically. Once those flows became critical, I moved them into code to make them reliable: move fast first, then make it solid.",
  },
  {
    id: "daily_ai_dev",
    keywords: /\b(claude code|copilot|cursor|code assistants?|assistants? de code|ai[- ]assisted|ai[- ]native|vibe|prompt\w*|productivit[ée]|developer experience|devex)\b/gi,
    tracks: ["ai_integration"],
    title: { fr: "L'IA dans ma façon de développer", en: "AI in the way I build" },
    fr: "Je développe chaque jour avec Claude Code. Je sais où un assistant de code fait gagner du temps, et où il faut garder la main : relecture, architecture, tests.",
    en: "I build with Claude Code every day. I know where a coding assistant saves time, and where a human has to stay in control: review, architecture, tests.",
  },
  {
    id: "nocode_beev",
    keywords: /\b(make|zapier|hubspot|airtable|slack|google sheets|crm|no-?code|low-?code|bubble|rev ?ops|biz ?ops|ops|integrations?|int[ée]grations?)\b/gi,
    tracks: ["nocode_ops", "deployment"],
    title: { fr: "Automatiser les opérations", en: "Automating operations" },
    fr: "Chez Beev, j'ai mis en place des automatisations Make et Zapier (Slack, Airtable, Google Sheets) et déployé HubSpot. Puis j'ai réuni plus de 6 outils no-code (Bubble, Make, Zapier, bases Airtable) en une seule plateforme développée en interne.",
    en: "At Beev, I set up Make and Zapier automations (Slack, Airtable, Google Sheets) and rolled out HubSpot. I then merged 6+ no-code tools (Bubble, Make, Zapier, Airtable databases) into a single in-house platform.",
  },
  {
    // Confirmé par Jad le 2026-11-27 : analyse de données, collecte des données véhicules, calculateurs de coûts en Python
    id: "data_beev",
    keywords:
      /\b(python|pandas|data analy\w*|analyse de donn[ée]es|data analyst|collecte de donn[ée]es|data collection|etl|tco|co[uû]t total de possession|total cost of ownership|calculateurs?|calculators?|pricing)\b/gi,
    tracks: [],
    title: { fr: "Des données qui font tourner les calculs", en: "Data that drives the numbers" },
    fr: "Chez Beev, j'ai fait de l'analyse de données et collecté en Python les données véhicules qui alimentaient nos calculateurs de coûts (TCO).",
    en: "At Beev, I did data analysis and collected, in Python, the vehicle data that fed our cost calculators (TCO).",
  },
  {
    id: "einvoicing",
    keywords: /\b(factur\w*|invoic\w*|e-?invoicing|comptab\w*|accounting|erp|r[ée]glementa\w*|regulat\w*|compliance|conformit[ée]|fintech|finance|paiements?|payments?)\b/gi,
    tracks: ["deployment", "project_product"],
    title: { fr: "Un projet réglementaire mené jusqu'au bout", en: "A regulatory project carried through" },
    fr: "Chez Karrosserie.Pro, SaaS comptable, j'ai piloté l'intégration de la facturation électronique obligatoire (Factur-X, plateforme agréée), de l'analyse réglementaire à la mise en production.",
    en: "At Karrosserie.Pro, an accounting SaaS, I led the integration of mandatory e-invoicing (Factur-X, certified platform), from regulatory analysis to production.",
  },
  {
    id: "backend",
    keywords: /\b(nest\.?js|nestjs|node\.?js|node|typescript|postgres\w*|sql|back-?end|apis?|architecture|data model|mod[eè]le de donn[ée]es|microservices?|ddd)\b/gi,
    tracks: ["fullstack"],
    title: { fr: "Un socle technique construit from scratch", en: "A technical foundation built from scratch" },
    fr: "Chez Beev, j'ai conçu le back-end NestJS et le modèle de données PostgreSQL d'un SaaS de gestion de flottes et de supervision de bornes, avec un objectif : un socle qui tienne la croissance.",
    en: "At Beev, I designed the NestJS backend and PostgreSQL data model of a fleet management and charging station monitoring SaaS, with one goal: a foundation that could keep up with growth.",
  },
  {
    id: "frontend",
    keywords: /\b(react|next\.?js|front-?end|ui|ux|interfaces?|dashboards?|tableaux? de bord|figma)\b/gi,
    tracks: ["fullstack"],
    title: { fr: "Des interfaces métier", en: "Business-facing interfaces" },
    fr: "Côté front, je développe en React et Next.js : backoffice de catalogue véhicules et bornes, tableaux de bord de supervision, calculateur TCO et simulateur de recharge.",
    en: "On the frontend, I work with React and Next.js: vehicle and charging station catalog back office, monitoring dashboards, TCO calculator and charging simulator.",
  },
  {
    id: "cicd",
    keywords: /\b(ci\/cd|ci-cd|github actions|gitlab|docker|containers?|conteneurs?|deploy\w*|d[ée]ploiement|devops|tests?|qualit[ée]|release)\b/gi,
    tracks: ["devops", "fullstack"],
    title: { fr: "Des mises en production sereines", en: "Calm production releases" },
    fr: "J'ai mis en place les tests unitaires et les pipelines CI/CD (GitHub Actions), et conteneurisé les services avec Docker, pour que livrer devienne un non-événement.",
    en: "I set up unit tests and CI/CD pipelines (GitHub Actions) and containerized services with Docker, so that shipping becomes a non-event.",
  },
  {
    id: "infra",
    keywords: /\b(kubernetes|k8s|aws|gcp|cloud|clusters?|linux|bash|shell|scripts?|infra\w*|sre|exploitation|production|monitoring|observabilit\w*)\b/gi,
    tracks: ["devops"],
    title: { fr: "De l'exploitation réelle", en: "Hands-on operations" },
    fr: "Chez Digital Virgo, j'ai travaillé sur des clusters Kubernetes / AWS et des bases de données de production, et développé des outils d'automatisation de tâches système.",
    en: "At Digital Virgo, I worked on Kubernetes / AWS clusters and production databases, and built system task automation tools.",
  },
  {
    id: "delivery",
    keywords: /\b(clients?|customers?|onboarding|d[ée]ploiement|deployment|implementation|impl[ée]mentation|recette|uat|formation|training|go-?live|adoption|success)\b/gi,
    tracks: ["deployment", "project_product"],
    title: { fr: "Un déploiement client de A à Z", en: "A customer rollout, end to end" },
    fr: "J'ai mené de A à Z le déploiement d'un SaaS B2B de gestion de flottes : recette, mise en production et formation des utilisateurs. En freelance, je travaille directement avec les clients : je sais traduire un besoin métier en produit livré.",
    en: "I delivered a B2B fleet management SaaS end to end: acceptance testing, production release and user training. As a freelancer I work directly with clients, so I know how to turn a business need into a shipped product.",
  },
  {
    id: "product",
    keywords: /\b(product|produit|backlog|roadmap|priori\w*|agile|scrum|jira|notion|sprints?|sp[ée]cifications?|specs?|user stor\w*|owner|po|pm|discovery)\b/gi,
    tracks: ["project_product"],
    title: { fr: "Le produit au quotidien", en: "Product, day to day" },
    fr: "Sur Karrosserie.Pro et Fleatch, je gère la priorisation du backlog, les tickets et la documentation produit sous Notion ; chez Beev, je rédigeais les spécifications techniques et travaillais en sprints.",
    en: "On Karrosserie.Pro and Fleatch, I own backlog prioritization, tickets and product documentation in Notion; at Beev, I wrote technical specifications and worked in sprints.",
  },
  {
    id: "requirements",
    keywords: /\b(besoins?|requirements?|m[ée]tiers?|business|stakeholders?|parties prenantes|fonctionnel\w*|functional|refonte|transformation|syst[eè]mes? d'information)\b/gi,
    tracks: ["project_product", "deployment"],
    title: { fr: "Simplifier un SI", en: "Simplifying an information system" },
    fr: "Chez Beev, j'ai recueilli les besoins des équipes métier et remplacé plus de 6 outils fragmentés (Bubble, Make, Zapier, Airtable) par une plateforme unifiée : moins de dette, plus de fiabilité.",
    en: "At Beev, I gathered requirements from business teams and replaced 6+ fragmented tools (Bubble, Make, Zapier, Airtable) with a unified platform: less debt, more reliability.",
  },
  {
    id: "ev_domain",
    keywords: /\b(mobilit\w*|ev|[ée]lectriques?|electric|fleets?|flottes?|v[ée]hicules?|vehicles?|charging|bornes?|iot|[ée]nergie|energy|transport|logisti\w*)\b/gi,
    tracks: [],
    title: { fr: "Une vraie connaissance métier", en: "Real domain knowledge" },
    fr: "Je connais bien la mobilité électrique et la gestion de flottes : calculateur de coût total de possession, simulateur de recharge, supervision IoT de bornes.",
    en: "I know electric mobility and fleet management well: total cost of ownership calculator, charging simulator, IoT charging station monitoring.",
  },
];

/** Accroche selon la catégorie du poste : directe, tournée vers ce que tu apportes */
export const HOOKS: Record<TrackId, { fr: string; en: string }> = {
  fullstack: {
    fr: "Je construis des SaaS métier de bout en bout, du modèle de données jusqu'à la mise en production, en TypeScript, Node.js et React. C'est exactement ce que demande votre poste.",
    en: "I build business SaaS products end to end, from the data model to production, in TypeScript, Node.js and React. That is exactly what this role asks for.",
  },
  ai_integration: {
    fr: "Je construis de l'IA qui tourne en production : agents IA, RAG, MCP et workflows branchés sur Claude ou ChatGPT, intégrés dans de vrais produits SaaS. C'est le cœur de votre poste, et c'est ce que je fais au quotidien.",
    en: "I build AI that runs in production: AI agents, RAG, MCP and workflows wired to Claude or ChatGPT, built into real SaaS products. That is the core of this role, and it is what I do day to day.",
  },
  devops: {
    fr: "Je prends en charge depuis plus de 4 ans la chaîne de livraison des applications que je construis : CI/CD, Docker, Kubernetes, déploiements AWS / GCP et mises en production. Je veux maintenant m'y consacrer à plein temps.",
    en: "For 4+ years I have owned the delivery chain of the applications I build: CI/CD, Docker, Kubernetes, AWS / GCP deployments and production releases. I now want to focus on it full time.",
  },
  deployment: {
    fr: "Je fais le pont entre un produit SaaS et les clients qui l'utilisent : intégrations, recette, mise en production, formation. Développeur de formation, je comprends ce qui se passe sous le capot, et je sais l'expliquer.",
    en: "I bridge the gap between a SaaS product and the customers who use it: integrations, acceptance testing, production releases, training. An engineer by training, I understand what happens under the hood, and I can explain it.",
  },
  project_product: {
    fr: "J'ai porté des produits SaaS B2B du recueil des besoins à la mise en production. Développeur de formation, je parle le langage des équipes techniques autant que celui du métier.",
    en: "I have taken B2B SaaS products from requirements gathering to production. An engineer by training, I speak the language of technical teams as well as the business.",
  },
  nocode_ops: {
    fr: "J'automatise des processus métier avec n8n, Make, Zapier, HubSpot et Airtable, et je sais quand basculer un workflow dans le code pour le fiabiliser.",
    en: "I automate business processes with n8n, Make, Zapier, HubSpot and Airtable, and I know when to move a workflow into code to make it reliable.",
  },
};

/** Offre ERP (titre) : accroche et ambition dédiées, à la place de celles de la catégorie */
export const ERP_HOOK = {
  fr: "Ayant déjà conçu, développé et déployé un ERP sur mesure, je connais un ERP de l'intérieur : ses processus métier, son modèle de données, et ce qu'il faut pour que les équipes l'adoptent. C'est ce regard que je souhaite mettre au service de votre projet.",
  en: "Having already designed, built and rolled out a custom ERP, I know an ERP from the inside: its business processes, its data model, and what it takes for teams to adopt it. That is the perspective I want to bring to your project.",
};
export const ERP_AMBITION = {
  fr: "Ce que je cherche : piloter un ERP au cœur de l'entreprise, au plus près des équipes métier, en m'appuyant sur ce que j'ai appris en en construisant un.",
  en: "What I am looking for: owning an ERP at the heart of a company, close to the business teams, building on what I learned by building one.",
};

/** Ce que tu veux faire dans ce type de poste (paragraphe "pourquoi ce poste") */
export const AMBITIONS: Record<TrackId, { fr: string; en: string }> = {
  fullstack: {
    fr: "Ce que je cherche : une équipe produit où je peux prendre des sujets de bout en bout, proposer des choix d'architecture et voir l'impact de ce que je livre chez les utilisateurs.",
    en: "What I am looking for: a product team where I can own topics end to end, propose architecture choices and see the impact of what I ship on users.",
  },
  ai_integration: {
    fr: "Ce que je cherche : passer de l'IA « qui marche en démo » à l'IA dont les utilisateurs ne peuvent plus se passer. Concevoir les agents, les brancher sur les bonnes données, mesurer, fiabiliser.",
    en: "What I am looking for: moving from AI that works in a demo to AI users can no longer do without. Designing agents, wiring them to the right data, measuring, making them reliable.",
  },
  devops: {
    fr: "Ce que je cherche : une équipe où la fiabilité et l'automatisation sont un vrai sujet, et où mon passé de développeur aide à rapprocher les équipes produit et production.",
    en: "What I am looking for: a team where reliability and automation really matter, and where my developer background helps bring product and operations closer.",
  },
  deployment: {
    fr: "Ce que je cherche : être au contact des clients sans quitter la technique, et faire en sorte que chaque déploiement se passe bien, de la première réunion à l'adoption.",
    en: "What I am looking for: working with customers without leaving the technical side, and making every rollout a success, from the first meeting to adoption.",
  },
  project_product: {
    fr: "Ce que je cherche : porter un produit, arbitrer avec le métier et livrer avec les équipes techniques, en m'appuyant sur ma compréhension du code et de l'IA.",
    en: "What I am looking for: owning a product, making trade-offs with the business and shipping with engineering teams, building on my understanding of code and AI.",
  },
  nocode_ops: {
    fr: "Ce que je cherche : rendre les équipes plus efficaces en automatisant ce qui doit l'être, avec des outils simples quand c'est possible et du code quand c'est nécessaire.",
    en: "What I am looking for: making teams more effective by automating what should be automated, with simple tools when possible and code when needed.",
  },
};

/** Parcours raconté honnêtement : le freelance comme une force, pas un trou */
export const STORY = {
  fr: "Mon parcours n'est pas linéaire, et je le revendique. J'ai commencé à coder professionnellement en 2018, et une bonne partie de ces années s'est faite en freelance, auprès de clients qui attendaient un produit qui marche, pas des tickets fermés. J'y ai appris à porter un projet seul de bout en bout, à parler au métier autant qu'au code, et à livrer. Chez Beev, startup de la mobilité électrique, j'ai ensuite construit en équipe et en full remote le socle technique de la plateforme, et accompagné la levée de fonds de 3 M€ de 2023 puis la série A.",
  en: "My path is not a straight line, and I own that. I started coding professionally in 2018, and a good part of those years was spent freelancing, for clients who expected a product that works, not closed tickets. It taught me to carry a project alone from start to finish, to talk to the business as much as to the code, and to ship. At Beev, an electric mobility startup, I then built the platform's technical foundation as part of a fully remote team, and supported the €3M fundraise in 2023 and then the Series A.",
};

/** Secteur de l'entreprise, repéré dans l'annonce : une phrase qui montre que tu as lu l'offre */
export const SECTORS: Array<{ re: RegExp; fr: string; en: string }> = [
  { re: /\b(legal|juridique|avocats?|lawyers?|law firms?|legaltech)\b/i, fr: "le juridique, où la fiabilité des réponses compte autant que la vitesse", en: "the legal field, where reliable answers matter as much as speed" },
  { re: /\b(sant[ée]|health\w*|m[ée]dical|patients?|clinical|clinique|pharma\w*)\b/i, fr: "la santé, où chaque fonctionnalité touche des patients ou des soignants", en: "healthcare, where every feature reaches patients or caregivers" },
  { re: /\b(fintech|banques?|banking|paiements?|payments?|assurance|insurance|insurtech)\b/i, fr: "la finance, où rigueur et conformité ne sont pas négociables", en: "finance, where rigor and compliance are not optional" },
  { re: /\b(comptab\w*|accounting|factur\w*|invoic\w*|expert-?comptable)\b/i, fr: "la comptabilité et la facturation, un domaine que je connais de l'intérieur", en: "accounting and invoicing, a domain I know from the inside" },
  { re: /\b(mobilit[ée]|fleets?|flottes?|v[ée]hicules?|vehicles?|automotive|automobile|charging|bornes?)\b/i, fr: "la mobilité, un secteur dans lequel j'ai travaillé plusieurs années", en: "mobility, a sector I have worked in for several years" },
  { re: /\b(e-?commerce|retail|marketplace|commer[cç]ants?|merchants?)\b/i, fr: "le commerce en ligne, où chaque amélioration se voit vite dans les chiffres", en: "e-commerce, where every improvement shows up quickly in the numbers" },
  { re: /\b(rh|hr|human resources|ressources humaines|recrutement|recruiting|paie|payroll|talent)\b/i, fr: "les RH, où l'outil doit simplifier la vie de vraies équipes", en: "HR, where the product has to make real teams' lives easier" },
  { re: /\b(edtech|[ée]ducation|education|e-?learning|learning platform|[ée]coles?|students?|[ée]tudiants?|apprenants?|learners?)\b/i, fr: "l'éducation, où la technologie doit rester au service de l'apprentissage", en: "education, where technology has to serve learning" },
  { re: /\b([ée]nergie|energy|climat|climate|carbon|carbone|cleantech|greentech)\b/i, fr: "la transition énergétique, un sujet qui me tient à cœur depuis Beev", en: "the energy transition, a topic I have cared about since Beev" },
  { re: /\b(industrie|industrial|manufacturing|usines?|factory|supply chain|logisti\w*)\b/i, fr: "l'industrie et la logistique, où l'IA doit s'intégrer à des processus bien réels", en: "industry and logistics, where AI has to fit into very real processes" },
];

/**
 * Tes compétences réelles (et leur libellé propre). La lettre ne cite QUE celles-ci,
 * quand l'offre les mentionne — jamais un outil que tu ne maîtrises pas.
 */
export const MY_SKILLS: Array<[RegExp, string]> = [
  [/\btypescript\b/i, "TypeScript"],
  [/\bnode(\.?js)?\b/i, "Node.js"],
  [/\bnest\.?js\b/i, "NestJS"],
  [/\breact(\.?js)?\b/i, "React"],
  [/\bnext\.?js\b/i, "Next.js"],
  [/\bfigma\b/i, "Figma"],
  [/\bpostgres(ql)?\b/i, "PostgreSQL"],
  [/\bsupabase\b/i, "Supabase"],
  [/\bmysql\b/i, "MySQL"],
  [/\bredis\b/i, "Redis"],
  [/\bphp\b/i, "PHP"],
  [/\bpython\b/i, "Python"],
  [/\bpytorch\b/i, "PyTorch"],
  [/\bdocker\b/i, "Docker"],
  [/\bkubernetes|\bk8s\b/i, "Kubernetes"],
  [/\bci\/cd|\bci-cd\b|github actions/i, "CI/CD"],
  [/\baws\b|amazon web services/i, "AWS"],
  [/\bgcp\b|google cloud/i, "GCP"],
  [/\bterraform\b/i, "Terraform"],
  [/\blinux\b/i, "Linux"],
  [/\b(api rest|rest api|restful)\b/i, "API REST"],
  [/\bllms?\b|large language models?/i, "LLM"],
  [/\bclaude\b|\banthropic\b/i, "Claude"],
  [/\bopenai\b|\bchatgpt\b|\bgpt-?\d/i, "OpenAI"],
  [/\brag\b|retrieval[- ]augmented/i, "RAG"],
  [/\bmcp\b|model context protocol/i, "MCP"],
  [/\bai agents?\b|\bagents? ia\b|\bagentic\b|\bagentique\b/i, "agents IA"],
  [/\bn8n\b/i, "n8n"],
  [/\bmake\.com\b|\bintegromat\b/i, "Make"],
  [/\bzapier\b/i, "Zapier"],
  [/\bhubspot\b/i, "HubSpot"],
  [/\bairtable\b/i, "Airtable"],
  [/\bnotion\b/i, "Notion"],
  [/\bjira\b/i, "Jira"],
  [/\bscrum\b/i, "Scrum"],
  [/\bagile\b/i, "Agile"],
  [/\bddd\b|domain[- ]driven/i, "DDD"],
  [/\biot\b/i, "IoT"],
  [/factur-?x|e-?invoicing|facturation [ée]lectronique/i, "facturation électronique"],
];
