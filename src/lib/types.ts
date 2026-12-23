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
  coutUnitaire?: number; // prix d'achat de la pièce au moment de la facture (pour la marge)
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

export type ModePaiement = "especes" | "cheque" | "virement" | "carte" | "autre";

export interface Paiement {
  id: Id;
  date: string; // YYYY-MM-DD
  montant: number;
  mode: ModePaiement;
  note: string;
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
  payee: boolean; // vrai quand les paiements couvrent le total (tenu à jour automatiquement)
  paiements: Paiement[];
  interventionId?: Id;
  devisId?: Id;
  annulee: boolean;
  annuleeLe?: string;
  garantie: Garantie;
  notes: string;
  creeLe: string;
}

/** Prestation du catalogue (vidange, diagnostic…) avec son prix habituel. */
export interface Prestation {
  id: Id;
  designation: string;
  prix: number;
  categorie: string;
}

export type StatutDevis = "en_attente" | "accepte" | "refuse";

export interface Devis {
  id: Id;
  numero: string; // D-2026-0001
  date: string;
  validiteJours: number;
  clientId: Id;
  vehiculeId: Id | null;
  kilometrage: number | null;
  client: { nom: string; telephone: string; adresse: string };
  vehicule: { immatriculation: string; marque: string; modele: string; annee: string } | null;
  lignes: LigneFacture[];
  tvaActive: boolean;
  tauxTva: number;
  remise: number;
  totaux: Totaux;
  statut: StatutDevis;
  interventionId?: Id;
  factureId?: Id;
  notes: string;
  creeLe: string;
}

export type StatutIntervention = "recu" | "en_cours" | "pret" | "livre";

/** Travail sur un véhicule à l'atelier : on y ajoute les travaux, puis on en tire un devis ou une facture. */
export interface Intervention {
  id: Id;
  numero: string; // OR-2026-0001 (ordre de réparation)
  clientId: Id;
  vehiculeId: Id | null;
  client: { nom: string; telephone: string; adresse: string };
  vehicule: { immatriculation: string; marque: string; modele: string; annee: string } | null;
  kilometrage: number | null;
  demande: string; // ce que le client demande
  statut: StatutIntervention;
  dateEntree: string;
  dateSortie?: string;
  lignes: LigneFacture[];
  notes: string;
  factureId?: Id;
  creeLe: string;
}

export interface Fournisseur {
  id: Id;
  nom: string;
  telephone: string;
  adresse: string;
  notes: string;
  creeLe: string;
}

export interface LigneAchat {
  id: Id;
  pieceId: Id;
  designation: string;
  quantite: number;
  prixUnitaire: number;
}

export interface Achat {
  id: Id;
  date: string;
  fournisseurId: Id | null;
  fournisseurNom: string; // copie figée
  reference: string; // n° de facture du fournisseur
  lignes: LigneAchat[];
  total: number;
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
  compteurs: Record<string, number>; // année -> dernier numéro de facture utilisé
  compteursDevis: Record<string, number>;
  compteursInterventions: Record<string, number>;
  validiteDevisJours: number;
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
  devis: Devis[];
  interventions: Intervention[];
  prestations: Prestation[];
  fournisseurs: Fournisseur[];
  achats: Achat[];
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
