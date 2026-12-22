import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function uid(): string {
  return crypto.randomUUID();
}

export function nowIso(): string {
  return new Date().toISOString();
}

/** Date du jour au format YYYY-MM-DD (heure locale). */
export function today(): string {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const j = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${j}`;
}

/** Recherche insensible à la casse et aux accents. */
export function normalize(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function matches(query: string, ...fields: (string | number | null | undefined)[]): boolean {
  const q = normalize(query);
  if (!q) return true;
  return fields.some((f) => f !== null && f !== undefined && normalize(String(f)).includes(q));
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export const NOMBRE_INVALIDE = "Nombre non reconnu. Écrivez par exemple 12500, 12 500 ou 12500,50.";

/**
 * Lit une saisie ("12 500", "1 250,50"). Renvoie null si elle est vide ou ambiguë :
 * "12.500" peut vouloir dire 12500 ou 12,5, donc on refuse au lieu de deviner.
 */
export function lireNombre(v: string): number | null {
  const s = v.replace(/\s/g, "");
  return /^-?\d+([.,]\d{1,2})?$/.test(s) ? Number(s.replace(",", ".")) : null;
}

/** Vrai si le champ est rempli mais illisible, ou négatif. Un champ vide n'est pas une erreur ici. */
export function saisieInvalide(v: string): boolean {
  if (!v.trim()) return false;
  const n = lireNombre(v);
  return n === null || n < 0;
}

/** Comme lireNombre, mais 0 si la saisie est vide ou illisible. À valider avant d'enregistrer. */
export function parseNumber(v: string): number {
  return lireNombre(v) ?? 0;
}
