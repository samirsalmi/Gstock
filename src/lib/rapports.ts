// Chiffres d'une période : ventes, encaissements, marge sur pièces, achats, impayés.
// Tout est calculé à partir des factures (copies figées) : rien n'est stocké en plus.

import type { Db, Facture } from "./types";
import { MODES_PAIEMENT, montantPaye, resteAPayer, totalLigne } from "./billing";

export interface Periode {
  du: string; // YYYY-MM-DD inclus
  au: string; // YYYY-MM-DD inclus
}

export interface LigneClassement {
  designation: string;
  quantite: number;
  chiffre: number; // HT, après remise répartie
}

export interface Mois {
  mois: string; // YYYY-MM
  factures: number;
  totalHT: number;
  tva: number;
  totalTTC: number;
  encaisse: number;
  achats: number;
}

export interface Rapport {
  periode: Periode;
  factures: Facture[];
  nbFactures: number;
  totalHT: number;
  tva: number;
  totalTTC: number;
  ventesServices: number; // HT
  ventesPieces: number; // HT
  coutPieces: number;
  margePieces: number;
  encaisse: number; // paiements reçus pendant la période, quelle que soit la date de la facture
  resteDu: number; // reste à payer sur les factures de la période
  achats: number;
  parMois: Mois[];
  topPrestations: LigneClassement[];
  topPieces: LigneClassement[];
  achatsParFournisseur: { fournisseur: string; nombre: number; total: number }[];
  impayes: { facture: Facture; reste: number }[]; // toutes dates confondues
}

const dans = (date: string, p: Periode) => date >= p.du && date <= p.au;
const arrondi = (n: number) => Math.round(n * 100) / 100;

/** Part du sous-total qui reste après la remise (la remise est répartie sur toutes les lignes). */
function facteurRemise(f: Facture): number {
  return f.totaux.sousTotal > 0 ? f.totaux.totalHT / f.totaux.sousTotal : 1;
}

