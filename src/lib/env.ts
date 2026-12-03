import { config } from "dotenv";
import { resolve } from "node:path";

config({ path: resolve(process.cwd(), ".env"), quiet: true });

function required(name: string) {
  const v = process.env[name];
  if (!v) throw new Error(`${name} manquant : copie .env.example vers .env et renseigne-le`);
  return v;
}

export const env = {
  databaseUrl: required("DATABASE_URL"),
  telegramToken: process.env.TELEGRAM_BOT_TOKEN ?? "",
  telegramChatId: process.env.TELEGRAM_CHAT_ID ?? "",
  dashboardUrl: process.env.DASHBOARD_URL ?? "http://localhost:3100",
  franceTravailId: process.env.FRANCE_TRAVAIL_CLIENT_ID ?? "",
  franceTravailSecret: process.env.FRANCE_TRAVAIL_CLIENT_SECRET ?? "",
  apecCookie: process.env.APEC_COOKIE ?? "",
  apecUserAgent:
    process.env.APEC_USER_AGENT ||
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1",
  /** Navigateur où est installée l'extension APEC (nom d'app macOS, ex : "Google Chrome") ; vide = navigateur par défaut */
  apecBrowser: process.env.APEC_BROWSER ?? "",
};
