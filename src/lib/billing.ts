// Règles métier : totaux de facture, numérotation, stock.
// Ces fonctions modifient un brouillon (`d`) passé par `update()` du store.

import type { Db, Facture, Garantie, LigneFacture, Piece, Totaux, TypeMouvement } from "./types";
import { nowIso, round2, uid } from "./utils";

export function totalLigne(l: Pick<LigneFacture, "quantite" | "prixUnitaire">): number {
  return round2((l.quantite || 0) * (l.prixUnitaire || 0));
}

/** Les prix saisis sont HT quand la TVA est active. */
export function calculerTotaux(lignes: LigneFacture[], remise: number, tvaActive: boolean, tauxTva: number): Totaux {
  const sousTotal = round2(lignes.reduce((s, l) => s + totalLigne(l), 0));
  const r = Math.min(Math.max(remise || 0, 0), sousTotal);
  const totalHT = round2(sousTotal - r);
  const montantTva = tvaActive ? round2((totalHT * (tauxTva || 0)) / 100) : 0;
  return { sousTotal, remise: r, totalHT, montantTva, totalTTC: round2(totalHT + montantTva) };
}

/** Réserve le prochain numéro de l'année : F-2026-0001 / G-2026-0001. */
export function prochainNumero(d: Db, date: string): { numero: string; numeroGarantie: string } {
  const annee = date.slice(0, 4);
  const n = (d.parametres.compteurs[annee] ?? 0) + 1;
  d.parametres.compteurs[annee] = n;
  const num = String(n).padStart(4, "0");
  return { numero: `F-${annee}-${num}`, numeroGarantie: `G-${annee}-${num}` };
}

/** Aperçu du prochain numéro sans le réserver. */
export function apercuNumero(d: Db, date: string): string {
  const annee = date.slice(0, 4);
  const n = (d.parametres.compteurs[annee] ?? 0) + 1;
  return `F-${annee}-${String(n).padStart(4, "0")}`;
}

export function mouvement(
  d: Db,
  piece: Piece,
  quantite: number,
  type: TypeMouvement,
  motif: string,
  factureId?: string,
) {
  piece.quantite = round2(piece.quantite + quantite);
  d.mouvements.push({ id: uid(), pieceId: piece.id, date: nowIso(), type, quantite, motif, factureId });
}

export interface NouvelleFacture {
  date: string;
  clientId: string;
  vehiculeId: string | null;
  kilometrage: number | null;
  lignes: LigneFacture[];
  tvaActive: boolean;
  tauxTva: number;
  remise: number;
  payee: boolean;
  garantie: Garantie;
  notes: string;
}

/** Crée la facture, sort les pièces du stock et met à jour le kilométrage du véhicule. */
export function creerFacture(d: Db, input: NouvelleFacture): Facture {
  const client = d.clients.find((c) => c.id === input.clientId);
  if (!client) throw new Error("Client introuvable");
  const vehicule = input.vehiculeId ? d.vehicules.find((v) => v.id === input.vehiculeId) ?? null : null;
  const { numero, numeroGarantie } = prochainNumero(d, input.date);
  const lignes = input.lignes
    .filter((l) => l.designation.trim() && l.quantite > 0)
    .map((l) => ({ ...l, designation: l.designation.trim() }));

  const facture: Facture = {
    id: uid(),
    numero,
    numeroGarantie,
    date: input.date,
    clientId: client.id,
    vehiculeId: vehicule?.id ?? null,
    kilometrage: input.kilometrage,
    client: { nom: client.nom, telephone: client.telephone, adresse: client.adresse },
    vehicule: vehicule
      ? { immatriculation: vehicule.immatriculation, marque: vehicule.marque, modele: vehicule.modele, annee: vehicule.annee }
      : null,
    lignes,
    tvaActive: input.tvaActive,
    tauxTva: input.tauxTva,
    remise: input.remise,
    totaux: calculerTotaux(lignes, input.remise, input.tvaActive, input.tauxTva),
    payee: input.payee,
    annulee: false,
    garantie: input.garantie,
    notes: input.notes.trim(),
    creeLe: nowIso(),
  };

  for (const l of lignes) {
    if (l.type !== "piece" || !l.pieceId) continue;
    const p = d.pieces.find((x) => x.id === l.pieceId);
    if (p) mouvement(d, p, -l.quantite, "sortie", `Facture ${numero}`, facture.id);
  }
  if (vehicule && input.kilometrage && input.kilometrage > (vehicule.kilometrage ?? 0)) {
    vehicule.kilometrage = input.kilometrage;
  }
  d.factures.push(facture);
  return facture;
}

/** Annule une facture : les pièces reviennent en stock, le numéro reste utilisé. */
export function annulerFacture(d: Db, id: string) {
  const f = d.factures.find((x) => x.id === id);
  if (!f || f.annulee) return;
  f.annulee = true;
  f.annuleeLe = nowIso();
  for (const l of f.lignes) {
    if (l.type !== "piece" || !l.pieceId) continue;
    const p = d.pieces.find((x) => x.id === l.pieceId);
    if (p) mouvement(d, p, l.quantite, "annulation", `Annulation facture ${f.numero}`, f.id);
  }
}

export function stockBas(p: Piece): boolean {
  return p.quantite <= p.seuilAlerte;
}