export function calculerRapport(d: Db, periode: Periode): Rapport {
  const factures = d.factures.filter((f) => !f.annulee && dans(f.date, periode)).sort((a, b) => a.date.localeCompare(b.date));
  const prixAchatActuel = new Map(d.pieces.map((p) => [p.id, p.prixAchat]));
  const mois = new Map<string, Mois>();
  const leMois = (date: string) => {
    const m = date.slice(0, 7);
    if (!mois.has(m)) mois.set(m, { mois: m, factures: 0, totalHT: 0, tva: 0, totalTTC: 0, encaisse: 0, achats: 0 });
    return mois.get(m)!;
  };
  const prestations = new Map<string, LigneClassement>();
  const pieces = new Map<string, LigneClassement>();
  const classer = (map: Map<string, LigneClassement>, nom: string, q: number, chiffre: number) => {
    const cle = nom.trim().toLowerCase();
    const l = map.get(cle) ?? { designation: nom.trim(), quantite: 0, chiffre: 0 };
    l.quantite += q;
    l.chiffre += chiffre;
    map.set(cle, l);
  };

  let ventesServices = 0;
  let ventesPieces = 0;
  let coutPieces = 0;
  for (const f of factures) {
    const m = leMois(f.date);
    m.factures += 1;
    m.totalHT += f.totaux.totalHT;
    m.tva += f.totaux.montantTva;
    m.totalTTC += f.totaux.totalTTC;
    const k = facteurRemise(f);
    for (const l of f.lignes) {
      const chiffre = totalLigne(l) * k;
      if (l.type === "piece") {
        ventesPieces += chiffre;
        const cout = l.coutUnitaire ?? (l.pieceId ? prixAchatActuel.get(l.pieceId) : undefined) ?? 0;
        coutPieces += cout * l.quantite;
        classer(pieces, l.designation, l.quantite, chiffre);
      } else {
        ventesServices += chiffre;
        classer(prestations, l.designation, l.quantite, chiffre);
      }
    }
  }

  let encaisse = 0;
  for (const f of d.factures) {
    if (f.annulee) continue;
    for (const p of f.paiements) {
      if (!dans(p.date, periode)) continue;
      encaisse += p.montant;
      leMois(p.date).encaisse += p.montant;
    }
  }

  const achatsPeriode = d.achats.filter((a) => dans(a.date, periode));
  const parFournisseur = new Map<string, { fournisseur: string; nombre: number; total: number }>();
  for (const a of achatsPeriode) {
    leMois(a.date).achats += a.total;
    const nom = a.fournisseurNom || "Sans fournisseur";
    const x = parFournisseur.get(nom) ?? { fournisseur: nom, nombre: 0, total: 0 };
    x.nombre += 1;
    x.total += a.total;
    parFournisseur.set(nom, x);
  }

  const somme = (fn: (f: Facture) => number) => arrondi(factures.reduce((s, f) => s + fn(f), 0));
  const tri = (map: Map<string, LigneClassement>) =>
    [...map.values()].map((l) => ({ ...l, chiffre: arrondi(l.chiffre) })).sort((a, b) => b.chiffre - a.chiffre);

  return {
    periode,
    factures,
    nbFactures: factures.length,
    totalHT: somme((f) => f.totaux.totalHT),
    tva: somme((f) => f.totaux.montantTva),
    totalTTC: somme((f) => f.totaux.totalTTC),
    ventesServices: arrondi(ventesServices),
    ventesPieces: arrondi(ventesPieces),
    coutPieces: arrondi(coutPieces),
    margePieces: arrondi(ventesPieces - coutPieces),
    encaisse: arrondi(encaisse),
    resteDu: somme((f) => resteAPayer(f)),
    achats: arrondi(achatsPeriode.reduce((s, a) => s + a.total, 0)),
    parMois: [...mois.values()]
      .map((m) => ({ ...m, totalHT: arrondi(m.totalHT), tva: arrondi(m.tva), totalTTC: arrondi(m.totalTTC), encaisse: arrondi(m.encaisse), achats: arrondi(m.achats) }))
      .sort((a, b) => a.mois.localeCompare(b.mois)),
    topPrestations: tri(prestations),
    topPieces: tri(pieces),
    achatsParFournisseur: [...parFournisseur.values()].sort((a, b) => b.total - a.total),
    impayes: d.factures
      .filter((f) => !f.annulee && resteAPayer(f) > 0)
      .map((facture) => ({ facture, reste: resteAPayer(facture) }))
      .sort((a, b) => a.facture.date.localeCompare(b.facture.date)),
  };
}

const NOMS_MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

export function libelleMois(m: string): string {
  const [a, mm] = m.split("-");
  return `${NOMS_MOIS[Number(mm) - 1] ?? mm} ${a}`;
}

