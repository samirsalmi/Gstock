// Listes de suggestions : catégories, marques de pièces, marques et modèles de véhicules.
// Toute nouvelle valeur saisie est ajoutée automatiquement. Les pièces et véhicules gardent
// le nom en texte : renommer ou fusionner une entrée met donc à jour toutes les fiches.
// Les factures déjà émises ne changent pas (ce sont des copies figées).

import { CATEGORIES, MARQUES_PIECES, MARQUES_VEHICULES } from "./catalogue";
import type { Compatibilite, Db, Listes, MarqueVehicule, Piece } from "./types";
import { normalize } from "./utils";

export type TypeListe = "categories" | "marquesPieces" | "marquesVehicules" | "modeles";

export const memeNom = (a: string, b: string) => normalize(a) === normalize(b);
const nettoyer = (v: string) => v.trim().replace(/\s+/g, " ");
export const trier = (l: string[]) => [...l].sort((a, b) => a.localeCompare(b, "fr", { numeric: true }));

export function listesParDefaut(): Listes {
  return {
    categories: [...CATEGORIES],
    marquesPieces: [...MARQUES_PIECES],
    marquesVehicules: MARQUES_VEHICULES.map((m) => ({ nom: m.nom, modeles: [...m.modeles] })),
  };
}

/** Ajoute `v` à la liste si absente ; renvoie l'orthographe déjà enregistrée ("renault" -> "Renault"). */
function ajouter(liste: string[], v: string): string {
  const val = nettoyer(v);
  if (!val) return "";
  const existe = liste.find((x) => memeNom(x, val));
  if (existe) return existe;
  liste.push(val);
  return val;
}

export function trouverMarque(d: Pick<Db, "listes">, nom: string): MarqueVehicule | undefined {
  return d.listes.marquesVehicules.find((m) => memeNom(m.nom, nom));
}

export const ajouterCategorie = (d: Db, v: string) => ajouter(d.listes.categories, v);
export const ajouterMarquePiece = (d: Db, v: string) => ajouter(d.listes.marquesPieces, v);

export function ajouterMarqueVehicule(d: Db, nom: string): string {
  const val = nettoyer(nom);
  if (!val) return "";
  const m = trouverMarque(d, val);
  if (m) return m.nom;
  d.listes.marquesVehicules.push({ nom: val, modeles: [] });
  return val;
}

export function ajouterModele(d: Db, marque: string, modele: string): string {
  const nomMarque = ajouterMarqueVehicule(d, marque);
  if (!nomMarque) return nettoyer(modele);
  return ajouter(trouverMarque(d, nomMarque)!.modeles, modele);
}

/** Enregistre dans les listes tout ce qu'une pièce utilise, et renvoie les valeurs normalisées. */
export function enregistrerValeursPiece(d: Db, p: Pick<Piece, "categorie" | "marque" | "compatibilites">) {
  p.categorie = ajouterCategorie(d, p.categorie);
  p.marque = ajouterMarquePiece(d, p.marque);
  const vues = new Set<string>();
  p.compatibilites = p.compatibilites
    .map((c) => {
      const marque = ajouterMarqueVehicule(d, c.marque);
      const modele = c.modele ? ajouterModele(d, marque, c.modele) : null;
      return { marque, modele };
    })
    .filter((c) => {
      const cle = `${normalize(c.marque)}|${normalize(c.modele ?? "*")}`;
      if (!c.marque || vues.has(cle)) return false;
      vues.add(cle);
      return true;
    });
}

// ---------- Utilisation ----------

export function usage(d: Db, type: TypeListe, nom: string, marque?: string): { vehicules: number; pieces: number } {
  switch (type) {
    case "categories":
      return { vehicules: 0, pieces: d.pieces.filter((p) => memeNom(p.categorie, nom)).length };
    case "marquesPieces":
      return { vehicules: 0, pieces: d.pieces.filter((p) => memeNom(p.marque, nom)).length };
    case "marquesVehicules":
      return {
        vehicules: d.vehicules.filter((v) => memeNom(v.marque, nom)).length,
        pieces: d.pieces.filter((p) => p.compatibilites.some((c) => memeNom(c.marque, nom))).length,
      };
    case "modeles":
      return {
        vehicules: d.vehicules.filter((v) => memeNom(v.marque, marque!) && memeNom(v.modele, nom)).length,
        pieces: d.pieces.filter((p) => p.compatibilites.some((c) => memeNom(c.marque, marque!) && c.modele && memeNom(c.modele, nom))).length,
      };
  }
}

