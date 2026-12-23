// Atelier : interventions (travail sur un véhicule) et devis.
// Une intervention suit le véhicule de son arrivée à sa sortie ; on y ajoute les travaux
// au fur et à mesure, puis on en tire un devis ou une facture. Les pièces ne sortent du stock
// qu'à la facture.

import type { Db, Devis, Intervention, LigneFacture, StatutIntervention } from "./types";
import { calculerTotaux, copies, preparerLignes } from "./billing";
import { nowIso, uid } from "./utils";

export const STATUTS: { id: StatutIntervention; label: string }[] = [
  { id: "recu", label: "Reçu" },
  { id: "en_cours", label: "En cours" },
  { id: "pret", label: "Prêt" },
  { id: "livre", label: "Livré" },
];
export const libelleStatut = (s: StatutIntervention) => STATUTS.find((x) => x.id === s)!.label;

function numeroSuivant(compteurs: Record<string, number>, prefixe: string, date: string, pris: (n: string) => boolean): string {
  const annee = date.slice(0, 4);
  let n = (compteurs[annee] ?? 0) + 1;
  const fmt = (k: number) => `${prefixe}-${annee}-${String(k).padStart(4, "0")}`;
  while (pris(fmt(n))) n++;
  compteurs[annee] = n;
  return fmt(n);
}

export function apercuNumeroDevis(d: Db, date: string): string {
  const copie = { ...d.parametres.compteursDevis };
  return numeroSuivant(copie, "D", date, (n) => d.devis.some((x) => x.numero === n));
}

// ---------- Interventions ----------

export interface NouvelleIntervention {
  clientId: string;
  vehiculeId: string | null;
  kilometrage: number | null;
  demande: string;
  dateEntree: string;
}

export function creerIntervention(d: Db, input: NouvelleIntervention): Intervention {
  const { vehiculeRef, client, vehicule } = copies(d, input.clientId, input.vehiculeId);
  const i: Intervention = {
    id: uid(),
    numero: numeroSuivant(d.parametres.compteursInterventions, "OR", input.dateEntree, (n) => d.interventions.some((x) => x.numero === n)),
    clientId: input.clientId,
    vehiculeId: vehiculeRef?.id ?? null,
    client,
    vehicule,
    kilometrage: input.kilometrage,
    demande: input.demande.trim(),
    statut: "recu",
    dateEntree: input.dateEntree,
    lignes: [],
    notes: "",
    creeLe: nowIso(),
  };
  if (vehiculeRef && input.kilometrage && input.kilometrage > (vehiculeRef.kilometrage ?? 0)) {
    vehiculeRef.kilometrage = input.kilometrage;
  }
  d.interventions.push(i);
  return i;
}

export function changerStatut(d: Db, id: string, statut: StatutIntervention, aujourdhui: string) {
  const i = d.interventions.find((x) => x.id === id);
  if (!i) return;
  i.statut = statut;
  if (statut === "livre") i.dateSortie ??= aujourdhui;
  else delete i.dateSortie;
}

export function enregistrerTravaux(d: Db, id: string, lignes: LigneFacture[], notes: string, demande: string) {
  const i = d.interventions.find((x) => x.id === id);
  if (!i) return;
  i.lignes = lignes.filter((l) => l.designation.trim() || l.prixUnitaire);
  i.notes = notes.trim();
  i.demande = demande.trim();
}

export function supprimerIntervention(d: Db, id: string) {
  d.interventions = d.interventions.filter((x) => x.id !== id);
  // Les devis et factures liés restent, avec leurs propres copies.
}

/** Montant estimé des travaux d'une intervention (hors TVA). */
export function totalTravaux(i: Pick<Intervention, "lignes">): number {
  return calculerTotaux(i.lignes, 0, false, 0).totalTTC;
}

// ---------- Devis ----------

export interface NouveauDevis {
  date: string;
  validiteJours: number;
  clientId: string;
  vehiculeId: string | null;
  kilometrage: number | null;
  lignes: LigneFacture[];
  tvaActive: boolean;
  tauxTva: number;
  remise: number;
  notes: string;
  interventionId?: string;
}

export function creerDevis(d: Db, input: NouveauDevis): Devis {
  const { vehiculeRef, client, vehicule } = copies(d, input.clientId, input.vehiculeId);
  const lignes = preparerLignes(d, input.lignes);
  const dv: Devis = {
    id: uid(),
    numero: numeroSuivant(d.parametres.compteursDevis, "D", input.date, (n) => d.devis.some((x) => x.numero === n)),
    date: input.date,
    validiteJours: input.validiteJours,
    clientId: input.clientId,
    vehiculeId: vehiculeRef?.id ?? null,
    kilometrage: input.kilometrage,
    client,
    vehicule,
    lignes,
    tvaActive: input.tvaActive,
    tauxTva: input.tauxTva,
    remise: input.remise,
    totaux: calculerTotaux(lignes, input.remise, input.tvaActive, input.tauxTva),
    statut: "en_attente",
    interventionId: input.interventionId,
    notes: input.notes.trim(),
    creeLe: nowIso(),
  };
  d.devis.push(dv);
  return dv;
}

/** Modifie un devis existant (un devis n'engage rien : il reste modifiable). */
export function modifierDevis(d: Db, id: string, input: NouveauDevis) {
  const dv = d.devis.find((x) => x.id === id);
  if (!dv) throw new Error("Devis introuvable");
  const { vehiculeRef, client, vehicule } = copies(d, input.clientId, input.vehiculeId);
  const lignes = preparerLignes(d, input.lignes);
  Object.assign(dv, {
    date: input.date,
    validiteJours: input.validiteJours,
    clientId: input.clientId,
    vehiculeId: vehiculeRef?.id ?? null,
    kilometrage: input.kilometrage,
    client,
    vehicule,
    lignes,
    tvaActive: input.tvaActive,
    tauxTva: input.tauxTva,
    remise: input.remise,
    totaux: calculerTotaux(lignes, input.remise, input.tvaActive, input.tauxTva),
    notes: input.notes.trim(),
  });
}

export function supprimerDevis(d: Db, id: string) {
  d.devis = d.devis.filter((x) => x.id !== id);
}