/** Feuilles du classeur Excel : Résumé, Par mois, Factures, Paiements, Prestations, Pièces, Achats, Impayés. */
export function feuillesExcel(d: Db, r: Rapport) {
  type Cell = string | number | { value: string | number; fontWeight?: "bold"; format?: string } | null;
  const gras = (v: string | number): Cell => ({ value: v, fontWeight: "bold" });
  const entete = (...cols: string[]): Cell[] => cols.map(gras);
  const da = (n: number): Cell => ({ value: arrondi(n), format: "#,##0.00" });

  const resume: Cell[][] = [
    [gras("Période"), `du ${r.periode.du} au ${r.periode.au}`],
    [],
    ["Factures", r.nbFactures],
    ["Total HT (DA)", da(r.totalHT)],
    ["TVA (DA)", da(r.tva)],
    ["Total TTC (DA)", da(r.totalTTC)],
    ["Dont prestations HT (DA)", da(r.ventesServices)],
    ["Dont pièces HT (DA)", da(r.ventesPieces)],
    ["Coût des pièces vendues (DA)", da(r.coutPieces)],
    ["Marge sur les pièces (DA)", da(r.margePieces)],
    ["Encaissé sur la période (DA)", da(r.encaisse)],
    ["Reste à payer, factures de la période (DA)", da(r.resteDu)],
    ["Achats fournisseurs (DA)", da(r.achats)],
  ];
  const parMois: Cell[][] = [
    entete("Mois", "Factures", "Total HT", "TVA", "Total TTC", "Encaissé", "Achats"),
    ...r.parMois.map((m) => [libelleMois(m.mois), m.factures, da(m.totalHT), da(m.tva), da(m.totalTTC), da(m.encaisse), da(m.achats)]),
  ];
  const factures: Cell[][] = [
    entete("N°", "Date", "Client", "Téléphone", "Véhicule", "Total HT", "TVA", "Total TTC", "Payé", "Reste"),
    ...r.factures.map((f) => [
      f.numero,
      f.date,
      f.client.nom,
      f.client.telephone,
      f.vehicule ? `${f.vehicule.immatriculation} ${f.vehicule.marque} ${f.vehicule.modele}`.trim() : "",
      da(f.totaux.totalHT),
      da(f.totaux.montantTva),
      da(f.totaux.totalTTC),
      da(montantPaye(f)),
      da(resteAPayer(f)),
    ]),
  ];
  const paiements: Cell[][] = [entete("Date", "Facture", "Client", "Montant", "Mode", "Note")];
  for (const f of d.factures) {
    if (f.annulee) continue;
    for (const p of f.paiements) {
      if (p.date >= r.periode.du && p.date <= r.periode.au) paiements.push([p.date, f.numero, f.client.nom, da(p.montant), MODES_PAIEMENT[p.mode] ?? p.mode, p.note]);
    }
  }
  paiements.splice(1, paiements.length - 1, ...paiements.slice(1).sort((a, b) => String(a[0]).localeCompare(String(b[0]))));
  const classement = (titre: string, rows: LigneClassement[]): Cell[][] => [
    entete(titre, "Quantité", "Chiffre HT"),
    ...rows.map((l) => [l.designation, l.quantite, da(l.chiffre)]),
  ];
  const achats: Cell[][] = [
    entete("Date", "Fournisseur", "N° facture fournisseur", "Pièces", "Total"),
    ...d.achats
      .filter((a) => a.date >= r.periode.du && a.date <= r.periode.au)
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((a) => [a.date, a.fournisseurNom, a.reference, a.lignes.map((l) => `${l.quantite} × ${l.designation}`).join(", "), da(a.total)]),
  ];
  const impayes: Cell[][] = [
    entete("N°", "Date", "Client", "Téléphone", "Total TTC", "Reste à payer"),
    ...r.impayes.map(({ facture: f, reste }) => [f.numero, f.date, f.client.nom, f.client.telephone, da(f.totaux.totalTTC), da(reste)]),
  ];
  return [
    { sheet: "Résumé", data: resume, columns: [{ width: 42 }, { width: 22 }] },
    { sheet: "Par mois", data: parMois, columns: [{ width: 18 }, ...Array(6).fill({ width: 14 })] },
    { sheet: "Factures", data: factures, columns: [{ width: 14 }, { width: 12 }, { width: 26 }, { width: 14 }, { width: 28 }, ...Array(5).fill({ width: 14 })] },
    { sheet: "Paiements", data: paiements, columns: [{ width: 12 }, { width: 14 }, { width: 26 }, { width: 14 }, { width: 12 }, { width: 30 }] },
    { sheet: "Prestations", data: classement("Prestation", r.topPrestations), columns: [{ width: 40 }, { width: 10 }, { width: 14 }] },
    { sheet: "Pièces", data: classement("Pièce", r.topPieces), columns: [{ width: 40 }, { width: 10 }, { width: 14 }] },
    { sheet: "Achats", data: achats, columns: [{ width: 12 }, { width: 26 }, { width: 20 }, { width: 50 }, { width: 14 }] },
    { sheet: "Impayés", data: impayes, columns: [{ width: 14 }, { width: 12 }, { width: 26 }, { width: 14 }, { width: 14 }, { width: 14 }] },
  ];
}
