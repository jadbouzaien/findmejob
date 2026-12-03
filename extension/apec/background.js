// Relais entre la page apec.fr (content.js) et le worker local, + clic sur l'icône pour lancer une collecte.
const BRIDGE = "http://127.0.0.1:3101";
const APEC_URL = "https://www.apec.fr/candidat/recherche-emploi.html/emploi";

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === "badge") {
    chrome.action.setBadgeText({ text: msg.text ?? "" });
    if (msg.color) chrome.action.setBadgeBackgroundColor({ color: msg.color });
    return;
  }
  if (msg?.type !== "bridge") return;
  fetch(BRIDGE + msg.path, {
    method: msg.body ? "POST" : "GET",
    headers: msg.body ? { "Content-Type": "application/json" } : {},
    body: msg.body ? JSON.stringify(msg.body) : undefined,
  })
    .then(async (r) => {
      const data = await r.json().catch(() => ({}));
      sendResponse(r.ok ? { ok: true, data } : { ok: false, error: data.error ?? `passerelle ${r.status}` });
    })
    .catch(() => sendResponse({ ok: false, error: "worker injoignable (npm run worker est lancé ?)" }));
  return true; // réponse asynchrone
});

const runIn = (tabId) => chrome.tabs.sendMessage(tabId, { type: "run" });

chrome.action.onClicked.addListener(async (tab) => {
  // Déjà sur apec.fr : on lance la collecte dans cet onglet
  try {
    await runIn(tab.id);
    return;
  } catch {
    // pas d'extension dans cet onglet (autre site) → on ouvre APEC
  }
  const created = await chrome.tabs.create({ url: APEC_URL });
  for (let i = 0; i < 30; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    try {
      await runIn(created.id);
      return;
    } catch {
      // page pas encore prête
    }
  }
});
