// Règles métier : totaux de facture, numérotation, stock.
// Ces fonctions modifient un brouillon (`d`) passé par `update()` du store.

import type { Db, Facture, Garantie, LigneFacture, ModePaiement, Paiement, Piece, Totaux, TypeMouvement } from "./types";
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

/** Numéro de garantie associé : F-2026-0001 -> G-2026-0001. */
export function numeroGarantiePour(numero: string): string {
  return /^F-/i.test(numero) ? `G-${numero.slice(2)}` : `G-${numero}`;
}

/** Vrai si une autre facture porte déjà ce numéro (comparaison sans tenir compte des majuscules). */
export function numeroUtilise(d: Db, numero: string, saufId?: string): boolean {
  const n = numero.trim().toUpperCase();
  return d.factures.some((f) => f.id !== saufId && f.numero.toUpperCase() === n);
}

function formater(annee: string, n: number): string {
  return `F-${annee}-${String(n).padStart(4, "0")}`;
}

/** Prochain numéro libre de l'année, sans le réserver (saute les numéros déjà pris). */
export function apercuNumero(d: Db, date: string): string {
  const annee = date.slice(0, 4);
  let n = (d.parametres.compteurs[annee] ?? 0) + 1;
  while (numeroUtilise(d, formater(annee, n))) n++;
  return formater(annee, n);
}

/** Si le numéro suit le format F-AAAA-NNNN, le compteur de l'année passe au moins à NNNN. */
function avancerCompteur(d: Db, numero: string) {
  const m = /^F-(\d{4})-(\d+)$/i.exec(numero.trim());
  if (!m) return;
  const n = Number(m[2]);
  if (n > (d.parametres.compteurs[m[1]] ?? 0)) d.parametres.compteurs[m[1]] = n;
}

/**
 * Réserve le numéro de la facture : le numéro choisi s'il est fourni, sinon le prochain libre.
 * Un numéro n'est jamais réutilisé ; refuse un numéro déjà pris.
 */
export function reserverNumero(d: Db, date: string, choisi?: string): { numero: string; numeroGarantie: string } {
  const numero = (choisi?.trim() || apercuNumero(d, date)).toUpperCase();
  if (numeroUtilise(d, numero)) throw new Error(`Le numéro ${numero} est déjà utilisé par une autre facture.`);
  avancerCompteur(d, numero);
  return { numero, numeroGarantie: numeroGarantiePour(numero) };
}

/** Change le numéro d'une facture existante (et celui de sa garantie). */
export function changerNumero(d: Db, id: string, nouveau: string) {
  const f = d.factures.find((x) => x.id === id);
  if (!f) throw new Error("Facture introuvable");
  const numero = nouveau.trim().toUpperCase();
  if (!numero) throw new Error("Le numéro ne peut pas être vide.");
  if (numeroUtilise(d, numero, id)) throw new Error(`Le numéro ${numero} est déjà utilisé par une autre facture.`);
  f.numero = numero;
  f.numeroGarantie = numeroGarantiePour(numero);
  avancerCompteur(d, numero);
}

/** Prochain numéro de l'année tel que réglé dans Paramètres. */
export function prochainNumeroAnnee(d: Db, annee: string): number {
  return (d.parametres.compteurs[annee] ?? 0) + 1;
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
  numero?: string; // vide = numéro automatique
  date: string;
  clientId: string;
  vehiculeId: string | null;
  kilometrage: number | null;
  lignes: LigneFacture[];
  tvaActive: boolean;
  tauxTva: number;
  remise: number;
  paiements: Omit<Paiement, "id">[]; // paiements reçus à la création (vide = non payée)
  garantie: Garantie;
  notes: string;
  interventionId?: string;
  devisId?: string;
}

/** Copies figées du client et du véhicule, gardées sur les factures, devis et interventions. */
export function copies(d: Db, clientId: string, vehiculeId: string | null) {
  const client = d.clients.find((c) => c.id === clientId);
  if (!client) throw new Error("Client introuvable");
  const vehicule = vehiculeId ? d.vehicules.find((v) => v.id === vehiculeId) ?? null : null;
  return {
    clientRef: client,
    vehiculeRef: vehicule,
    client: { nom: client.nom, telephone: client.telephone, adresse: client.adresse },
    vehicule: vehicule
      ? { immatriculation: vehicule.immatriculation, marque: vehicule.marque, modele: vehicule.modele, annee: vehicule.annee }
      : null,
  };
}

/** Lignes nettoyées ; les pièces gardent leur prix d'achat du moment (pour calculer la marge). */
export function preparerLignes(d: Db, lignes: LigneFacture[]): LigneFacture[] {
  return lignes
    .filter((l) => l.designation.trim() && l.quantite > 0)
    .map((l) => {
      const p = l.type === "piece" && l.pieceId ? d.pieces.find((x) => x.id === l.pieceId) : undefined;
      return { ...l, designation: l.designation.trim(), coutUnitaire: p ? p.prixAchat : l.coutUnitaire };
    });
}

