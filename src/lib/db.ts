// Valeurs par défaut et mise à niveau du document de données.

import type { Db, Parametres, Prestation } from "./types";
import { uid } from "./utils";
import { listesParDefaut, migrerVersListes } from "./listes";

export const CONDITIONS_GARANTIE_DEFAUT =
  "La garantie couvre les pièces fournies et la main-d'œuvre réalisée par notre atelier, " +
  "contre tout défaut de fabrication ou de montage. Elle ne couvre pas l'usure normale, " +
  "les accidents, une mauvaise utilisation, ni les interventions effectuées par un tiers. " +
  "Toute réclamation doit être accompagnée de la facture et du présent certificat.";

export function parametresParDefaut(): Parametres {
  return {
    adresse: "",
    telephone: "",
    email: "",
    rc: "",
    nif: "",
    nis: "",
    art: "",
    tauxTvaDefaut: 19,
    garantieDureeDefaut: 3,
    garantieUniteDefaut: "mois",
    conditionsGarantie: CONDITIONS_GARANTIE_DEFAUT,
    piedFacture: "Merci de votre confiance.",
    compteurs: {},
    compteursDevis: {},
    compteursInterventions: {},
    validiteDevisJours: 15,
  };
}

export function dbVide(): Db {
  return {
    version: 1,
    listes: listesParDefaut(),
    clients: [],
    vehicules: [],
    pieces: [],
    mouvements: [],
    factures: [],
    devis: [],
    interventions: [],
    prestations: prestationsParDefaut(),
    fournisseurs: [],
    achats: [],
    parametres: parametresParDefaut(),
  };
}

/** Complète un document lu sur disque avec les champs manquants (versions futures). */
export function normaliserDb(raw: unknown): Db {
  if (!raw || typeof raw !== "object") return dbVide();
  const r = raw as Partial<Db>;
  const d: Db = {
    version: 1,
    listes: r.listes ?? listesParDefaut(),
    clients: r.clients ?? [],
    vehicules: r.vehicules ?? [],
    pieces: r.pieces ?? [],
    mouvements: r.mouvements ?? [],
    factures: r.factures ?? [],
    devis: r.devis ?? [],
    interventions: r.interventions ?? [],
    prestations: r.prestations ?? prestationsParDefaut(),
    fournisseurs: r.fournisseurs ?? [],
    achats: r.achats ?? [],
    parametres: { ...parametresParDefaut(), ...(r.parametres ?? {}) },
  };
  // Données d'avant les listes : on les crée et on y range les marques, modèles et catégories déjà saisis.
  migrerVersListes(d, !!r.listes);
  // Paiements : une ancienne facture marquée payée reçoit un paiement du total, à sa date.
  for (const f of d.factures) {
    if (f.paiements) continue;
    f.paiements = f.payee ? [{ id: uid(), date: f.date, montant: f.totaux.totalTTC, mode: "autre", note: "Reprise" }] : [];
  }
  return d;
}

/** Quelques prestations courantes pour démarrer ; les prix se règlent dans Listes → Prestations. */
export function prestationsParDefaut(): Prestation[] {
  const p = (designation: string, categorie: string): Prestation => ({ id: uid(), designation, prix: 0, categorie });
  return [
    p("Vidange moteur (main-d'œuvre)", "Entretien"),
    p("Diagnostic électronique", "Diagnostic"),
    p("Remplacement plaquettes de frein", "Freinage"),
    p("Remplacement disques de frein", "Freinage"),
    p("Remplacement kit de distribution", "Moteur"),
    p("Remplacement embrayage", "Transmission"),
    p("Géométrie / parallélisme", "Pneus"),
    p("Montage et équilibrage pneus", "Pneus"),
    p("Recharge climatisation", "Climatisation"),
    p("Main-d'œuvre (heure)", "Main-d'œuvre"),
  ];
}
