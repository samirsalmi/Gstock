// Fournisseurs et achats de pièces. Un achat fait entrer les pièces en stock
// et met à jour leur prix d'achat ; le supprimer les retire du stock.

import type { Achat, Db, Fournisseur, LigneAchat } from "./types";
import { mouvement } from "./billing";
import { nowIso, round2, uid } from "./utils";

export function enregistrerFournisseur(d: Db, data: Omit<Fournisseur, "id" | "creeLe">, id?: string): Fournisseur {
  if (id) {
    const f = d.fournisseurs.find((x) => x.id === id);
    if (!f) throw new Error("Fournisseur introuvable");
    Object.assign(f, data);
    // Les achats gardent le nom à jour quand on renomme le fournisseur.
    for (const a of d.achats) if (a.fournisseurId === id) a.fournisseurNom = f.nom;
    return f;
  }
  const f: Fournisseur = { id: uid(), creeLe: nowIso(), ...data };
  d.fournisseurs.push(f);
  return f;
}

/** Supprime le fournisseur ; ses achats restent, avec son nom en copie. */
export function supprimerFournisseur(d: Db, id: string) {
  for (const a of d.achats) if (a.fournisseurId === id) a.fournisseurId = null;
  d.fournisseurs = d.fournisseurs.filter((x) => x.id !== id);
}

export interface NouvelAchat {
  date: string;
  fournisseurId: string | null;
  reference: string;
  lignes: Omit<LigneAchat, "id" | "designation">[];
  notes: string;
}

export function creerAchat(d: Db, input: NouvelAchat): Achat {
  const fournisseur = input.fournisseurId ? d.fournisseurs.find((x) => x.id === input.fournisseurId) ?? null : null;
  const lignes: LigneAchat[] = [];
  for (const l of input.lignes) {
    const p = d.pieces.find((x) => x.id === l.pieceId);
    if (!p || !(l.quantite > 0)) continue;
    lignes.push({ id: uid(), pieceId: p.id, designation: p.designation, quantite: l.quantite, prixUnitaire: l.prixUnitaire });
  }
  if (lignes.length === 0) throw new Error("Ajoutez au moins une pièce avec une quantité.");
  const achat: Achat = {
    id: uid(),
    date: input.date,
    fournisseurId: fournisseur?.id ?? null,
    fournisseurNom: fournisseur?.nom ?? "",
    reference: input.reference.trim(),
    lignes,
    total: round2(lignes.reduce((s, l) => s + l.quantite * l.prixUnitaire, 0)),
    notes: input.notes.trim(),
    creeLe: nowIso(),
  };
  const motif = fournisseur ? `Achat ${fournisseur.nom}` : "Achat";
  for (const l of lignes) {
    const p = d.pieces.find((x) => x.id === l.pieceId)!;
    if (l.prixUnitaire > 0) p.prixAchat = l.prixUnitaire;
    mouvement(d, p, l.quantite, "entree", achat.reference ? `${motif} (${achat.reference})` : motif);
  }
  d.achats.push(achat);
  return achat;
}

/** Supprime un achat et retire ses pièces du stock (les pièces supprimées entre-temps sont ignorées). */
export function supprimerAchat(d: Db, id: string) {
  const a = d.achats.find((x) => x.id === id);
  if (!a) return;
  for (const l of a.lignes) {
    const p = d.pieces.find((x) => x.id === l.pieceId);
    if (p) mouvement(d, p, -l.quantite, "ajustement", `Suppression achat ${a.fournisseurNom || ""} ${a.reference}`.trim());
  }
  d.achats = d.achats.filter((x) => x.id !== id);
}