export function libelleUsage(u: { vehicules: number; pieces: number }): string {
  const parts = [];
  if (u.pieces) parts.push(`${u.pieces} pièce${u.pieces > 1 ? "s" : ""}`);
  if (u.vehicules) parts.push(`${u.vehicules} véhicule${u.vehicules > 1 ? "s" : ""}`);
  return parts.join(", ");
}

// ---------- Renommer, fusionner, supprimer ----------

function dedoublonnerCompat(l: Compatibilite[]): Compatibilite[] {
  const vues = new Set<string>();
  return l.filter((c) => {
    const cle = `${normalize(c.marque)}|${normalize(c.modele ?? "*")}`;
    if (vues.has(cle)) return false;
    vues.add(cle);
    return true;
  });
}

/** Fusionne `source` dans `cible` : toutes les fiches passent sur `cible`, puis `source` disparaît. */
export function fusionner(d: Db, type: TypeListe, source: string, cible: string, marque?: string) {
  if (memeNom(source, cible)) return;
  switch (type) {
    case "categories":
      for (const p of d.pieces) if (memeNom(p.categorie, source)) p.categorie = cible;
      d.listes.categories = d.listes.categories.filter((x) => !memeNom(x, source));
      break;
    case "marquesPieces":
      for (const p of d.pieces) if (memeNom(p.marque, source)) p.marque = cible;
      d.listes.marquesPieces = d.listes.marquesPieces.filter((x) => !memeNom(x, source));
      break;
    case "marquesVehicules": {
      const src = trouverMarque(d, source);
      const dst = trouverMarque(d, cible);
      if (!dst) throw new Error("Marque cible introuvable");
      for (const m of src?.modeles ?? []) ajouter(dst.modeles, m);
      for (const v of d.vehicules) {
        if (!memeNom(v.marque, source)) continue;
        v.marque = dst.nom;
        if (v.modele) v.modele = ajouter(dst.modeles, v.modele);
      }
      for (const p of d.pieces) {
        p.compatibilites = dedoublonnerCompat(
          p.compatibilites.map((c) =>
            memeNom(c.marque, source) ? { marque: dst.nom, modele: c.modele ? ajouter(dst.modeles, c.modele) : null } : c,
          ),
        );
      }
      d.listes.marquesVehicules = d.listes.marquesVehicules.filter((m) => !memeNom(m.nom, source));
      break;
    }
    case "modeles": {
      const m = trouverMarque(d, marque!);
      if (!m) throw new Error("Marque introuvable");
      for (const v of d.vehicules) if (memeNom(v.marque, m.nom) && memeNom(v.modele, source)) v.modele = cible;
      for (const p of d.pieces) {
        p.compatibilites = dedoublonnerCompat(
          p.compatibilites.map((c) =>
            memeNom(c.marque, m.nom) && c.modele && memeNom(c.modele, source) ? { ...c, modele: cible } : c,
          ),
        );
      }
      m.modeles = m.modeles.filter((x) => !memeNom(x, source));
      break;
    }
  }
}