/** Crée la facture, sort les pièces du stock et met à jour le kilométrage du véhicule. */
export function creerFacture(d: Db, input: NouvelleFacture): Facture {
  const { clientRef, vehiculeRef, client, vehicule } = copies(d, input.clientId, input.vehiculeId);
  const { numero, numeroGarantie } = reserverNumero(d, input.date, input.numero);
  const lignes = preparerLignes(d, input.lignes);

  const facture: Facture = {
    id: uid(),
    numero,
    numeroGarantie,
    date: input.date,
    clientId: clientRef.id,
    vehiculeId: vehiculeRef?.id ?? null,
    kilometrage: input.kilometrage,
    client,
    vehicule,
    lignes,
    tvaActive: input.tvaActive,
    tauxTva: input.tauxTva,
    remise: input.remise,
    totaux: calculerTotaux(lignes, input.remise, input.tvaActive, input.tauxTva),
    payee: false,
    paiements: input.paiements.filter((x) => x.montant > 0).map((x) => ({ ...x, id: uid() })),
    interventionId: input.interventionId,
    devisId: input.devisId,
    annulee: false,
    garantie: input.garantie,
    notes: input.notes.trim(),
    creeLe: nowIso(),
  };
  majPaiement(facture);

  for (const l of lignes) {
    if (l.type !== "piece" || !l.pieceId) continue;
    const p = d.pieces.find((x) => x.id === l.pieceId);
    if (p) mouvement(d, p, -l.quantite, "sortie", `Facture ${numero}`, facture.id);
  }
  if (vehiculeRef && input.kilometrage && input.kilometrage > (vehiculeRef.kilometrage ?? 0)) {
    vehiculeRef.kilometrage = input.kilometrage;
  }
  d.factures.push(facture);
  // Liens : l'intervention et le devis d'origine pointent vers la facture.
  if (input.interventionId) {
    const i = d.interventions.find((x) => x.id === input.interventionId);
    if (i) i.factureId = facture.id;
  }
  if (input.devisId) {
    const dv = d.devis.find((x) => x.id === input.devisId);
    if (dv) {
      dv.factureId = facture.id;
      dv.statut = "accepte";
    }
  }
  return facture;
}

// ---------- Paiements ----------

export const MODES_PAIEMENT: Record<ModePaiement, string> = {
  especes: "Espèces",
  cheque: "Chèque",
  virement: "Virement",
  carte: "Carte",
  autre: "Autre",
};

export function montantPaye(f: Pick<Facture, "paiements">): number {
  return round2(f.paiements.reduce((s, p) => s + p.montant, 0));
}

export function resteAPayer(f: Pick<Facture, "paiements" | "totaux" | "annulee">): number {
  if (f.annulee) return 0;
  return Math.max(0, round2(f.totaux.totalTTC - montantPaye(f)));
}

/** « payée » suit les paiements : vrai dès qu'ils couvrent le total. */
export function majPaiement(f: Facture) {
  f.payee = f.totaux.totalTTC > 0 ? montantPaye(f) >= f.totaux.totalTTC - 0.005 : true;
}

export function ajouterPaiement(d: Db, factureId: string, p: Omit<Paiement, "id">) {
  const f = d.factures.find((x) => x.id === factureId);
  if (!f) throw new Error("Facture introuvable");
  if (!(p.montant > 0)) throw new Error("Le montant doit être supérieur à 0.");
  f.paiements.push({ ...p, id: uid() });
  majPaiement(f);
}

export function supprimerPaiement(d: Db, factureId: string, paiementId: string) {
  const f = d.factures.find((x) => x.id === factureId);
  if (!f) return;
  f.paiements = f.paiements.filter((p) => p.id !== paiementId);
  majPaiement(f);
}

/**
 * « Refaire » une facture : l'ancienne est supprimée (ses pièces reviennent en stock)
 * et la nouvelle prend le même numéro, comme une facture papier réécrite.
 */
export function refaireFacture(d: Db, ancienneId: string, input: NouvelleFacture): Facture {
  const ancienne = d.factures.find((x) => x.id === ancienneId);
  if (!ancienne) throw new Error("Facture introuvable");
  if (!ancienne.annulee) {
    for (const l of ancienne.lignes) {
      if (l.type !== "piece" || !l.pieceId) continue;
      const p = d.pieces.find((x) => x.id === l.pieceId);
      if (p) mouvement(d, p, l.quantite, "annulation", `Facture ${ancienne.numero} refaite`, ancienne.id);
    }
  }
  d.factures = d.factures.filter((x) => x.id !== ancienneId);
  const f = creerFacture(d, {
    ...input,
    numero: input.numero?.trim() || ancienne.numero,
    interventionId: input.interventionId ?? ancienne.interventionId,
    devisId: input.devisId ?? ancienne.devisId,
  });
  // Les liens qui pointaient vers l'ancienne facture suivent la nouvelle.
  for (const i of d.interventions) if (i.factureId === ancienneId) i.factureId = f.id;
  for (const dv of d.devis) if (dv.factureId === ancienneId) dv.factureId = f.id;
  return f;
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
