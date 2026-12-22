// Modèle de données de l'application.
// Tout est stocké dans un seul document JSON (type `Db`), chiffré par Rust.

export type Id = string;

export interface Client {
  id: Id;
  nom: string;
  telephone: string;
  adresse: string;
  notes: string;
  creeLe: string; // ISO
}

export interface Vehicule {
  id: Id;
  clientId: Id;
  immatriculation: string;
  marque: string;
  modele: string;
  annee: string;
  kilometrage: number | null;
  vin: string;
  couleur: string;
  notes: string;
  creeLe: string;
  ancienProprietaire?: string; // nom figé si le client a été supprimé (clientId vide)
}

/** Véhicule sur lequel une pièce se monte. `modele: null` = tous les modèles de la marque. */
export interface Compatibilite {
  marque: string;
  modele: string | null;
}

export interface Piece {
  id: Id;
  reference: string;
  designation: string;
  categorie: string;
  marque: string; // marque de la pièce (Bosch, Valeo…), facultative
  compatibilites: Compatibilite[]; // vide = pièce universelle
  prixAchat: number;
  prixVente: number;
  quantite: number;
  seuilAlerte: number;
  creeLe: string;
}

export type TypeMouvement = "entree" | "sortie" | "ajustement" | "annulation";

export interface MouvementStock {
  id: Id;
  pieceId: Id;
  date: string;
  type: TypeMouvement;
  quantite: number; // positif = entrée en stock, négatif = sortie
  motif: string;
  factureId?: Id;
  pieceDesignation?: string; // nom figé si la pièce a été supprimée
}

export type TypeLigne = "service" | "piece";

export interface LigneFacture {
  id: Id;
  type: TypeLigne;
  pieceId?: Id;
  reference?: string;
  designation: string;
  quantite: number;
  prixUnitaire: number;
}

export type UniteGarantie = "jours" | "mois";

export interface Garantie {
  active: boolean;
  duree: number;
  unite: UniteGarantie;
  limiteKm: number | null;
  conditions: string;
}

export interface Totaux {
  sousTotal: number;
  remise: number;
  totalHT: number;
  montantTva: number;
  totalTTC: number;
}

export interface Facture {
  id: Id;
  numero: string; // F-2026-0001
  numeroGarantie: string; // G-2026-0001
  date: string; // YYYY-MM-DD
  clientId: Id;
  vehiculeId: Id | null;
  kilometrage: number | null;
  // Copies figées au moment de la facture (pour réimprimer à l'identique).
  client: { nom: string; telephone: string; adresse: string };
  vehicule: { immatriculation: string; marque: string; modele: string; annee: string } | null;
  lignes: LigneFacture[];
  tvaActive: boolean;
  tauxTva: number;
  remise: number;
  totaux: Totaux;
  payee: boolean;
  annulee: boolean;
  annuleeLe?: string;
  garantie: Garantie;
  notes: string;
  creeLe: string;
}

export interface Parametres {
  adresse: string;
  telephone: string;
  email: string;
  rc: string;
  nif: string;
  nis: string;
  art: string;
  tauxTvaDefaut: number;
  garantieDureeDefaut: number;
  garantieUniteDefaut: UniteGarantie;
  conditionsGarantie: string;
  piedFacture: string;
  compteurs: Record<string, number>; // année -> dernier numéro utilisé
}

export interface MarqueVehicule {
  nom: string;
  modeles: string[];
}

/** Listes de suggestions, modifiables dans l'onglet « Listes ». */
export interface Listes {
  categories: string[];
  marquesPieces: string[];
  marquesVehicules: MarqueVehicule[];
}

export interface Db {
  version: 1;
  listes: Listes;
  clients: Client[];
  vehicules: Vehicule[];
  pieces: Piece[];
  mouvements: MouvementStock[];
  factures: Facture[];
  parametres: Parametres;
}

export interface AppInfo {
  shopName: string;
  version: string;
  dataExists: boolean;
  authEnabled: boolean;
  unlocked: boolean;
  dataDir: string;
}