/** Renomme une entrée. Si le nouveau nom existe déjà, les deux sont fusionnées. Renvoie true en cas de fusion. */
export function renommer(d: Db, type: TypeListe, ancien: string, nouveau: string, marque?: string): boolean {
  const val = nettoyer(nouveau);
  if (!val) throw new Error("Le nom ne peut pas être vide.");
  const liste =
    type === "categories"
      ? d.listes.categories
      : type === "marquesPieces"
        ? d.listes.marquesPieces
        : type === "marquesVehicules"
          ? d.listes.marquesVehicules.map((m) => m.nom)
          : trouverMarque(d, marque!)?.modeles ?? [];
  const autre = liste.find((x) => memeNom(x, val) && !memeNom(x, ancien));
  if (autre) {
    fusionner(d, type, ancien, autre, marque);
    return true;
  }
  // Même nom (simple changement de majuscules/accents) ou nom libre : on remplace partout.
  const remplacer = (x: string) => (memeNom(x, ancien) ? val : x);
  switch (type) {
    case "categories":
      d.listes.categories = d.listes.categories.map(remplacer);
      for (const p of d.pieces) p.categorie = remplacer(p.categorie);
      break;
    case "marquesPieces":
      d.listes.marquesPieces = d.listes.marquesPieces.map(remplacer);
      for (const p of d.pieces) p.marque = remplacer(p.marque);
      break;
    case "marquesVehicules":
      for (const m of d.listes.marquesVehicules) m.nom = remplacer(m.nom);
      for (const v of d.vehicules) v.marque = remplacer(v.marque);
      for (const p of d.pieces) for (const c of p.compatibilites) c.marque = remplacer(c.marque);
      break;
    case "modeles": {
      const m = trouverMarque(d, marque!);
      if (!m) throw new Error("Marque introuvable");
      m.modeles = m.modeles.map(remplacer);
      for (const v of d.vehicules) if (memeNom(v.marque, m.nom)) v.modele = remplacer(v.modele);
      for (const p of d.pieces)
        for (const c of p.compatibilites) if (memeNom(c.marque, m.nom) && c.modele) c.modele = remplacer(c.modele);
      break;
    }
  }
  return false;
}

/** Supprime une entrée inutilisée. Refuse si une fiche l'utilise encore. */
export function supprimer(d: Db, type: TypeListe, nom: string, marque?: string) {
  const u = usage(d, type, nom, marque);
  if (u.pieces || u.vehicules) {
    throw new Error(`Encore utilisée par ${libelleUsage(u)}. Fusionnez-la d'abord dans une autre entrée.`);
  }
  switch (type) {
    case "categories":
      d.listes.categories = d.listes.categories.filter((x) => !memeNom(x, nom));
      break;
    case "marquesPieces":
      d.listes.marquesPieces = d.listes.marquesPieces.filter((x) => !memeNom(x, nom));
      break;
    case "marquesVehicules":
      d.listes.marquesVehicules = d.listes.marquesVehicules.filter((m) => !memeNom(m.nom, nom));
      break;
    case "modeles": {
      const m = trouverMarque(d, marque!);
      if (m) m.modeles = m.modeles.filter((x) => !memeNom(x, nom));
      break;
    }
  }
}

// ---------- Compatibilité pièce / véhicule ----------

export function libelleCompat(c: Compatibilite): string {
  return c.modele ? `${c.marque} ${c.modele}` : `${c.marque} (tous modèles)`;
}

/** "compatible" = la pièce cite ce véhicule ; "universelle" = aucune restriction ; "autre" = prévue pour d'autres véhicules. */
export function compatibilite(p: Piece, marque: string, modele: string): "compatible" | "universelle" | "autre" {
  if (p.compatibilites.length === 0) return "universelle";
  const ok = p.compatibilites.some((c) => memeNom(c.marque, marque) && (c.modele === null || memeNom(c.modele, modele)));
  return ok ? "compatible" : "autre";
}

// ---------- Mise à niveau des anciennes données ----------

/**
 * Crée les listes à partir du catalogue de départ et y verse les valeurs déjà saisies
 * (marques, modèles, catégories). Les fiches prennent l'orthographe de la liste
 * quand seule la casse ou les accents diffèrent ("renault" -> "Renault") ; rien d'autre ne change.
 */
export function migrerVersListes(d: Db, avaitDesListes: boolean) {
  if (!avaitDesListes) d.listes = listesParDefaut();
  for (const p of d.pieces) {
    p.marque ??= "";
    p.compatibilites ??= [];
    enregistrerValeursPiece(d, p);
  }
  for (const v of d.vehicules) {
    v.marque = ajouterMarqueVehicule(d, v.marque);
    if (v.marque && v.modele) v.modele = ajouterModele(d, v.marque, v.modele);
  }
}
