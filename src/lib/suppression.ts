// Suppressions. Quand une fiche supprimée est utilisée ailleurs, l'autre fiche garde une copie
// texte de ce qu'elle utilisait, pour que rien ne s'affiche vide :
// - les factures gardent déjà le nom du client, le véhicule et chaque ligne (désignation, référence, prix) ;
// - un véhicule dont le client est supprimé garde le nom de l'ancien propriétaire ;
// - les mouvements de stock d'une pièce supprimée gardent sa désignation ;
// - interventions, devis et achats gardent leurs propres copies (client, véhicule, fournisseur, lignes).

import type { Db } from "./types";
import { mouvement } from "./billing";

export function supprimerClient(d: Db, id: string) {
  const c = d.clients.find((x) => x.id === id);
  if (!c) return;
  for (const v of d.vehicules) {
    if (v.clientId !== id) continue;
    v.clientId = "";
    v.ancienProprietaire = c.nom;
  }
  d.clients = d.clients.filter((x) => x.id !== id);
}

export function supprimerVehicule(d: Db, id: string) {
  d.vehicules = d.vehicules.filter((x) => x.id !== id);
}

export function supprimerPiece(d: Db, id: string) {
  const p = d.pieces.find((x) => x.id === id);
  if (!p) return;
  for (const m of d.mouvements) if (m.pieceId === id) m.pieceDesignation = p.designation;
  d.pieces = d.pieces.filter((x) => x.id !== id);
}

/**
 * Supprime une facture. Si elle n'était pas annulée, ses pièces reviennent en stock.
 * Le compteur de numéros n'est pas modifié : un numéro supprimé n'est jamais réutilisé.
 */
export function supprimerFacture(d: Db, id: string) {
  const f = d.factures.find((x) => x.id === id);
  if (!f) return;
  if (!f.annulee) {
    for (const l of f.lignes) {
      if (l.type !== "piece" || !l.pieceId) continue;
      const p = d.pieces.find((x) => x.id === l.pieceId);
      if (p) mouvement(d, p, l.quantite, "annulation", `Suppression facture ${f.numero}`, f.id);
    }
  }
  // L'intervention et le devis d'origine redeviennent « sans facture » : on peut refaire la facture depuis eux.
  for (const i of d.interventions) if (i.factureId === id) delete i.factureId;
  for (const dv of d.devis) if (dv.factureId === id) delete dv.factureId;
  d.factures = d.factures.filter((x) => x.id !== id);
}
