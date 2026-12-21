// Pont entre l'interface et Rust (src-tauri/src/lib.rs).
// En dehors de Tauri (simple navigateur, pour le développement de l'interface),
// un faux backend en localStorage est utilisé : aucune donnée n'y est chiffrée.

import { invoke } from "@tauri-apps/api/core";
import type { AppInfo } from "./types";

const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

const DEV_KEY = "garage-dev-data";
const DEV_AUTH = "garage-dev-auth";

function devAuth(): { username: string; password: string } | null {
  const raw = localStorage.getItem(DEV_AUTH);
  return raw ? JSON.parse(raw) : null;
}

export const backend = {
  isTauri,

  async appInfo(): Promise<AppInfo> {
    if (isTauri) return invoke<AppInfo>("app_info");
    return {
      shopName: "NOM DU GARAGE (mode navigateur)",
      version: "dev",
      dataExists: localStorage.getItem(DEV_KEY) !== null,
      authEnabled: devAuth() !== null,
      unlocked: false,
      dataDir: "localStorage",
    };
  },

  /** Renvoie le JSON des données, ou "null" au premier démarrage. */
  async unlock(username: string, password: string): Promise<string> {
    if (isTauri) return invoke<string>("unlock", { username, password });
    const auth = devAuth();
    if (auth && (auth.username.toLowerCase() !== username.trim().toLowerCase() || auth.password !== password)) {
      throw "Nom d'utilisateur ou mot de passe incorrect.";
    }
    return localStorage.getItem(DEV_KEY) ?? "null";
  },

  async save(data: string): Promise<void> {
    if (isTauri) return invoke("save", { data });
    localStorage.setItem(DEV_KEY, data);
  },

  async lock(): Promise<void> {
    if (isTauri) return invoke("lock");
  },

  async setAuth(enabled: boolean, username: string, password: string, currentPassword: string): Promise<void> {
    if (isTauri) return invoke("set_auth", { enabled, username, password, currentPassword });
    const auth = devAuth();
    if (auth && auth.password !== currentPassword) throw "Mot de passe actuel incorrect.";
    if (enabled) localStorage.setItem(DEV_AUTH, JSON.stringify({ username: username.trim(), password }));
    else localStorage.removeItem(DEV_AUTH);
  },

  async backupNow(): Promise<string> {
    if (isTauri) return invoke<string>("backup_now");
    return "(mode navigateur : pas de sauvegarde)";
  },

  async openBackupsFolder(): Promise<void> {
    if (isTauri) return invoke("open_backups_folder");
  },

  /** Enregistre le PDF dans Documents\<garage>\Factures et l'ouvre. */
  async savePdf(fileName: string, bytes: Uint8Array): Promise<string> {
    if (isTauri) return invoke<string>("save_pdf", { fileName, bytes: Array.from(bytes) });
    const blob = new Blob([bytes as BlobPart], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);
    window.open(url, "_blank");
    return fileName;
  },
};

/** Les erreurs Rust arrivent comme simples chaînes. */
export function errorMessage(e: unknown): string {
  if (typeof e === "string") return e;
  if (e instanceof Error) return e.message;
  return "Erreur inconnue";
}
