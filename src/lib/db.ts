// Valeurs par défaut et mise à niveau du document de données.

import type { Db, Parametres } from "./types";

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
  };
}

export function dbVide(): Db {
  return {
    version: 1,
    clients: [],
    vehicules: [],
    pieces: [],
    mouvements: [],
    factures: [],
    parametres: parametresParDefaut(),
  };
}

/** Complète un document lu sur disque avec les champs manquants (versions futures). */
export function normaliserDb(raw: unknown): Db {
  if (!raw || typeof raw !== "object") return dbVide();
  const r = raw as Partial<Db>;
  return {
    version: 1,
    clients: r.clients ?? [],
    vehicules: r.vehicules ?? [],
    pieces: r.pieces ?? [],
    mouvements: r.mouvements ?? [],
    factures: r.factures ?? [],
    parametres: { ...parametresParDefaut(), ...(r.parametres ?? {}) },
  };
}
