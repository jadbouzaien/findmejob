// Tourne sur apec.fr : si le worker a demandé une collecte (ou si tu cliques sur l'icône),
// fait les recherches APEC depuis la page (vrai navigateur, ton cookie DataDome) et envoie les offres au worker.
(() => {
  const BASE = location.origin;
  let running = false;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const jitter = (min, max) => sleep(min + Math.random() * (max - min));
  const bridge = (path, body) =>
    new Promise((resolve) => chrome.runtime.sendMessage({ type: "bridge", path, body }, (r) => resolve(r ?? { ok: false, error: "extension" })));
  const badge = (text, color) => chrome.runtime.sendMessage({ type: "badge", text, color });

  // ── Encart de suivi en bas à droite de la page ──
  let box;
  const COLORS = { busy: "#1d4ed8", wait: "#b45309", done: "#15803d", error: "#b91c1c" };
  function show(text, state = "busy") {
    if (!box) {
      box = document.createElement("div");
      box.style.cssText =
        "position:fixed;right:16px;bottom:16px;z-index:2147483647;max-width:340px;padding:10px 14px;border-radius:10px;" +
        "font:13px/1.4 system-ui,sans-serif;color:#fff;box-shadow:0 4px 16px rgba(0,0,0,.25);cursor:pointer";
      box.title = "Cliquer pour masquer";
      box.onclick = () => box.remove();
      document.documentElement.appendChild(box);
    }
    if (!box.isConnected) document.documentElement.appendChild(box);
    box.style.background = COLORS[state];
    box.textContent = `Find Me Job · ${text}`;
  }

  // Page de vérification DataDome (captcha) à la place du site
  const isChallenge = () => document.documentElement.innerHTML.includes("captcha-delivery.com");

  class Blocked extends Error {}
  async function apec(path, body) {
    const r = await fetch(BASE + path, {
      method: body ? "POST" : "GET",
      headers: { Accept: "application/json, text/plain, */*", ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      credentials: "include",
    });
    if (r.status === 403) throw new Blocked("bloqué");
    if (!r.ok) throw new Error(`APEC ${r.status}`);
    return r.json();
  }

  async function run(manual) {
    if (running) return;
    running = true;
    try {
      const plan = await bridge("/apec/plan");
      if (!plan.ok) {
        if (manual) show(`✗ ${plan.error}`, "error");
        return;
      }
      const p = plan.data;
      if (!manual && !p.due) return;
      if (isChallenge()) {
        show("passe la vérification APEC, la collecte se lancera ensuite.", "wait");
        return;
      }

      badge("…", COLORS.busy);
      const found = new Map();
      for (const [i, s] of p.searches.entries()) {
        for (let page = 0; page < p.maxPages; page++) {
          show(`recherche ${i + 1}/${p.searches.length} : « ${s.label} »…`);
          const body = { ...s.body, pagination: { ...s.body.pagination, startIndex: page * p.pageSize } };
          const { resultats = [] } = await apec("/cms/webservices/rechercheOffre", body);
          for (const r of resultats) if (!found.has(r.numeroOffre)) found.set(r.numeroOffre, r);
          await jitter(1500, 3500);
          const last = resultats.at(-1)?.datePublication;
          if (resultats.length < p.pageSize || (last && new Date(last).getTime() < p.since)) break;
        }
      }

      const results = [...found.values()];
      const f = await bridge("/apec/filter", { results });
      if (!f.ok) throw new Error(f.error);

      // Détail des nouvelles offres ; si APEC bloque en cours de route, on envoie quand même ce qu'on a
      const details = {};
      let blocked = false;
      const todo = f.data.needDetail;
      for (const [i, n] of todo.entries()) {
        show(`détail des nouvelles offres ${i + 1}/${todo.length}…`);
        try {
          details[n] = await apec(p.detailPrefix + encodeURIComponent(n));
        } catch (e) {
          if (e instanceof Blocked) {
            blocked = true;
            break;
          }
        }
        await jitter(1500, 3000);
      }

      show("envoi au worker…");
      const r = await bridge("/apec/ingest", { results, details });
      if (!r.ok) throw new Error(r.error);
      if (blocked) bridge("/apec/log", { message: "bloqué (403) pendant le chargement des détails" });
      show(
        `✓ ${r.data.relevant} offres pertinentes, ${r.data.inserted} nouvelles` + (blocked ? " (certains détails manquent, APEC a bloqué)" : ""),
        "done",
      );
      badge(String(r.data.inserted || "✓"), COLORS.done);
    } catch (e) {
      badge("!", COLORS.error);
      if (e instanceof Blocked) {
        show("APEC a bloqué la collecte : recharge la page et passe la vérification, elle reprendra.", "error");
        bridge("/apec/log", { message: "bloqué (403) pendant les recherches" });
      } else show(`✗ ${e.message}`, "error");
    } finally {
      running = false;
    }
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg?.type !== "run") return;
    run(true);
    sendResponse({ ok: true });
  });

  run(false);
})();
